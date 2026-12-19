import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { format } from 'node:util';

import { type CliMessage, type CliRecord, createLogger } from '../src/cli.ts';

test('renders extra lines as text while keeping the complete object in JSON', () => {
    const lines: string[] = [];
    const target = { log: (...args: unknown[]) => lines.push(format(...args)) };
    const message: CliMessage = {
        message: 'Missing %s',
        args: ['entrypoint'],
        additional: ['Expected background.ts', 'Check the directory'],
        code: 56,
    };
    createLogger({ reporter: 'basic', target }).warn(message);
    createLogger({ reporter: 'json', target }).warn(message);
    assert.equal(
        lines[0],
        '[warn] Missing entrypoint\nExpected background.ts\nCheck the directory',
    );
    assert.deepEqual(JSON.parse(lines[1]!).message, message);
});

test('leaves error instances, getters, ordinary objects and variadic calls intact', () => {
    const records: CliRecord[] = [];
    const logger = createLogger({ reporters: [(r) => records.push(r)] });
    let reads = 0;
    const getter = {
        get message() {
            reads++;
            return 'not read';
        },
    };
    const error = new Error('bad');
    const field = { message: 'argument' };
    const ordinary = { data: 42 };
    logger.warn(getter);
    logger.error(error);
    logger.warn(ordinary);
    logger.info('item', field);
    assert.equal(reads, 0);
    assert.deepEqual(
        records.map((r) => r.message),
        [undefined, undefined, undefined, undefined],
    );
    assert.equal(records[0]?.args[0], getter);
    assert.equal(records[1]?.args[0], error);
    assert.equal(records[2]?.args[0], ordinary);
    assert.equal(records[3]?.args[1], field);
});

test('keeps additional lines literal after formatting all values and unmatched tokens', () => {
    const extra = ['Details %s and %%', 'Try %d'];
    for (const reporter of ['basic', 'fancy'] as const) {
        const lines: string[] = [];
        const logger = createLogger({
            reporter,
            terminal: { unicode: true, columns: 0 },
            color: false,
            target: { log: (...args) => lines.push(format(...args)) },
        });
        logger.info({
            message: 'Built',
            args: ['target', 2],
            additional: extra,
        });
        logger.info({
            message: 'Built %% %s %d',
            args: ['target'],
            additional: extra,
        });
        logger.log({ message: 'Literal %s %%', additional: extra });
        const prefix = reporter === 'basic' ? '[info]' : 'ℹ';
        assert.deepEqual(lines, [
            `${prefix} Built target 2\nDetails %s and %%\nTry %d`,
            `${prefix} Built % target %d\nDetails %s and %%\nTry %d`,
            'Literal %s %%\nDetails %s and %%\nTry %d',
        ]);
    }
});

test('isolates throwing iterators and proxies while keeping original arguments available', () => {
    const records: CliRecord[] = [];
    const logger = createLogger({
        reporters: [(record) => records.push(record)],
    });
    function fail(): never {
        throw new Error('unreadable');
    }
    const messages = [
        { message: 'item', args: Object.defineProperty([], 0, { get: fail }) },
        {
            message: 'item',
            args: Object.assign([], { [Symbol.iterator]: fail }),
        },
        new Proxy({ message: 'item' }, { getOwnPropertyDescriptor: fail }),
    ];
    for (const message of messages) {
        logger.warn(message);
        assert.equal(records.at(-1)?.message, undefined);
        assert.equal(records.at(-1)?.args[0], message);
    }
    const proxy = new Proxy({ message: 'item %d', args: [3] }, { get: fail });
    logger.warn(proxy);
    assert.equal(records.at(-1)?.message, proxy);
    assert.deepEqual(records.at(-1)?.args, ['item %d', 3]);
});
