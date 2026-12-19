import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { format } from 'node:util';

import { createLogger } from '../src/cli.ts';

test('detects CI and test runs once independently of color, with explicit overrides', () => {
    for (const [env, expected] of [
        [{ CI: 'true' }, '[info]'],
        [{ GITHUB_ACTIONS: 'true' }, '[info]'],
        [{ NODE_ENV: 'test' }, '[info]'],
        [{ TEST: '1' }, '[info]'],
        [{ CI: 'false', NO_COLOR: '1' }, 'ℹ'],
    ] as const) {
        const result = spawnSync(
            process.execPath,
            [
                '--no-env-file',
                '--eval',
                `
            import {createLogger} from './src/cli.ts';
            const logger=createLogger({color:false});
            process.env.CI='true';
            logger.info('item %d',1);
            createLogger({reporter:'fancy',color:false}).info('ok');
            createLogger({reporter:'basic'}).warn('missing');
        `,
            ],
            { env, encoding: 'utf8', timeout: 3000 },
        );
        assert.equal(result.status, 0, result.stderr);
        assert.equal(result.stdout, expected + ' item 1\nℹ ok\n');
        assert.equal(result.stderr, '[warn] missing\n');
    }
});

test('uses plain output for log and lowercase labels for status and diagnostics', () => {
    const lines: string[] = [];
    const logger = createLogger({
        reporter: 'basic',
        target: { log: (...args) => lines.push(format(...args)) },
    });
    logger.log('banner');
    logger.success('built');
    logger.error('failed');
    assert.deepEqual(lines, ['banner', '[success] built', '[error] failed']);
});

test('selects JSON explicitly and respects the custom reporter array', () => {
    const lines: unknown[] = [];
    const target = { log: (line: unknown) => lines.push(line) };
    createLogger({ target, reporter: 'json' }).warn('test');
    createLogger({ target, reporter: 'json', reporters: [] }).warn('skip');
    assert.equal(lines.length, 1);
    assert.equal(JSON.parse(String(lines[0])).type, 'warn');
});
