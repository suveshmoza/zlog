import { spyOn, test } from 'bun:test';
import assert from 'node:assert/strict';
import { formatWithOptions } from 'node:util';

import { createConsoleReporter } from '../src/console.ts';
import { createLogger, type LogRecord, type Reporter } from '../src/index.ts';
import * as zlog from '../src/index.ts';

const levels = ['trace', 'debug', 'info', 'log', 'warn', 'error'] as const;
const thresholds = [...levels, 'silent'] as const;
const methodThresholds = [
    ['trace', 'trace'],
    ['debug', 'debug'],
    ['info', 'info'],
    ['success', 'info'],
    ['fail', 'info'],
    ['log', 'log'],
    ['warn', 'warn'],
    ['error', 'error'],
    ['fatal', 'error'],
] as const;

const LITERAL_SCOPE_PATTERN = /^\[WARN\] \[db%s\] /;
const LITERAL_MESSAGE_PATTERN = /placeholder %s and %%/;
const LITERAL_CONTEXT_PATTERN = /request_id: 'abc123'/;
const MISSING_ARGUMENT_PATTERN = /item one has no value for %d/;
const FORMATTED_VALUE_PATTERN = /item two 2/;

type ConsoleCall = {
    logArguments: unknown[];
    receiver: unknown;
};

function formatConsoleCall({
    logArguments: [format, ...values],
}: ConsoleCall): string {
    return formatWithOptions({ colors: false }, format, ...values);
}

test('exports only createLogger and creates an info-level logger', () => {
    assert.deepEqual(Object.keys(zlog), ['createLogger']);
    const logger = createLogger();
    assert.equal(logger.level, 'info');
    assert.equal(logger.isEnabled('debug'), false);
    assert.equal(logger.isEnabled('info'), true);
    assert.equal(logger.isEnabled('success'), true);
    assert.equal(logger.isEnabled('error'), true);
    for (const [method] of methodThresholds) {
        assert.equal(typeof logger[method], 'function');
    }
});

test('applies every threshold to the log methods and isEnabled', () => {
    const records: LogRecord[] = [];
    const logger = createLogger({
        reporters: [(record) => records.push(record)],
    });
    const value = { message: 'ordinary argument', args: ['untouched'] };

    for (const [minimumIndex, threshold] of thresholds.entries()) {
        logger.level = threshold;
        records.length = 0;

        const enabledLevels = levels.slice(minimumIndex);
        for (const [method, methodThreshold] of methodThresholds) {
            assert.equal(
                logger.isEnabled(method),
                enabledLevels.includes(methodThreshold),
            );
            logger[method](method, value);
        }
        assert.deepEqual(
            records.map((record) => [record.args[0], record.level]),
            methodThresholds
                .filter(([, level]) => enabledLevels.includes(level))
                .map(([method]) => [method, method]),
        );
        for (const record of records) {
            assert.equal(record.args[1], value);
        }
    }
});

test('detached child methods keep their identity across shared threshold changes', () => {
    const records: LogRecord[] = [];
    const root = createLogger({
        reporters: [(record) => records.push(record)],
    });
    const child = root.child({ scope: 'api' });
    const { debug, info, log, fail, fatal, isEnabled } = child;
    assert.notEqual(log, info);

    root.level = 'silent';
    log('filtered');
    assert.equal(isEnabled('info'), false);
    child.level = 'debug';
    debug('request');
    log('response');
    root.level = 'info';
    debug('filtered');
    fail('status');
    child.level = 'log';
    assert.equal(root.level, 'log');
    assert.equal(isEnabled('log'), true);
    assert.equal(isEnabled('fail'), false);
    log('banner');
    info('filtered');
    fail('filtered');
    root.level = 'error';
    log('filtered');
    fatal('diagnostic');

    assert.deepEqual(
        records.map(({ level, scope, args }) => [level, scope, args[0]]),
        [
            ['debug', 'api', 'request'],
            ['log', 'api', 'response'],
            ['fail', 'api', 'status'],
            ['log', 'api', 'banner'],
            ['fatal', 'api', 'diagnostic'],
        ],
    );
});

