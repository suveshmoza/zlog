import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { createTerminalReporter } from '../src/cli.ts';
import { levelDefaults } from '../src/console-reporter.ts';
import { createLogger } from '../src/index.ts';
import { formatTerminal } from '../src/terminal.ts';

const timestamp = Date.UTC(2026, 2, 18, 12, 34, 2);
const time = new Date(timestamp).toLocaleTimeString();

function type(name: keyof typeof levelDefaults) {
    const [method, icon, color] = levelDefaults[name];
    const stream =
        method === 'warn' || method === 'error' ? 'stderr' : 'stdout';
    return { name, icon, color, label: name.toUpperCase(), stream } as const;
}

test('skips width detection and time formatting until timestamps are enabled', () => {
    const clock = '12:34:02';
    const source = `
        import { createLogger as cli, createTerminalReporter } from './src/cli.ts';
        import { createLogger } from './src/index.ts';
        let reads = 0, formats = 0;
        Object.defineProperty(process.stdout, 'columns', {
            get() { reads++; return 80; },
        });
        Date.prototype.toLocaleTimeString = () => { formats++; return '${clock}'; };
        function render(terminal) {
            const lines = [];
            const target = { log: line => lines.push(line) };
            const options = { color: false, terminal };
            for (const reporter of ['fancy', 'auto']) {
                cli({ ...options, target, reporter }).success('done');
            }
            const standalone = createTerminalReporter(target, options);
            createLogger({ reporters: [standalone] }).success('done');
            return lines;
        }
        const plain = [render(), render({ timestamps: false }), render({ columns: 100 })];
        const disabled = { reads, formats };
        const timed = render({ timestamps: true });
        process.stdout.write(JSON.stringify({ plain, disabled, timed }));
    `;
    const result = spawnSync(
        process.execPath,
        ['--no-env-file', '--eval', source],
        { encoding: 'utf8', env: { TERM: 'xterm' }, timeout: 3_000 },
    );
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    const { plain, disabled, timed } = JSON.parse(result.stdout);
    assert.deepEqual(disabled, { reads: 0, formats: 0 });
    const expected = ['✔ done', '✔ done', '✔ done'];
    assert.deepEqual(plain, [expected, expected, expected]);
    assert.deepEqual(
        timed,
        expected.map((text) => text.padEnd(80 - clock.length - 2) + clock),
    );
});

test('keeps plain output unprefixed unless timestamps are enabled at a narrow width', () => {
    const log = type('log');
    assert.equal(
        formatTerminal('WXT 0.21.5', log, timestamp, true, { columns: 0 }),
        'WXT 0.21.5',
    );
    assert.equal(
        formatTerminal('Next steps', log, timestamp, false, {
            columns: 120,
            timestamps: false,
        }),
        'Next steps',
    );
    assert.equal(
        formatTerminal('Next steps', log, timestamp, false, {
            columns: 60,
            timestamps: true,
        }),
        `[${time}] Next steps`,
    );
});

test('aligns only the first line at wide widths and moves the time before narrow or long output', () => {
    const message = 'Built extension\n  └─ manifest.json';
    const success = type('success');
    for (const columns of [0, 60, 80, 100]) {
        let first = '✔ Built extension';
        if (columns >= 80) {
            first = first.padEnd(columns - time.length - 2) + time;
        } else if (columns) {
            first = `[${time}] ${first}`;
        }
        assert.equal(
            formatTerminal(message, success, timestamp, false, {
                columns,
                timestamps: true,
                unicode: true,
            }),
            first + '\n  └─ manifest.json',
        );
    }
    const long = 'x'.repeat(80);
    assert.equal(
        formatTerminal(long, success, timestamp, true, {
            columns: 80,
            timestamps: true,
            unicode: true,
        }),
        `\x1b[90m[${time}]\x1b[39m \x1b[32m✔\x1b[39m ${long}`,
    );
});

test('counts wide characters and joined emoji while ignoring ANSI and combining marks', () => {
    const message = '\x1b[31m箱\x1b[39m e\u0301 👩‍💻';
    const actual = formatTerminal(message, type('success'), timestamp, true, {
        columns: 90,
        timestamps: true,
        unicode: true,
    });
    // Two columns for the icon and space, seven columns for the message.
    assert.equal(
        actual,
        '\x1b[32m✔\x1b[39m ' +
            message +
            ' '.repeat(90 - 9 - time.length - 2) +
            `\x1b[90m${time}\x1b[39m`,
    );
});

test('formats diagnostic badges with blank lines and optional inline highlighting', () => {
    for (const name of ['warn', 'error', 'fatal'] as const) {
        const entry = type(name);
        const message = 'Check `src/index.ts` _now_';
        const background = name === 'warn' ? 43 : 41;
        const options = { columns: 0 };
        assert.equal(
            formatTerminal(message, entry, timestamp, false, options),
            `\n ${entry.label}  Check src/index.ts now\n`,
        );
        assert.equal(
            formatTerminal(message, entry, timestamp, true, options),
            `\n\x1b[${background}m\x1b[30m ${entry.label} \x1b[39m\x1b[49m Check \x1b[36msrc/index.ts\x1b[39m \x1b[4mnow\x1b[24m\n`,
        );
    }
});

