import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { createConsoleReporter } from '../src/console.ts';
import { createFancyReporter } from '../src/fancy.ts';
import {
    createLogger,
    type RoutedConsoleReporterOptions,
} from '../src/index.ts';

test('takes a snapshot of stream overrides and keeps the target receiver and values', () => {
    const calls: unknown[][] = [];
    const target = {
        error(...args: unknown[]) {
            calls.push([this, 'error', ...args]);
        },
        log(...args: unknown[]) {
            calls.push([this, 'log', ...args]);
        },
        debug(...args: unknown[]) {
            calls.push([this, 'debug', ...args]);
        },
    };
    const streams: RoutedConsoleReporterOptions['streams'] = {
        warn: 'stdout',
        info: 'stderr',
        debug: 'stdout',
    };
    const logger = createLogger({
        level: 'debug',
        reporters: [createConsoleReporter(target, { streams })],
    });
    streams.info = 'stdout';
    const value = { count: 3 };
    logger.child({ scope: 'api' }).info('Built %o', value);
    logger.warn('Skipped');
    logger.debug('Kept');
    logger.error('Unchanged');
    assert.deepEqual(calls, [
        [target, 'error', '[INFO] [%s] Built %o', 'api', value],
        [target, 'log', '[WARN] %s', 'Skipped'],
        [target, 'debug', '[DEBUG] %s', 'Kept'],
        [target, 'error', '[ERROR] %s', 'Unchanged'],
    ]);
    assert.equal(calls[0]?.at(-1), value);
});

test('rejects invalid stream names at reporter construction', () => {
    assert.throws(
        () =>
            createFancyReporter(undefined, {
                // @ts-expect-error JavaScript callers can pass invalid stream names.
                streams: { warn: 'file' },
            }),
        /Invalid console stream for warn/,
    );
});

function runProbe(source: string) {
    const result = spawnSync(
        process.execPath,
        ['--no-env-file', '--eval', source],
        {
            encoding: 'utf8',
            env: { TERM: 'xterm-256color' },
            timeout: 3_000,
        },
    );
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    return result;
}

test('keeps plain output and failure status separate from fatal diagnostics', () => {
    const { stdout, stderr } = runProbe(`
        import { createLogger } from './src/index.ts';
        import { createConsoleReporter } from './src/console.ts';
        const defaults = createLogger();
        defaults.log('WXT %s', '0.21.5');
        defaults.fail('Build failed');
        defaults.fatal('No entrypoint');
        const routed = createLogger({
            reporters: [createConsoleReporter(undefined, {
                streams: { log: 'stderr', fail: 'stderr', fatal: 'stdout' },
            })],
        });
        routed.log('WXT');
        routed.fail('Failed');
        routed.fatal('Stopped');
    `);
    assert.equal(stdout, 'WXT 0.21.5\n✗ Build failed\n[FATAL] Stopped\n');
    assert.equal(stderr, '‼ No entrypoint\nWXT\n[FAIL] Failed\n');
});

test('routes both reporters to real streams and colors only the destination TTY', () => {
    const { stdout, stderr } = runProbe(`
        import { createLogger } from './src/index.ts';
        import { createConsoleReporter } from './src/console.ts';
        import { createFancyReporter } from './src/fancy.ts';
        Object.defineProperty(process.stdout, 'isTTY', { value: true });
        Object.defineProperty(process.stdout, 'getColorDepth', { value: () => 4 });
        Object.defineProperty(process.stderr, 'isTTY', { value: false });
        const streams = { info: 'stderr', warn: 'stdout' };
        for (const reporter of [createConsoleReporter, createFancyReporter]) {
            const logger = createLogger({ reporters: [reporter(undefined, { streams })] });
            logger.info('Building');
            logger.warn('Skipped');
        }
    `);
    assert.equal(
        stdout,
        '\x1b[33m[WARN]\x1b[39m Skipped\n\x1b[33m⚠\x1b[39m Skipped\n',
    );
    assert.equal(stderr, '[INFO] Building\nℹ Building\n');
});

test('routes browser console messages without process and falls back to log', () => {
    const { stdout } = runProbe(`
        const runtime = process;
        Object.defineProperty(globalThis, 'process', { configurable: true, value: undefined });
        globalThis.window = globalThis;
        const { createLogger } = await import('./src/index.ts');
        const { createFancyReporter } = await import('./src/fancy.ts');
        const calls = [];
        const target = { log: (...args) => calls.push(args) };
        const reporter = createFancyReporter(target, { streams: { info: 'stderr' } });
        const logger = createLogger({ reporters: [reporter] });
        logger.info('fallback');
        target.error = (...args) => calls.push(['error', ...args]);
        logger.info('updated');
        Object.defineProperty(globalThis, 'process', { value: runtime });
        runtime.stdout.write(JSON.stringify(calls));
    `);
    assert.deepEqual(JSON.parse(stdout), [
        ['ℹ %s', 'fallback'],
        ['error', 'ℹ %s', 'updated'],
    ]);
});
