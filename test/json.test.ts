import { spyOn, test } from 'bun:test';
import assert from 'node:assert/strict';

import { createLogger, type LogRecord } from '../src/index.ts';
import { createJsonReporter } from '../src/json.ts';

const BASE_RECORD = {
    level: 'info',
    timestamp: 1741950000000,
    scope: 'api:users',
    context: { requestId: 'req-1' },
} satisfies Omit<LogRecord, 'args'>;

test('passes a single JSON string to a custom writer', () => {
    const lines: string[] = [];
    const record = {
        ...BASE_RECORD,
        args: ['created\nuser', { id: 42 }, new Date(0), undefined, NaN],
    };
    createJsonReporter((line) => lines.push(line))(record);

    assert.deepEqual(lines, [JSON.stringify(record)]);
    assert.equal(lines[0]?.includes('\n'), false);
});

test('keeps plain output, failure status and diagnostics distinct in JSON', () => {
    const levels: string[] = [];
    const reporter = createJsonReporter((line) =>
        levels.push(JSON.parse(line).level),
    );
    for (const reporters of [[reporter], [reporter, () => {}]]) {
        const logger = createLogger({ reporters });
        logger.log('banner');
        logger.fail('status');
        logger.error('diagnostic');
        logger.fatal('critical');
        assert.deepEqual(levels.splice(0), ['log', 'fail', 'error', 'fatal']);
    }
});

test('logs current fields as native JSON and handles later cycles and errors', () => {
    const lines: string[] = [];
    const logger = createLogger({
        reporters: [createJsonReporter((line) => lines.push(line))],
    });
    const fields: { id: number; note: unknown } = {
        id: 1,
        note: 'first\n"line"',
    };
    const args = ['update', fields];
    const { level, timestamp } = BASE_RECORD;
    const clock = spyOn(Date, 'now').mockReturnValue(timestamp);
    try {
        logger.info(...args);
        assert.equal(lines[0], JSON.stringify({ level, timestamp, args }));
        fields.id = 2;
        logger.info(...args);
        assert.equal(lines[1], JSON.stringify({ level, timestamp, args }));
    } finally {
        clock.mockRestore();
    }

    const error = new Error('failed');
    fields.note = { error, parent: fields };
    logger.info(...args);
    assert.deepEqual(JSON.parse(lines[2]!).args[1].note, {
        error: { name: error.name, message: error.message, stack: error.stack },
        parent: '[Circular]',
    });
});

test('serializes hidden array elements even when the array has a plain object prototype', () => {
    const lines: string[] = [];
    const logger = createLogger({
        reporters: [createJsonReporter((line) => lines.push(line))],
    });
    const values = [1n];
    Object.defineProperty(values, 0, { enumerable: false });
    Object.setPrototypeOf(values, Object.prototype);

    logger.info(values);

    assert.equal(lines.length, 1);
    assert.deepEqual(JSON.parse(lines[0]!).args, [['1']]);
});

test('reads getters, custom toJSON methods and proxy fields once per log', () => {
    const lines: string[] = [];
    const logger = createLogger({
        reporters: [createJsonReporter((line) => lines.push(line))],
    });
    const reads: string[] = [];
    logger.info({
        get id() {
            reads.push('getter');
            return 12n;
        },
    });
    logger.info({
        toJSON(key: string) {
            reads.push(`toJSON(${key})`);
            return { id: 34n };
        },
    });
    const proxy = new Proxy(
        { id: 0 },
        {
            ownKeys(target) {
                reads.push('keys');
                return Reflect.ownKeys(target);
            },
            get(target, key) {
                if (key === 'id') {
                    reads.push('proxy');
                    return 56n;
                }
                return Reflect.get(target, key);
            },
        },
    );
    logger.info(proxy);
    assert.deepEqual(reads, ['getter', 'toJSON(0)', 'keys', 'proxy']);
    assert.deepEqual(
        lines.map((line) => JSON.parse(line).args),
        [[{ id: '12' }], [{ id: '34' }], [{ id: '56' }]],
    );
});

test('writes through the console by default', () => {
    const record = { ...BASE_RECORD, args: ['ready'] };
    const log = spyOn(console, 'log').mockImplementation(() => {});
    try {
        createJsonReporter()(record);
        assert.deepEqual(log.mock.calls, [[JSON.stringify(record)]]);
        assert.equal(log.mock.contexts[0], console);
    } finally {
        log.mockRestore();
    }
});