test('rejects invalid levels and preserves the previous threshold', () => {
    const logger = createLogger({ level: 'warn', reporters: [() => {}] });

    // @ts-expect-error JavaScript callers can provide unknown threshold names.
    assert.throws(() => createLogger({ level: 'verbose' }), RangeError);
    // @ts-expect-error A success event uses the info threshold.
    assert.throws(() => createLogger({ level: 'success' }), RangeError);
    assert.throws(() => {
        // @ts-expect-error JavaScript callers can assign invalid threshold names.
        logger.level = 'toString';
    }, RangeError);
    // @ts-expect-error JavaScript callers can use non-emitting levels in this query.
    assert.throws(() => logger.isEnabled('silent'), RangeError);
    // @ts-expect-error JavaScript callers can query inherited object keys.
    assert.throws(() => logger.isEnabled('__proto__'), RangeError);
    assert.equal(logger.level, 'warn');
    assert.equal(logger.isEnabled('info'), false);
    assert.equal(logger.isEnabled('error'), true);
});

test('rejects invalid reporter configuration', () => {
    const unboundedReporters = new Proxy<Reporter[]>([], {
        get: () => Infinity,
    });
    // @ts-expect-error JavaScript callers can provide a non-array value.
    assert.throws(() => createLogger({ reporters: null }), TypeError);
    assert.throws(
        // @ts-expect-error JavaScript arrays can contain non-callable reporters.
        () => createLogger({ reporters: [() => {}, false] }),
        TypeError,
    );
    assert.throws(
        () => createLogger({ reporters: Array.from({ length: 1 }) }),
        TypeError,
    );
    assert.throws(
        () => createLogger({ reporters: unboundedReporters }),
        RangeError,
    );
    // @ts-expect-error JavaScript callers can provide a non-callable failure observer.
    assert.throws(() => createLogger({ onReporterError: true }), TypeError);
});

test('rejects invalid child metadata', () => {
    const logger = createLogger({ reporters: [] });

    // @ts-expect-error JavaScript callers can pass non-string scopes.
    assert.throws(() => logger.child({ scope: 1 }), TypeError);
    // @ts-expect-error JavaScript callers can pass null as context.
    assert.throws(() => logger.child({ context: null }), TypeError);
    // @ts-expect-error JavaScript callers can pass arrays as context.
    assert.throws(() => logger.child({ context: [] }), TypeError);
    // @ts-expect-error JavaScript callers can pass strings as context.
    assert.throws(() => logger.child({ context: 'room' }), TypeError);
    assert.equal(logger.child().level, 'info');
});

test('reads the clock once per emitted record and skips filtered calls', () => {
    const timestampMs = 123_456;
    const records: LogRecord[] = [];
    const collectRecord: Reporter = (record) => records.push(record);
    const logger = createLogger({
        reporters: [collectRecord, collectRecord],
    });
    const loggerWithoutReporters = createLogger({ reporters: [] });
    const error = new Error('test error');
    const clock = spyOn(Date, 'now').mockReturnValue(timestampMs);
    try {
        logger.debug('filtered');
        assert.equal(clock.mock.calls.length, 0);
        assert.equal(loggerWithoutReporters.isEnabled('error'), false);
        loggerWithoutReporters.info('no reporters');
        assert.equal(clock.mock.calls.length, 0);
        logger.error(error);
        assert.equal(clock.mock.calls.length, 1);
    } finally {
        clock.mockRestore();
    }
    assert.equal(records.length, 2);
    assert.equal(records[0], records[1]);
    assert.deepEqual(records[0], {
        level: 'error',
        timestamp: timestampMs,
        args: [error],
        scope: undefined,
        context: undefined,
    });
    assert.equal(records[0]?.args[0], error);
});

