import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { formatWithOptions } from 'node:util';

import { createFancyReporter } from '../src/fancy.ts';
import { createLogger } from '../src/index.ts';

function formatConsoleCall([format, ...values]: unknown[]): string {
    return formatWithOptions({ colors: false }, format, ...values);
}

test('renders an icon for each level and keeps native console routing', () => {
    const calls: { method: string; text: string; receiver: unknown }[] = [];

    function capture(method: string) {
        return function (this: unknown, ...logArguments: unknown[]) {
            const text = formatConsoleCall(logArguments);
            calls.push({ method, text, receiver: this });
        };
    }

    const target = {
        debug: capture('debug'),
        info: capture('info'),
        log: capture('log'),
        warn: capture('warn'),
        error: capture('error'),
    };
    const logger = createLogger({
        level: 'trace',
        reporters: [createFancyReporter(target)],
    });

    logger.trace('Opened scheduler');
    logger.debug('Queue size is %d', 2);
    logger.info('Starting worker');
    logger.log('Waiting for jobs');
    logger.success('Finished job');
    logger.fail('Cleanup failed');
    logger.warn('One job is delayed');
    logger.error('One job failed');
    logger.fatal('Worker stopped');

    assert.deepEqual(
        calls.map(({ method, text }) => [method, text]),
        [
            ['debug', '↳ Opened scheduler'],
            ['debug', '• Queue size is 2'],
            ['info', 'ℹ Starting worker'],
            ['log', 'Waiting for jobs'],
            ['info', '✔ Finished job'],
            ['info', '✗ Cleanup failed'],
            ['warn', '⚠ One job is delayed'],
            ['error', '✖ One job failed'],
            ['error', '‼ Worker stopped'],
        ],
    );
    for (const { receiver } of calls) {
        assert.equal(receiver, target);
    }
});

test('keeps scopes, context, and native arguments inspectable', () => {
    const calls: unknown[][] = [];
    const target = {
        log(...logArguments: unknown[]) {
            calls.push(logArguments);
        },
    };
    const logger = createLogger({
        reporters: [createFancyReporter(target)],
    });
    const upload = logger.child({
        scope: 'upload%s',
        context: { file_name: 'report.txt' },
    });
    const result = { byte_count: 512 };

    upload.success('Status is 100%%');
    upload.success('Sent %d bytes', 512, result);

    assert.equal(calls.length, 2);
    const [literal, formatted] = calls;
    assert.ok(literal);
    assert.ok(formatted);
    assert.equal(
        formatConsoleCall(literal),
        "✔ [upload%s] { file_name: 'report.txt' } Status is 100%%",
    );
    assert.equal(
        formatConsoleCall(formatted),
        "✔ [upload%s] { file_name: 'report.txt' } Sent 512 bytes { byte_count: 512 }",
    );
    assert.ok(formatted.includes(result));
});
