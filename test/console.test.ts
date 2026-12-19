import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { formatWithOptions } from 'node:util';

import { createConsoleReporter } from '../src/console.ts';
import { createFancyReporter } from '../src/fancy.ts';
import { type ConsoleTheme, createLogger } from '../src/index.ts';

const projectPath = fileURLToPath(new URL('..', import.meta.url));
const escape = '\u001B';
const reset = `${escape}[39m`;

function runProbe<Result>(source: string, environment: NodeJS.ProcessEnv = {}) {
    // The Bun test runner enables NODE_ENV=test. Isolate color-eligible cases.
    const result = spawnSync(
        process.execPath,
        ['--no-env-file', '--eval', source],
        {
            cwd: projectPath,
            encoding: 'utf8',
            env: { TERM: 'xterm-256color', ...environment },
            timeout: 3_000,
        },
    );
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    return JSON.parse(result.stdout) as Result;
}

test('prepares partial themes and treats custom icons as literal text', () => {
    const calls: unknown[][] = [];
    const target = {
        log(...logArguments: unknown[]) {
            calls.push(logArguments);
        },
    };
    const theme: ConsoleTheme = { info: { icon: '%c%% ✓' } };
    const logger = createLogger({
        reporters: [
            createConsoleReporter(target, {
                prefix: 'both',
                color: false,
                theme,
            }),
        ],
    });
    theme.info = { icon: 'changed' };
    logger.info('Copied %d files', 3);
    logger.success('Finished');

    assert.deepEqual(
        calls.map(([format, ...logArguments]) =>
            formatWithOptions({ colors: false }, format, ...logArguments),
        ),
        ['%c%% ✓ [INFO] Copied 3 files', '✔ [SUCCESS] Finished'],
    );
});

test('plain log preserves native arguments, caller placeholders and child metadata', () => {
    const calls: unknown[][] = [];
    const target = { log: (...args: unknown[]) => calls.push(args) };
    const logger = createLogger({
        reporters: [createConsoleReporter(target, { prefix: 'both' })],
    });
    const detail = { target: 'chrome' };
    logger.log();
    logger.log('100% ready');
    logger.log('%s %o', 'result', detail);
    logger.child({ scope: 'build', context: detail }).log('Done in %d ms', 5);
    assert.deepEqual(calls, [
        [],
        ['100% ready'],
        ['%s %o', 'result', detail],
        ['[%s] %O Done in %d ms', 'build', detail, 5],
    ]);
    assert.equal(calls[2]?.[2], detail);
});

test('an empty icon leaves no separator before native text or scope', () => {
    const calls: unknown[][] = [];
    const target = {
        log(...logArguments: unknown[]) {
            calls.push(logArguments);
        },
    };
    const logger = createLogger({
        reporters: [
            createFancyReporter(target, {
                theme: { info: { icon: '' } },
            }),
        ],
    });
    logger.info('Still literal %s and %%');
    logger.child({ scope: 'api%s' }).info('Ready %d', 2);

    assert.deepEqual(
        calls.map(([format, ...logArguments]) =>
            formatWithOptions({ colors: false }, format, ...logArguments),
        ),
        ['Still literal %s and %%', '[api%s] Ready 2'],
    );
});

test('preserves native argument lists when the log shape or target method changes', () => {
    const calls: unknown[][] = [];
    const target = {
        info(...args: unknown[]) {
            calls.push(args);
        },
    };
    const root = createLogger({ reporters: [createConsoleReporter(target)] });
    const field = { count: 3 };
    root.info();
    root.info('count %d');
    root.info('count %d', 1);
    root.info(field, 'detail');
    root.info('count %d', 2, field);
    target.info = Object.assign(
        (...args: unknown[]) => calls.push(['new', ...args]),
        {
            call: null,
        },
    );
    root.info('count %d', 3);
    root.child({ scope: 'api' }).info('count %d', 4);
    root.child({ context: field }).info('count %d');

    assert.deepEqual(calls, [
        ['[INFO]'],
        ['[INFO] %s', 'count %d'],
        ['[INFO] count %d', 1],
        ['[INFO]', field, 'detail'],
        ['[INFO] count %d', 2, field],
        ['new', '[INFO] count %d', 3],
        ['new', '[INFO] [%s] count %d', 'api', 4],
        ['new', '[INFO] %O %s', field, 'count %d'],
    ]);
});