test('isolates the JSON ancestor path during recursive logging and after a failure', () => {
    const lines: string[] = [];
    const report = createJsonReporter((line) => lines.push(line));
    const inner: unknown[] = [];
    inner.push(inner);
    const outer = {
        get next(): object {
            report({ ...BASE_RECORD, args: [inner] });
            return outer;
        },
    };

    report({ ...BASE_RECORD, args: [outer] });
    const broken = {
        get value(): never {
            throw new Error('cannot read value');
        },
    };
    assert.throws(
        () => report({ ...BASE_RECORD, args: [broken] }),
        /cannot read value/,
    );
    report({ ...BASE_RECORD, args: [inner] });
    assert.deepEqual(
        lines.map((line) => JSON.parse(line).args),
        [[['[Circular]']], [{ next: '[Circular]' }], [['[Circular]']]],
    );
});

test('serializes nested errors, causes, and bigint values', () => {
    const cause = new TypeError('invalid user');
    const error = Object.assign(new Error('creation failed', { cause }), {
        code: 'INVALID_USER',
        userId: 9007199254740999n,
    });
    const record = { ...BASE_RECORD, args: [{ error }, -12n] };
    const lines: string[] = [];
    createJsonReporter((line) => lines.push(line))(record);
    const [line] = lines;
    assert.ok(line);
    const parsedRecord: Pick<LogRecord, 'args'> = JSON.parse(line);

    assert.deepEqual(parsedRecord.args, [
        {
            error: {
                name: 'Error',
                message: 'creation failed',
                stack: error.stack,
                cause: {
                    name: 'TypeError',
                    message: 'invalid user',
                    stack: cause.stack,
                },
                code: 'INVALID_USER',
                userId: '9007199254740999',
            },
        },
        '-12',
    ]);
});

test('marks circular ancestors while preserving repeated sibling references', () => {
    const shared = { id: 42 };
    const value: { shared: typeof shared; error?: Error } = { shared };
    const error = new Error('cyclic cause', { cause: value });
    value.error = error;
    const circular: unknown[] = [value, shared, error];
    circular.push(circular);
    const lines: string[] = [];
    createJsonReporter((line) => lines.push(line))({
        ...BASE_RECORD,
        args: [circular, shared],
    });
    const [line] = lines;
    assert.ok(line);
    const parsedRecord: Pick<LogRecord, 'args'> = JSON.parse(line);

    const details = {
        name: 'Error',
        message: 'cyclic cause',
        stack: error.stack,
    };
    assert.deepEqual(parsedRecord.args, [
        [
            { shared, error: { ...details, cause: '[Circular]' } },
            shared,
            { ...details, cause: { shared, error: '[Circular]' } },
            '[Circular]',
        ],
        shared,
    ]);
});

test('tracks only active ancestors after a deep branch', () => {
    interface Branch {
        next?: Branch;
        error?: Error;
    }

    const root: Branch = {};
    const depth = 32;
    let leaf = root;
    for (let index = 0; index < depth; index++) {
        const next: Branch = {};
        leaf.next = next;
        leaf = next;
    }
    const error = new Error('deep cycle', { cause: root });
    leaf.error = error;

    const lines: string[] = [];
    createJsonReporter((line) => lines.push(line))({
        ...BASE_RECORD,
        args: [{ root, error }],
    });
    const [line] = lines;
    assert.ok(line);
    const shallowError = {
        name: 'Error',
        message: error.message,
        stack: error.stack,
    };
    let expectedRoot: unknown = {
        error: { ...shallowError, cause: '[Circular]' },
    };
    let expectedCause: unknown = { error: '[Circular]' };
    for (let index = 0; index < depth; index++) {
        expectedRoot = { next: expectedRoot };
        expectedCause = { next: expectedCause };
    }
    assert.deepEqual(JSON.parse(line).args, [
        {
            root: expectedRoot,
            error: { ...shallowError, cause: expectedCause },
        },
    ]);
});

test('rejects a writer that cannot be called', () => {
    // @ts-expect-error JavaScript callers can provide a non-function writer.
    assert.throws(() => createJsonReporter('invalid'), TypeError);
});

test('keeps invalid serialization results out of the writer', () => {
    const lines: string[] = [];
    const report = createJsonReporter((line) => lines.push(line));
    const record = { ...BASE_RECORD, args: [], toJSON: () => undefined };

    assert.throws(() => report(record), TypeError);
    assert.deepEqual(lines, []);
});
