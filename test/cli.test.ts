import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { format } from 'node:util';

import { type CliRecord, createLogger, levels } from '../src/cli.ts';
import { createJsonReporter } from '../src/json.ts';

test('filters each CLI type by its numeric threshold across detached child methods', () => {
    const calls: CliRecord[] = [];
    const root = createLogger({
        types: { box: { level: 'info', label: 'BOX' } },
        reporters: [(record) => calls.push(record)],
    });
    const child = root
        .child({ scope: 'api', context: { id: 1 } })
        .child({ scope: 'build' });
    const { box } = child;
    root.level = 2;
    child.log('WXT');
    box('hidden');
    child.fail('hidden');
    child.error('diagnostic');
    assert.equal(child.isEnabled('box'), false);
    child.level = 'info';
    box('ready');
    assert.equal(root.level, 3);
    assert.deepEqual(
        calls.map((r) => [r.type, r.level, r.severity]),
        [
            ['log', 'log', 2],
            ['error', 'error', 0],
            ['box', 'info', 3],
        ],
    );
    assert.equal(calls[2]?.scope, 'api:build');
    assert.deepEqual(calls[2]?.context, { id: 1 });
    for (const name of Object.keys(levels) as (keyof typeof levels)[]) {
        root.level = name;
        assert.equal(root.level, levels[name]);
        assert.equal(child.isEnabled('trace'), levels[name] >= 5);
        assert.equal(child.isEnabled('fatal'), levels[name] >= 0);
    }
    // @ts-expect-error Unknown types are absent on children.
    assert.equal(child.missing, undefined);
});

test('passes the same CLI record to each reporter and keeps custom identity in JSON', () => {
    const lines: string[] = [];
    const json = createJsonReporter((line) => lines.push(line));
    const errors: unknown[] = [];
    for (const reporters of [
        [json],
        [
            () => {
                throw new Error('bad sink');
            },
            json,
        ],
    ]) {
        const logger = createLogger({
            types: { task: { level: 7 } },
            reporters,
            onReporterError: (error) => errors.push(error),
        });
        logger.task('hidden');
        logger.level = 'verbose';
        logger.task('done');
    }
    assert.equal(errors.length, 1);
    assert.deepEqual(
        lines.map((line) => JSON.parse(line).type),
        ['task', 'task'],
    );
});

test('routes custom status and diagnostics to the configured streams', () => {
    const lines: string[] = [];
    const logger = createLogger({
        reporter: 'fancy',
        terminal: { unicode: true },
        color: false,
        types: {
            notice: { level: 'info', label: 'NOTE', stream: 'stderr' },
            fail: { level: 'info', icon: '✖', stream: 'stdout' },
        },
        target: {
            log: (...args) => lines.push('out ' + format(...args)),
            error: (...args) => lines.push('err ' + format(...args)),
        },
    });
    logger.log('banner');
    logger.notice('item %d', 1);
    logger.fail('command failed');
    assert.deepEqual(lines, [
        'out banner',
        'err NOTE item 1',
        'out ✖ command failed',
    ]);
});

test('validates CLI colors for both text reporters', () => {
    for (const reporter of ['basic', 'fancy'] as const) {
        assert.throws(
            () =>
                createLogger({
                    reporter,
                    // @ts-expect-error Unknown colors are rejected at runtime.
                    types: { notice: { level: 'info', color: 'missing' } },
                }),
            /Invalid color for notice/,
        );
    }
});

test('rejects collisions and invalid thresholds before changing shared state', () => {
    for (const name of [
        'then',
        'child',
        '__proto__',
        'constructor',
        'level',
        'isEnabled',
    ]) {
        assert.throws(
            () => createLogger({ types: { [name]: { level: 'info' } } }),
            TypeError,
        );
    }
    const logger = createLogger({ reporters: [] });
    assert.equal(logger.isEnabled('info'), false);
    assert.throws(() => {
        logger.level = NaN;
    }, RangeError);
    assert.equal(logger.level, 3);
});

test('uses explicit labels and keeps context out of caller format slots', () => {
    const lines: string[] = [];
    const logger = createLogger({
        reporter: 'fancy',
        terminal: { unicode: true },
        color: false,
        target: { log: (...args) => lines.push(format(...args)) },
        types: { fatal: { level: 'error', label: 'FATAL' } },
    });
    logger.child({ context: { id: 1 } }).fatal('missing %s');
    assert.deepEqual(lines, ['\n FATAL  { id: 1 } missing %s\n']);
});

test('keeps start and ready distinct while filtering them with info', () => {
    const lines: string[] = [];
    const logger = createLogger({
        level: 'log',
        reporter: 'fancy',
        terminal: { unicode: true },
        color: false,
        target: { log: (...args) => lines.push(format(...args)) },
    });
    const { start, ready } = logger.child();
    start('hidden');
    assert.equal(logger.isEnabled('ready'), false);
    logger.level = 3;
    start('building');
    ready('listening');
    assert.deepEqual(lines, ['◐ building', '✔ listening']);
});