test('isolates lone console failures and timestamps records only for an observer', () => {
    const failure = new Error('console failed');
    const writes: unknown[][] = [];
    const reporter = createConsoleReporter({
        info(...args) {
            writes.push(args);
            throw failure;
        },
    });
    const direct = createLogger({ reporters: [reporter] });
    const errors: [unknown, LogRecord, Reporter][] = [];
    const observed = createLogger({
        reporters: [reporter],
        onReporterError: (...args) => errors.push(args),
    });
    const clock = spyOn(Date, 'now').mockImplementation(() => writes.length);
    try {
        direct.info('item %d', 1);
        direct.info('item %d', 2);
        assert.equal(clock.mock.calls.length, 0);
        observed.info('count %d', 3);
        assert.equal(clock.mock.calls.length, 1);
    } finally {
        clock.mockRestore();
    }
    assert.deepEqual(writes, [
        ['[INFO] item %d', 1],
        ['[INFO] item %d', 2],
        ['[INFO] count %d', 3],
    ]);
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.[0], failure);
    assert.equal(errors[0]?.[2], reporter);
    assert.deepEqual(errors[0]?.[1], {
        level: 'info',
        timestamp: 2,
        args: ['count %d', 3],
        scope: undefined,
        context: undefined,
    });
});

test('merges child context and shares configuration within a logger family', () => {
    const records: LogRecord[] = [];
    const reporters: Reporter[] = [(record) => records.push(record)];
    const root = createLogger({ reporters });
    const independent = createLogger({ reporters: [] });
    const parentContext = { service: 'api', request_id: 'parent' };
    const childContext = { request_id: 'child', attempt: 1 };
    const parent = root.child({ scope: 'http', context: parentContext });
    const child = parent.child({ scope: 'upload', context: childContext });
    const childWithSameScope = child.child({ scope: '' });

    reporters.length = 0;
    parentContext.service = 'mutated';
    childContext.attempt = 2;

    root.level = 'warn';
    assert.equal(child.level, 'warn');
    child.info('filtered');
    assert.equal(records.length, 0);

    child.level = 'debug';
    parent.debug('parent');
    childWithSameScope.debug('child');
    root.debug('root');

    assert.equal(root.level, 'debug');
    assert.equal(independent.level, 'info');
    assert.deepEqual(
        records.map(({ scope, context, args }) => [scope, context, args[0]]),
        [
            ['http', { service: 'api', request_id: 'parent' }, 'parent'],
            [
                'http:upload',
                { service: 'api', request_id: 'child', attempt: 1 },
                'child',
            ],
            [undefined, undefined, 'root'],
        ],
    );
});

test('reports failures and delivers to later reporters even if the observer throws', () => {
    const calls: [
        recipient: 'failing' | 'working' | 'observer',
        record: LogRecord,
        error?: unknown,
        reporter?: Reporter,
    ][] = [];
    const failure = new Error('reporter failed');
    function failingReporter(record: LogRecord) {
        calls.push(['failing', record]);
        throw failure;
    }
    function workingReporter(record: LogRecord) {
        calls.push(['working', record]);
    }
    const reporters = [failingReporter, workingReporter];
    const logger = createLogger({
        reporters,
        onReporterError(error, record, reporter) {
            calls.push(['observer', record, error, reporter]);
            throw new Error('observer failed');
        },
    });

    logger.warn('with observer');
    createLogger({ reporters }).warn('without observer');

    assert.equal(calls.length, 5);
    const firstRecord = calls[0]?.[1];
    const secondRecord = calls[3]?.[1];
    assert.deepEqual(
        calls.map(([recipient]) => recipient),
        ['failing', 'observer', 'working', 'failing', 'working'],
    );
    assert.equal(calls[1]?.[1], firstRecord);
    assert.equal(calls[1]?.[2], failure);
    assert.equal(calls[1]?.[3], failingReporter);
    assert.equal(calls[2]?.[1], firstRecord);
    assert.equal(calls[4]?.[1], secondRecord);
    assert.notEqual(firstRecord, secondRecord);
});

