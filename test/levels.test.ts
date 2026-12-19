import { test } from 'bun:test';
import assert from 'node:assert/strict';

import { createLogger } from '../src/index.ts';
import { LogLevels } from '../src/levels.ts';

test('level constants keep their literal names and threshold roles', () => {
    assert.ok(Object.isFrozen(LogLevels));
    for (const [name, value] of Object.entries(LogLevels)) {
        assert.equal(name, value);
    }
    const logger = createLogger({ level: LogLevels.info });
    assert.equal(logger.isEnabled(LogLevels.success), true);
    logger.level = LogLevels.silent;
    assert.equal(logger.isEnabled(LogLevels.error), false);
    // @ts-expect-error A success event uses the info threshold.
    assert.throws(() => createLogger({ level: LogLevels.success }), RangeError);
});
