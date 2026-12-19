import { afterEach, beforeEach, jest, test } from 'bun:test';
import assert from 'node:assert/strict';
import { format } from 'node:util';

import { createLogger } from '../src/cli.ts';
import type { LogRecord } from '../src/index.ts';
import { createThrottle } from '../src/throttle.ts';

beforeEach(() => {
    jest.useFakeTimers({ now: 100 });
});

afterEach(() => {
    jest.useRealTimers();
});

const base = {
    level: 'info',
    type: 'build',
    scope: 'extension',
    context: { target: 'chrome' },
    args: ['rebuilding'],
    timestamp: 100,
} as const satisfies LogRecord & { type: string };

type RecordWithType = LogRecord & { type: string };

function capture(limit = 1) {
    const seen: RecordWithType[] = [];
    const throttle = createThrottle<RecordWithType>(
        { interval: 1000, limit },
        (record) => seen.push(record),
    );
    return { ...throttle, seen };
}

test('prints six messages immediately and summarizes only the hidden messages after quiet', () => {
    const { write, seen } = capture(6);
    for (let index = 0; index < 6; index++) {
        write(base);
    }
    assert.equal(seen.length, 6);
    assert.equal(jest.getTimerCount(), 0);
    write(base);
    jest.advanceTimersByTime(999);
    write({ ...base, timestamp: 1099 });
    jest.advanceTimersByTime(999);
    assert.equal(seen.length, 6);
    assert.equal(jest.getTimerCount(), 1);
    jest.advanceTimersByTime(1);
    assert.equal(seen.length, 7);
    assert.deepEqual(seen.at(-1), {
        ...base,
        timestamp: 1099,
        args: ['rebuilding (repeated 2 times)'],
    });
    assert.equal(jest.getTimerCount(), 0);
    write({ ...base, timestamp: 2099 });
    assert.equal(seen.length, 8);
});

test('a change in type, level, scope, context or arguments flushes one hidden record first', () => {
    for (const change of [
        { type: 'ready' },
        { level: 'warn' as const },
        { scope: 'server' },
        { context: { ...base.context } },
        { args: ['built'] },
        { args: ['rebuilding', undefined] },
        { timestamp: base.timestamp + 1000 },
    ]) {
        const { write, seen } = capture();
        const hidden = { ...base };
        const next = { ...base, ...change };
        write(base);
        write(hidden);
        write(next);
        assert.equal(seen.length, 3);
        assert.equal(seen[1], hidden);
        assert.equal(seen[2], next);
        assert.equal(jest.getTimerCount(), 0);
    }
});

test('compares references by identity and preserves structured metadata', () => {
    const seen: (RecordWithType & { message: object })[] = [];
    const { write } = createThrottle(
        { interval: 100, limit: 1 },
        (record: RecordWithType & { message: object }) => seen.push(record),
    );
    const value = { name: 'background' };
    const first = { ...base, args: ['entrypoint %o', value], message: {} };
    const last = { ...first, args: [...first.args] };
    write(first);
    write(first);
    write(last);
    write({ ...first, args: ['entrypoint %o', { ...value }] });
    assert.equal(seen.length, 3);
    assert.equal(seen[1]?.message, last.message);
    assert.equal(seen[1]?.args[1], value);
    assert.deepEqual(seen[1]?.args, [
        'entrypoint %o (repeated 2 times)',
        value,
    ]);
    assert.deepEqual(last.args, ['entrypoint %o', value]);
});

test('explicit flush preserves format placeholders, clears the timer and restarts the count', () => {
    for (const args of [
        ['100%% %s'],
        ['item', 1],
        ['item %s', 'id', 2],
        ['building %s %d %s', 'target', 3],
        [{ code: 12 }],
        [],
    ]) {
        const { write, seen, flush } = capture();
        const item = { ...base, args };
        write(item);
        write(item);
        write(item);
        flush();
        flush();
        jest.advanceTimersByTime(2000);
        assert.equal(jest.getTimerCount(), 0);
        assert.equal(seen.length, 2);
        assert.equal(
            format(...seen[1]!.args),
            [format(...args), '(repeated 2 times)'].filter(Boolean).join(' '),
        );
        write(item);
        assert.equal(seen.length, 3);
    }
});

test('reentrant reporter output during flush does not suppress the next distinct record', () => {
    const seen: string[] = [];
    const { write } = createThrottle<LogRecord>(
        { interval: 500, limit: 1 },
        (record) => {
            seen.push(String(record.args[0]));
            if (seen.length === 2) {
                write({ ...base, args: ['observer'] });
            }
        },
    );
    write(base);
    write(base);
    write({ ...base, args: ['next'] });
    assert.deepEqual(seen, ['rebuilding', 'rebuilding', 'observer', 'next']);
    assert.equal(jest.getTimerCount(), 0);
});

test('rejects invalid throttle settings before creating a timer', () => {
    for (const value of [0, -1, NaN, Infinity, 1.5, Number.MAX_VALUE]) {
        assert.throws(
            () => createThrottle({ interval: value, limit: 1 }, () => {}),
            RangeError,
        );
        assert.throws(
            () => createThrottle({ interval: 10, limit: value }, () => {}),
            RangeError,
        );
    }
    assert.equal(jest.getTimerCount(), 0);
});

test('CLI preserves differing structured fields and ignores filtered messages during a burst', () => {
    const lines: string[] = [];
    const logger = createLogger({
        reporter: 'basic',
        throttle: { interval: 100, limit: 1 },
        target: { log: (...args) => lines.push(format(...args)) },
    });
    logger.info('rebuild');
    logger.info('rebuild');
    logger.debug('hidden');
    logger.info('rebuild');
    logger.info({ message: 'ready', additional: 'one' });
    logger.info({ message: 'ready', additional: 'two' });
    assert.deepEqual(lines, [
        '[info] rebuild',
        '[info] rebuild (repeated 2 times)',
        '[info] ready\none',
        '[info] ready\ntwo',
    ]);
    assert.equal(jest.getTimerCount(), 0);
});