test('displays level labels and routes original values to native console methods', () => {
    const calls: (ConsoleCall & { method: string })[] = [];
    function captureMethod(method: string) {
        return function (this: unknown, ...logArguments: unknown[]) {
            calls.push({ method, logArguments, receiver: this });
        };
    }
    const target = {
        debug: captureMethod('debug'),
        info: captureMethod('info'),
        warn: captureMethod('warn'),
        error: captureMethod('error'),
        log: captureMethod('log'),
    };
    const logger = createLogger({
        level: 'trace',
        reporters: [createConsoleReporter(target)],
    });
    const value = { message: 'inspect me' };
    const error = new Error('inspect my stack');

    logger.trace('trace');
    logger.debug('placeholder %s and %%');
    logger.info('item %s', 'one', value);
    logger.log(value);
    logger.success('success');
    logger.fail('command failed');
    logger.warn('warn');
    logger.error(error);
    logger.fatal('stopped');

    assert.deepEqual(
        calls.map(({ method }) => method),
        [
            'debug',
            'debug',
            'info',
            'log',
            'info',
            'info',
            'warn',
            'error',
            'error',
        ],
    );
    for (const { receiver } of calls) {
        assert.equal(receiver, target);
    }
    const [
        trace,
        debug,
        info,
        log,
        success,
        fail,
        warn,
        formattedError,
        fatal,
    ] = calls.map(formatConsoleCall);
    assert.equal(trace, '[TRACE] trace');
    assert.equal(debug, '[DEBUG] placeholder %s and %%');
    assert.match(info ?? '', /^\[INFO\] item one /);
    assert.match(log ?? '', /inspect me/);
    assert.deepEqual(calls[3]?.logArguments, [value]);
    assert.equal(success, '[SUCCESS] success');
    assert.equal(fail, '[FAIL] command failed');
    assert.equal(fatal, '[FATAL] stopped');
    assert.equal(warn, '[WARN] warn');
    assert.match(formattedError ?? '', /^\[ERROR\] Error: inspect my stack/);
    assert.ok(calls[2]?.logArguments.includes(value));
    assert.equal(calls[3]?.logArguments[0], value);
    assert.ok(calls[7]?.logArguments.includes(error));
});

test('preserves placeholders in scoped console output and falls back to console.log', () => {
    const calls: ConsoleCall[] = [];
    const target = {
        log(...logArguments: unknown[]) {
            calls.push({ logArguments, receiver: this });
        },
    };
    const logger = createLogger({
        reporters: [createConsoleReporter(target)],
    });
    const scoped = logger.child({
        scope: 'db%s',
        context: { request_id: 'abc123' },
    });
    const value = { code: 404 };

    scoped.warn('placeholder %s and %%');
    scoped.warn('item %s has no value for %d', 'one');
    scoped.warn('item %s %d', 'two', 2, value);

    assert.equal(calls.length, 3);
    for (const { receiver } of calls) {
        assert.equal(receiver, target);
    }
    const [literal, missingArgument, formattedValue] =
        calls.map(formatConsoleCall);
    assert.ok(literal);
    assert.ok(missingArgument);
    assert.ok(formattedValue);
    assert.match(literal, LITERAL_SCOPE_PATTERN);
    assert.match(literal, LITERAL_MESSAGE_PATTERN);
    assert.match(literal, LITERAL_CONTEXT_PATTERN);
    assert.match(missingArgument, MISSING_ARGUMENT_PATTERN);
    assert.match(formattedValue, FORMATTED_VALUE_PATTERN);
    assert.ok(calls[2]?.logArguments.includes(value));
});