test('rejects control characters in icons and invalid hex colors at construction', () => {
    assert.throws(() =>
        createLogger({
            console: { theme: { info: { icon: `${escape}[31m` } } },
        }),
    );
    assert.throws(() =>
        createLogger({
            console: { theme: { info: { color: '#xyzxyz' } } },
        }),
    );
});

test('import, explicit reporters, and child creation avoid host detection', () => {
    const result = runProbe<{
        exports: string[];
        hostReads: number;
        defaultDetectsHost: boolean;
    }>(`
        const stdout = process.stdout;
        const nodeVersion = process.versions.node;
        let hostReads = 0;
        Object.defineProperty(process.versions, 'node', {
            configurable: true,
            get() {
                hostReads++;
                return nodeVersion;
            },
        });
        const module = await import('./src/index.ts');
        const logger = module.createLogger({ reporters: [() => {}] });
        const child = logger.child({ scope: 'probe' });
        child.info('ready');
        const initialReads = hostReads;
        module.createLogger();
        stdout.write(JSON.stringify({
            exports: Object.keys(module),
            hostReads: initialReads,
            defaultDetectsHost: hostReads > initialReads,
        }));
    `);
    assert.deepEqual(result, {
        exports: ['createLogger'],
        hostReads: 0,
        defaultDetectsHost: true,
    });
});

test('uses per-stream TTY capabilities, RGB and palette colors, and prefix resets', () => {
    const result = runProbe<string[]>(`
        import { formatWithOptions } from 'node:util';
        import { createLogger } from './src/index.ts';
        const output = [];
        const capture = (...args) => {
            output.push(formatWithOptions({ colors: false }, ...args));
        };
        console.info = capture;
        console.warn = capture;
        Object.defineProperties(process.stdout, {
            isTTY: { configurable: true, value: true },
            getColorDepth: { configurable: true, value: () => 24 },
        });
        Object.defineProperty(process.stderr, 'isTTY', {
            configurable: true,
            value: false,
        });
        const options = {
            console: {
                theme: { info: { color: '#ff0000' }, success: { color: false } },
            },
        };
        const rgb = createLogger(options);
        Object.defineProperty(process.stdout, 'getColorDepth', {
            configurable: true,
            value: () => 4,
        });
        const palette = createLogger(options);
        rgb.child({ scope: 'api' }).info('Load %d', 2);
        rgb.warn('No TTY');
        rgb.success('No color for success');
        palette.info('Approximate RGB');
        process.stdout.write(JSON.stringify(output));
    `);
    assert.deepEqual(result, [
        `${escape}[38;2;255;0;0mℹ${reset} [api] Load 2`,
        '⚠ No TTY',
        '✔ No color for success',
        `${escape}[31mℹ${reset} Approximate RGB`,
    ]);
});

test('styles browser console prefixes with CSS and resets before the scope', () => {
    const result = runProbe<{
        call: unknown[];
        defaultCall: unknown[];
        message: string;
        browserEnvironment: object;
    }>(`
        import { formatWithOptions } from 'node:util';
        const runtime = process;
        Object.defineProperty(globalThis, 'process', {
            configurable: true,
            value: undefined,
        });
        globalThis.window = globalThis;
        globalThis.document = {};
        let call;
        let browserEnvironment;
        console.info = (...args) => { call = args; };
        const { createLogger } = await import('./src/index.ts');
        createLogger().info('Found %d', 3);
        const defaultCall = call;
        const logger = createLogger({
            console: {
                theme: { info: { icon: '◆%s', color: '#38bdf8' } },
                environment: {
                    isCI(env) {
                        browserEnvironment = env;
                        return false;
                    },
                },
            },
        });
        logger.child({ scope: 'browser' }).info('Found %d', 4);
        Object.defineProperty(globalThis, 'process', {
            configurable: true,
            value: runtime,
        });
        const message = formatWithOptions({ colors: false }, ...call);
        runtime.stdout.write(JSON.stringify({ call, defaultCall, message, browserEnvironment }));
    `);
    assert.equal(result.message, '◆%s [browser] Found 4');
    assert.deepEqual(result.browserEnvironment, {});
    assert.equal(String(result.call[0]).split('%c').length, 3);
    assert.ok(
        result.call.some((argument) =>
            String(argument).replaceAll(' ', '').includes('color:#38bdf8'),
        ),
    );
    assert.ok(result.call.includes(''));
    assert.ok(!result.message.includes(escape));
    assert.deepEqual(result.defaultCall, [
        '%cℹ%c Found %d',
        'color: #06b6d4',
        '',
        3,
    ]);
});

