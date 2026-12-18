import { directWriters } from './direct.js';
import type { LogRecord, Reporter } from './index.js';

const ancestorScanLimit = 16;
// Bound the preliminary walk even if a value contains cycles.
const simpleDepth = 2;
type ProxyCheck = (value: unknown) => boolean;

// Test for getters without invoking them or allocating a descriptor per field.
const lookupGetter = Reflect.get(Object.prototype, '__lookupGetter__') as
    ((this: object, key: string) => unknown) | undefined;

export function createJsonReporter(
    write: (line: string) => void = (line) => globalThis.console.log(line),
): Reporter {
    if (typeof write !== 'function') {
        throw new TypeError('write must be a function');
    }

    const serializeRecord = createSerializer();
    const report: Reporter = (record) => {
        const line = serializeRecord(record);
        if (typeof line !== 'string') {
            throw new TypeError('record must serialize to a JSON string');
        }
        write(line);
    };

    // Without a proxy check (e.g. in browsers), only scalars skip the replacer.
    const isProxy =
        typeof process !== 'undefined' && process?.versions?.node
            ? process.getBuiltinModule?.('util')?.types?.isProxy
            : undefined;
    directWriters.set(report, (level, args, scope, context) => {
        const record = { level, timestamp: Date.now(), args, scope, context };
        if (
            canStringify(args, isProxy) &&
            isSimpleValue(context, isProxy, simpleDepth)
        ) {
            write(JSON.stringify(record));
        } else {
            report(record);
        }
    });
    return report;
}

function canStringify(
    args: readonly unknown[],
    isProxy: ProxyCheck | undefined,
): boolean {
    if ('toJSON' in args) {
        return false;
    }
    for (let index = 0; index < args.length; index++) {
        if (!isSimpleValue(args[index], isProxy, simpleDepth)) {
            return false;
        }
    }
    return true;
}

// Only inspect ordinary data properties. A getter, proxy or toJSON may run
// arbitrary code, so leave those to a single pass through the full serializer.
function isSimpleValue(
    value: unknown,
    isProxy: ProxyCheck | undefined,
    depth: number,
): boolean {
    if (typeof value !== 'object' || value === null) {
        return typeof value !== 'bigint' && typeof value !== 'function';
    }
    if (
        depth === 0 ||
        typeof lookupGetter !== 'function' ||
        typeof isProxy !== 'function' ||
        isProxy(value) ||
        // JSON visits even non-enumerable array indices, which for-in would skip.
        Array.isArray(value) ||
        Object.getPrototypeOf(value) !== Object.prototype ||
        'toJSON' in value
    ) {
        return false;
    }
    const fields = value as Record<string, unknown>;
    for (const key in fields) {
        if (
            lookupGetter.call(fields, key) !== undefined ||
            !isSimpleValue(fields[key], isProxy, depth - 1)
        ) {
            return false;
        }
    }
    return true;
}

function createSerializer(): (record: LogRecord) => string | undefined {
    const ancestors: object[] = [];
    let deepAncestors: Set<object> | undefined;

    function serializeValue(this: object, _key: string, value: unknown) {
        if (typeof value === 'bigint') {
            return value.toString();
        }
        if (typeof value !== 'object' || value === null) {
            return value;
        }

        // `this` is the holder. Only the path to the holder can form a cycle.
        while (
            ancestors.length > 0 &&
            ancestors[ancestors.length - 1] !== this
        ) {
            const ancestor = ancestors.pop()!;
            deepAncestors?.delete(ancestor);
        }
        if (
            deepAncestors ? deepAncestors.has(value) : ancestors.includes(value)
        ) {
            return '[Circular]';
        }

        // Keep the original error on the path just before its serialized holder.
        ancestors.push(value);
        let holder = value;
        if (value instanceof Error) {
            holder = serializeError(value);
            ancestors.push(holder);
            deepAncestors?.add(holder);
        }
        if (deepAncestors) {
            deepAncestors.add(value);
        } else if (ancestors.length >= ancestorScanLimit) {
            // Bound the cost of checking each object in unusually deep payloads.
            deepAncestors = new Set(ancestors);
        }
        return holder;
    }

    return (record) => {
        // A getter or toJSON can log recursively while the outer path is active.
        if (ancestors.length) {
            return createSerializer()(record);
        }
        try {
            return JSON.stringify(record, serializeValue);
        } finally {
            while (ancestors.length) {
                ancestors.pop();
            }
            deepAncestors = undefined;
        }
    };
}

function serializeError(error: Error): object {
    const { name, message, stack, cause, ...details } = error;
    return { name, message, stack, cause, ...details };
}
