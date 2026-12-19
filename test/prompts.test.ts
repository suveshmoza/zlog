import { jest, test } from 'bun:test';
import assert from 'node:assert/strict';

import { createLogger } from '../src/cli.ts';

test('shares a paused queue across children, timers and explicit flushes', () => {
    jest.useFakeTimers();
    try {
        const lines: unknown[] = [];
        const logger = createLogger({
            reporters: [(r) => lines.push(r.args[0])],
            throttle: { limit: 1, interval: 100 },
        });
        const child = logger.child();
        const { pause, flush, resume } = logger;
        child.info('x');
        child.info('x');
        child.info('x');
        pause();
        jest.advanceTimersByTime(101);
        child.warn('y');
        assert.deepEqual(lines, ['x']);
        flush();
        flush();
        child.info('z');
        child.info('z');
        assert.deepEqual(lines, ['x', 'x (repeated 2 times)', 'y']);
        child.resume();
        resume();
        jest.advanceTimersByTime(101);
        assert.deepEqual(lines, ['x', 'x (repeated 2 times)', 'y', 'z', 'z']);
        assert.equal(jest.getTimerCount(), 0);
    } finally {
        jest.useRealTimers();
    }
});

test('keeps queued items ahead of new messages from a reentrant reporter', () => {
    const lines: unknown[] = [];
    const logger = createLogger({
        reporters: [
            ({ args }) => {
                lines.push(args[0]);
                if (args[0] === 'first') {
                    logger.info('nested');
                    logger.flush();
                }
            },
        ],
    });
    logger.pause();
    logger.info('first');
    logger.info('second');
    logger.resume();
    assert.deepEqual(lines, ['first', 'second', 'nested']);
});

test('flushes a nested burst and respects a new pause during delivery', () => {
    const lines: unknown[] = [];
    const logger = createLogger({
        throttle: { interval: 1000, limit: 1 },
        reporters: [
            ({ args }) => {
                lines.push(args[0]);
                if (args[0] === 'first') {
                    for (let i = 0; i < 3; i++) {
                        logger.info('nested');
                    }
                    logger.flush();
                } else if (args[0] === 'nested (repeated 2 times)') {
                    logger.pause();
                    logger.info('later');
                }
            },
        ],
    });
    logger.pause();
    logger.info('first');
    logger.resume();
    assert.deepEqual(lines, ['first', 'nested', 'nested (repeated 2 times)']);
    logger.resume();
    assert.equal(lines.at(-1), 'later');
});
