import { test } from 'bun:test';
import assert from 'node:assert/strict';

import { createLogger } from '../src/cli.ts';
import { createOnceCache } from '../src/once.ts';

test('matches exact ordered argument sequences within each log type', () => {
    const { first } = createOnceCache();
    const sequences = [
        ['a', 'b'],
        ['b', 'a'],
        ['a'],
        ['a', 'b', undefined],
        ['a,b'],
        [],
        [undefined],
        [null],
        ['1'],
        [1],
        [1n],
        [true],
        [NaN],
        [Symbol('id')],
        [Symbol('id')],
    ];
    for (const args of sequences) {
        assert.equal(first('warn', args), true);
        assert.equal(first('log', args), true);
    }
    for (const args of sequences) {
        assert.equal(first('warn', [...args]), false);
        assert.equal(first('log', [...args]), false);
    }
});

test('matches objects and functions by identity without reading or serializing them', () => {
    const { first } = createOnceCache();
    const value = { code: 1 };
    const callback = () => {};
    const proxy = new Proxy(
        {},
        {
            get() {
                throw new Error('unexpected property read');
            },
        },
    );
    const cycle: unknown[] = [];
    cycle.push(cycle);
    assert.equal(first('warn', ['item', value, callback, proxy, cycle]), true);
    value.code++;
    assert.equal(first('warn', ['item', value, callback, proxy, cycle]), false);
    assert.equal(
        first('warn', ['item', { ...value }, callback, proxy, cycle]),
        true,
    );
    assert.equal(first('warn', ['item', value, () => {}, proxy, cycle]), true);
});

test('reset clears only the selected cache across every type', () => {
    const shared = createOnceCache();
    const other = createOnceCache();
    const args = ['deprecated', {}];
    assert.equal(shared.first('warn', args), true);
    assert.equal(shared.first('log', []), true);
    assert.equal(other.first('warn', args), true);
    shared.reset();
    assert.equal(shared.first('warn', args), true);
    assert.equal(shared.first('log', []), true);
    assert.equal(other.first('warn', args), false);
});

test('ignores filtered calls and resets the selected cache across detached methods', () => {
    for (const scope of ['logger', 'family'] as const) {
        const lines: string[] = [];
        const logger = createLogger({
            once: { scope },
            level: 'silent',
            reporters: [(r) => lines.push(r.type)],
        });
        const child = logger.child();
        const { warnOnce, resetOnce } = child;
        warnOnce('item');
        logger.level = 'info';
        warnOnce('item');
        warnOnce('item');
        child.logOnce('item');
        logger.warnOnce('item');
        assert.deepEqual(
            lines,
            scope === 'family' ? ['warn', 'log'] : ['warn', 'log', 'warn'],
        );
        resetOnce();
        warnOnce('item');
        assert.equal(lines.length, scope === 'family' ? 3 : 4);
    }
});
