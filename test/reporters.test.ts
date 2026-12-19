import { test } from 'bun:test';
import assert from 'node:assert/strict';

import { createLogger, type LogRecord, type Reporter } from '../src/index.ts';
import { filterReporter } from '../src/reporters.ts';

test('filters after the logger threshold and forwards original records and arguments', () => {
    const checked: LogRecord[] = [];
    const accepted: LogRecord[] = [];
    const all: LogRecord[] = [];
    const logger = createLogger({
        reporters: [
            filterReporter(
                (record) => accepted.push(record),
                (record) => {
                    checked.push(record);
                    return record.level === 'warn';
                },
            ),
            (record) => all.push(record),
        ],
    }).child({ scope: 'build', context: { target: 'chrome' } });

    const detail = { missing: 'manifest.json' };
    logger.debug('filtered');
    logger.info('building');
    logger.warn('missing %o', detail);

    assert.equal(checked.length, 2);
    assert.equal(accepted.length, 1);
    assert.equal(all.length, 2);
    assert.equal(checked[0], all[0]);
    assert.equal(checked[1], all[1]);
    assert.equal(accepted[0], all[1]);
    assert.equal(accepted[0]?.args[1], detail);
    assert.equal(accepted[0]?.scope, 'build');
    assert.equal(accepted[0]?.context?.target, 'chrome');
});

test('nested filters short-circuit before calling the next predicate', () => {
    const calls: string[] = [];
    const reporter = filterReporter(
        (record) => calls.push(String(record.args[0])),
        (record) => {
            calls.push('check scope');
            return record.scope === 'build';
        },
    );
    const logger = createLogger({
        reporters: [filterReporter(reporter, ({ level }) => level === 'warn')],
    });
    logger.info('skip');
    logger.warn('no scope');
    logger.child({ scope: 'build' }).warn('matched');
    assert.deepEqual(calls, ['check scope', 'check scope', 'matched']);
});

test('isolates failed predicates and reporters while preserving delivery order', () => {
    const events: string[] = [];
    const failures: [unknown, LogRecord, Reporter][] = [];
    const seen: LogRecord[] = [];
    const predicateError = new Error('predicate failed');
    const writeError = new Error('write failed');
    const rejected = filterReporter(
        () => events.push('unexpected'),
        () => {
            events.push('predicate');
            throw predicateError;
        },
    );
    const broken = filterReporter(
        () => {
            events.push('write');
            throw writeError;
        },
        () => true,
    );
    const logger = createLogger({
        reporters: [
            rejected,
            broken,
            (record) => {
                events.push('last');
                seen.push(record);
            },
        ],
        onReporterError(...args) {
            events.push('observe');
            failures.push(args);
        },
    });
    logger.error('build failed');
    assert.deepEqual(events, [
        'predicate',
        'observe',
        'write',
        'observe',
        'last',
    ]);
    assert.equal(failures.length, 2);
    assert.equal(failures[0]?.[0], predicateError);
    assert.equal(failures[0]?.[1], seen[0]);
    assert.equal(failures[0]?.[2], rejected);
    assert.equal(failures[1]?.[0], writeError);
    assert.equal(failures[1]?.[1], seen[0]);
    assert.equal(failures[1]?.[2], broken);
});

test('rejects invalid filter arguments at setup', () => {
    // @ts-expect-error JavaScript callers can pass a non-function as the reporter.
    assert.throws(() => filterReporter(null, () => true), TypeError);
    // @ts-expect-error JavaScript callers can omit the predicate.
    assert.throws(() => filterReporter(() => {}), TypeError);
});