test('uses custom labels, icons, color and spacing with ASCII fallback', () => {
    const settings = { columns: 0, unicode: false };
    assert.equal(
        formatTerminal('ready', type('success'), timestamp, false, settings),
        '[SUCCESS] ready',
    );
    assert.equal(
        formatTerminal('ready', type('success'), timestamp, true, {
            ...settings,
            spacing: 2,
            theme: { success: { icon: '+', color: 'blue' } },
        }),
        '\x1b[34m+\x1b[39m  ready',
    );
    assert.equal(
        formatTerminal('missing', type('warn'), timestamp, true, {
            ...settings,
            theme: { warn: { label: 'CHECK', color: false } },
        }),
        '\n CHECK  missing\n',
    );
    const custom = { ...type('info'), name: 'start', icon: '', label: 'START' };
    assert.equal(
        formatTerminal('build', custom, timestamp, false, settings),
        'START build',
    );
    assert.equal(
        formatTerminal(
            'failed',
            { ...type('error'), icon: '!' },
            timestamp,
            false,
            settings,
        ),
        '\n! failed\n',
    );
    assert.throws(
        () =>
            formatTerminal('hi', type('info'), timestamp, false, {
                theme: { info: { icon: '\x1b[0m' } },
            }),
        /plain text/,
    );
});

test('detects the destination width and unsupported terminals, then handles a missing process', () => {
    const source = `
        import { formatTerminal } from './src/terminal.ts';
        const runtime = process;
        Object.defineProperty(process.stdout, 'columns', { value: 0 });
        Object.defineProperty(process.stderr, 'columns', { value: 60 });
        const info = ${JSON.stringify(type('info'))};
        const options = { timestamps: true };
        const out = formatTerminal('done', info, ${timestamp}, false, options);
        const err = formatTerminal('done', { ...info, stream: 'stderr' }, ${timestamp}, false, options);
        Object.defineProperty(globalThis, 'process', { configurable: true, value: undefined });
        const browser = formatTerminal('done', info, ${timestamp}, false, options);
        Object.defineProperty(globalThis, 'process', { value: runtime });
        runtime.stdout.write(JSON.stringify([out, err, browser, new Date(${timestamp}).toLocaleTimeString()]));
    `;
    const result = spawnSync(
        process.execPath,
        ['--no-env-file', '--eval', source],
        {
            encoding: 'utf8',
            env: { ...process.env, TERM: 'dumb' },
            timeout: 3_000,
        },
    );
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    const [out, err, browser, childTime] = JSON.parse(result.stdout);
    assert.deepEqual(
        [out, err, browser],
        ['[INFO] done', `[${childTime}] [INFO] done`, 'ℹ done'],
    );
});

test('enables terminal formatting through the standalone reporter and uses routed streams', () => {
    const lines: unknown[] = [];
    const reporter = createTerminalReporter(
        { error: (line) => lines.push(line) },
        {
            color: false,
            streams: { success: 'stderr' },
            terminal: {
                columns: 0,
                spacing: 2,
                theme: { success: { icon: '+' } },
            },
        },
    );
    createLogger({ reporters: [reporter] }).success(
        'built `%s`',
        'manifest.json',
    );
    assert.deepEqual(lines, ['+  built manifest.json']);
});

test('validates terminal settings and stream routing before logging', () => {
    assert.throws(
        () => createTerminalReporter(undefined, { terminal: { columns: 1.5 } }),
        RangeError,
    );
    assert.throws(
        () =>
            createTerminalReporter(undefined, {
                // @ts-expect-error Only stdout and stderr are supported.
                streams: { info: 'invalid' },
            }),
        /Invalid console stream/,
    );
    assert.throws(
        () => createTerminalReporter(undefined, { terminal: { spacing: -1 } }),
        RangeError,
    );
    assert.throws(
        () =>
            createTerminalReporter(undefined, {
                terminal: { theme: { warn: { icon: '\n' } } },
            }),
        TypeError,
    );
});

test('handles format tokens and bigint fields when the runtime has no native formatter', () => {
    const result = spawnSync(
        process.execPath,
        [
            '--no-env-file',
            '--eval',
            `
        import {createLogger} from './src/cli.ts';
        const runtime = process;
        Object.defineProperty(globalThis,'process',{configurable:true,value:undefined});
        const lines=[];
        const target={log:line=>lines.push(line)};
        const logger=createLogger({reporter:'fancy',target,terminal:{columns:0}});
        logger.log('%s 100%%','loaded');
        logger.log('large',{bytes:7n});
        logger.log('%j %d', 'text', Symbol());
        Object.defineProperty(globalThis,'process',{value:runtime});
        console.log(lines.join('\\n'));
    `,
        ],
        { encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
        result.stdout,
        'loaded 100%\nlarge {"bytes":"7"}\n"text" NaN\n',
    );
});
