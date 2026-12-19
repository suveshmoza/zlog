import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { format } from 'node:util';

import { createLogger as createCliLogger } from '../src/cli.ts';
import { formatError } from '../src/errors.ts';
import { createLogger } from '../src/index.ts';
import { createJsonReporter } from '../src/json.ts';

test('formats multiline messages and nested causes with basic or fancy stack spacing', () => {
    const cause = new TypeError('Missing entrypoint');
    cause.stack = 'TypeError: Missing entrypoint\n    at /project/find.ts:7:2';
    const error = new Error('Build failed\nTry again', { cause });
    error.stack = [
        'Error: Build failed',
        'Try again',
        '    at build (file:///project/build.ts:42:3)',
        '    at /other/project/main.ts:1:1',
    ].join('\n');

    assert.equal(
        formatError(error, { cwd: '/project', basic: true }),
        [
            'Build failed',
            'Try again',
            '  at build (build.ts:42:3)',
            '  at /other/project/main.ts:1:1',
            '',
            '  [cause]: Missing entrypoint',
            '    at find.ts:7:2',
        ].join('\n'),
    );
    assert.equal(
        formatError(error, { cwd: '/project/' }),
        [
            'Build failed',
            'Try again',
            '',
            '    at build (build.ts:42:3)',
            '    at /other/project/main.ts:1:1',
            '',
            '  [cause]: Missing entrypoint',
            '',
            '      at find.ts:7:2',
        ].join('\n'),
    );
});

test('uses the current directory by default and supports Windows paths and file URLs', () => {
    const error = new Error('Missing');
    error.stack = `Error: Missing\n    at ${process.cwd()}/file.ts:2:3`;
    assert.equal(formatError(error), 'Missing\n\n    at file.ts:2:3');
    error.stack =
        'Error: Missing\n    at C:\\work\\file.ts:2:3\n    at file:///C:/work/package/index.ts:1:9';
    assert.equal(
        formatError(error, { cwd: 'C:\\work' }),
        'Missing\n\n    at file.ts:2:3\n    at package/index.ts:1:9',
    );
});

test('hides all stacks without reading them and stops on circular causes', () => {
    const cause = new Error('Missing file');
    const error = new Error('Build failed', { cause });
    cause.cause = error;
    for (const value of [error, cause]) {
        Object.defineProperty(value, 'stack', {
            get() {
                throw new Error('stack was read');
            },
        });
    }
    assert.equal(
        formatError(error, { stack: false }),
        'Build failed\n\n  [cause]: Missing file\n\n    [cause]: [Circular]',
    );
});

test('shows non-error causes when a stack is unavailable', () => {
    const error = new Error('Failure', { cause: 'unavailable' });
    error.stack = undefined;
    assert.equal(formatError(error), 'Failure\n\n  [cause]: unavailable');
    error.cause = { code: 404 };
    assert.equal(formatError(error), 'Failure\n\n  [cause]: { code: 404 }');
});

test('preserves browser frames when the stack has no heading and process is missing', () => {
    const result = spawnSync(
        process.execPath,
        [
            '--no-env-file',
            '--eval',
            `
        const runtime = process;
        Object.defineProperty(globalThis, 'process', { configurable: true, value: undefined });
        const { formatError } = await import('./src/errors.ts');
        const error = new Error('Failed', { cause: { code: 42 } });
        error.stack = 'load@https://example.test/app.js:12:9';
        const text = formatError(error);
        Object.defineProperty(globalThis, 'process', { value: runtime });
        runtime.stdout.write(text);
    `,
        ],
        { encoding: 'utf8', timeout: 3_000 },
    );
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    assert.equal(
        result.stdout,
        'Failed\n\n    load@https://example.test/app.js:12:9\n\n  [cause]: {"code":42}',
    );
});

test('keeps the original stack, causes and custom properties for JSON reporters', () => {
    const error = Object.assign(
        new Error('Build failed', { cause: new Error('Missing file') }),
        { code: 'ENOENT' },
    );
    const stack = error.stack;
    const lines: string[] = [];
    const logger = createLogger({
        reporters: [
            ({ args }) => {
                if (args[0] instanceof Error) {
                    lines.push(formatError(args[0], { stack: false }));
                }
            },
            createJsonReporter((line) => lines.push(line)),
        ],
    });
    logger.error(error);
    assert.equal(lines[0], 'Build failed\n\n  [cause]: Missing file');
    const [detail] = JSON.parse(lines[1]!).args;
    assert.equal(detail.stack, stack);
    assert.equal(detail.cause.message, 'Missing file');
    assert.equal(detail.code, 'ENOENT');
});

test('CLI stack options affect text without changing the error in JSON', () => {
    const error = new Error('Build failed', {
        cause: new Error('No entrypoint'),
    });
    const lines: string[] = [];
    const target = { log: (...args: unknown[]) => lines.push(format(...args)) };
    createCliLogger({
        target,
        reporter: 'basic',
        errors: { stack: false },
    }).error(error);
    createCliLogger({
        target,
        reporter: 'json',
        errors: { stack: false },
    }).error(error);
    assert.equal(lines[0], '[error] Build failed\n\n  [cause]: No entrypoint');
    const json = JSON.parse(lines[1]!);
    assert.equal(json.args[0].stack, error.stack);
    assert.equal(json.args[0].cause.message, 'No entrypoint');
});