test('auto mode enables color in a pipe only when forced', () => {
    const source = `
        import { formatWithOptions } from 'node:util';
        import { createLogger } from './src/index.ts';
        let text;
        console.info = (...args) => { text = formatWithOptions({}, ...args); };
        const logger = createLogger({
            console: { theme: { info: { color: '#38bdf8' } } },
        });
        logger.info('ready');
        process.stdout.write(JSON.stringify(text));
    `;
    for (const environment of [
        {},
        { FORCE_COLOR: '0' },
        { FORCE_COLOR: 'false' },
    ]) {
        assert.equal(runProbe(source, environment), 'ℹ ready');
    }
    assert.equal(
        runProbe(source, { FORCE_COLOR: '3' }),
        `${escape}[38;2;56;189;248mℹ${reset} ready`,
    );
});

test('built-in CI and test checks veto forced color, with a CI=false opt-out', () => {
    const source = `
        import { formatWithOptions } from 'node:util';
        import { createConsoleReporter } from './src/console.ts';
        import { createLogger } from './src/index.ts';
        let checks = 0;
        const lines = [];
        const target = { info: (...args) => lines.push(formatWithOptions({}, ...args)) };
        const logger = createLogger({
            reporters: [createConsoleReporter(target, {
                color: true,
                environment: {
                    isCI: () => { checks++; return false; },
                    isTest: () => { checks++; return false; },
                },
            })],
        });
        logger.info('ready');
        process.stdout.write(JSON.stringify({ text: lines[0], checks }));
    `;
    for (const environment of [
        { CI: 'true' },
        { CONTINUOUS_INTEGRATION: '1' },
        { GITHUB_ACTIONS: 'true' },
        { NODE_ENV: 'test' },
        { NODE_TEST_CONTEXT: 'child-v8' },
        { NO_COLOR: '1' },
    ]) {
        assert.deepEqual(
            runProbe(source, { ...environment, FORCE_COLOR: '3' }),
            { text: '[INFO] ready', checks: 0 },
        );
    }
    assert.deepEqual(
        runProbe(source, { CI: 'false', GITHUB_ACTIONS: 'true' }),
        { text: `${escape}[36m[INFO]${reset} ready`, checks: 2 },
    );
});

test('runs additive hooks once when eligible and skips uncolored targets', () => {
    const source = `
        import { formatWithOptions } from 'node:util';
        import { createConsoleReporter } from './src/console.ts';
        import { createLogger } from './src/index.ts';
        const lines = [];
        const target = { info: (...args) => lines.push(formatWithOptions({}, ...args)) };
        let ciChecks = 0;
        let testChecks = 0;
        let skippedChecks = 0;
        let threwAtConstruction = false;
        const logger = createLogger({
            reporters: [createConsoleReporter(target, {
                color: true,
                environment: {
                    isCI: (env) => { ciChecks++; return env.COMPANY_BUILD === '1'; },
                    isTest: (env) => { testChecks++; return env.FIXTURE_RUN === '1'; },
                },
            })],
        });
        logger.info('ready');
        logger.child({ scope: 'job' }).info('started');
        createConsoleReporter(target, {
            environment: { isCI: () => { skippedChecks++; return false; } },
        });
        createConsoleReporter(target, {
            color: false,
            environment: { isTest: () => { skippedChecks++; return false; } },
        });
        try {
            createConsoleReporter(target, {
                color: true,
                environment: { isCI: () => { throw new Error('detector failed'); } },
            });
        } catch (error) {
            threwAtConstruction = error.message === 'detector failed';
        }
        process.stdout.write(JSON.stringify({
            lines, ciChecks, testChecks, skippedChecks, threwAtConstruction,
        }));
    `;

    const expected = {
        lines: ['[INFO] ready', '[INFO] [job] started'],
        ciChecks: 1,
        testChecks: 1,
        skippedChecks: 0,
        threwAtConstruction: true,
    };
    assert.deepEqual(
        runProbe(source, { CI: 'false', FIXTURE_RUN: '1' }),
        expected,
    );
    assert.deepEqual(runProbe(source, { CI: 'false', COMPANY_BUILD: '1' }), {
        ...expected,
        testChecks: 0,
    });
});
