import type { LogRecord, Reporter } from './index.js';

const ancestorScanLimit = 16;

export function createJsonReporter(
    write: (line: string) => void = (line) => globalThis.console.log(line),
): Reporter {
    if (typeof write !== 'function') {
        throw new TypeError('write must be a function');
    }

    return (record) => {
        const line = serializeRecord(record);
        if (typeof line !== 'string') {
            throw new TypeError('record must serialize to a JSON string');
        }
        write(line);
    };
}

function serializeRecord(record: LogRecord): string | undefined {
    const ancestors: object[] = [];
    let deepAncestors: Set<object> | undefined;

    return JSON.stringify(
        record,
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
                deepAncestors
                    ? deepAncestors.has(value)
                    : ancestors.includes(value)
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
        },
    );
}

function serializeError(error: Error): object {
    const { name, message, stack, cause, ...details } = error;
    return { name, message, stack, cause, ...details };
}
