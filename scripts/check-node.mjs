// Use native ESM so the minimum Node.js version loads the built package without a transpiler.
import assert from 'node:assert/strict';

import { createLogger } from '@suveshmoza/zlog';
import {
    createLogger as createCliLogger,
    createTerminalReporter,
} from '@suveshmoza/zlog/cli';
import { createConsoleReporter } from '@suveshmoza/zlog/console';
import { formatError } from '@suveshmoza/zlog/errors';
import { createFancyReporter } from '@suveshmoza/zlog/fancy';
import { createJsonReporter } from '@suveshmoza/zlog/json';
import { LogLevels } from '@suveshmoza/zlog/levels';
import { filterReporter } from '@suveshmoza/zlog/reporters';

const calls = [];
const target = { log: (...args) => calls.push(args) };
for (const createReporter of [createConsoleReporter, createFancyReporter]) {
    const logger = createLogger({
        reporters: [createReporter(target, { color: false })],
    });
    logger.debug('filtered');
    logger.info('item %d', 1);
    logger.fail('failed');
    logger.level = LogLevels.log;
    logger.fail('filtered');
    logger.log('plain');
    logger.fatal('stopped');
}
assert.deepEqual(calls, [
    ['[INFO] item %d', 1],
    ['[FAIL] %s', 'failed'],
    ['plain'],
    ['[FATAL] %s', 'stopped'],
    ['ℹ item %d', 1],
    ['✗ %s', 'failed'],
    ['plain'],
    ['‼ %s', 'stopped'],
]);

const terminalLines = [];
const terminalTarget = { log: (line) => terminalLines.push(line) };
const terminal = { columns: 100, unicode: true };
const reporter = createTerminalReporter(terminalTarget, {
    color: false,
    terminal,
});
createLogger({ reporters: [reporter] }).success('built `%s`', 'manifest.json');
createCliLogger({
    reporter: 'fancy',
    target: terminalTarget,
    color: false,
    terminal,
}).success('ready');
assert.deepEqual(terminalLines, ['✔ built manifest.json', '✔ ready']);

const warnings = [];
const filtered = createLogger({
    reporters: [
        filterReporter(
            (record) => warnings.push(record.args),
            ({ level }) => level === 'warn',
        ),
    ],
});
filtered.info('skip');
filtered.warn('missing %s', 'manifest.json');
assert.deepEqual(warnings, [['missing %s', 'manifest.json']]);

const lines = [];
const logger = createLogger({
    reporters: [createJsonReporter((line) => lines.push(JSON.parse(line)))],
});
logger.info('ready', { count: 1 });
logger.info({ id: 2n });
assert.deepEqual(
    lines.map((record) => record.args),
    [['ready', { count: 1 }], [{ id: '2' }]],
);

assert.equal(createLogger({ level: LogLevels.warn }).level, 'warn');

const custom = createCliLogger({ types: { box: { level: 'info' } } });
assert.equal(custom.child().isEnabled('box'), true);

assert.equal(formatError(new Error('failed'), { stack: false }), 'failed');
