// Use native ESM so the minimum Node.js version loads the built package without a transpiler.
import assert from 'node:assert/strict';

import { createLogger } from '@suveshmoza/zlog';
import { createConsoleReporter } from '@suveshmoza/zlog/console';
import { createFancyReporter } from '@suveshmoza/zlog/fancy';
import { createJsonReporter } from '@suveshmoza/zlog/json';
import { LogLevels } from '@suveshmoza/zlog/levels';

const calls = [];
const target = { log: (...args) => calls.push(args) };
for (const createReporter of [createConsoleReporter, createFancyReporter]) {
    const logger = createLogger({
        reporters: [createReporter(target, { color: false })],
    });
    logger.debug('filtered');
    logger.info('item %d', 1);
}
assert.deepEqual(calls, [
    ['[INFO] item %d', 1],
    ['ℹ item %d', 1],
]);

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
