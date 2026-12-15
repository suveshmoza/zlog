import { spyOn, test } from 'bun:test';
import assert from 'node:assert/strict';

import type { LogRecord } from '../src/index.ts';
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
