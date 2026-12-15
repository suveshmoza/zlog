import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { cpus, release } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { buildRunner, runChrome, runRuntime } from './launch.ts';
import { type BenchmarkReport, writeReport } from './report.ts';
import type { Settings } from './workloads.ts';

const root = resolve(import.meta.dir, '..');
const packageNames = [
    'zlog',
    'consola',
    'pino',
    'loglevel',
    'debug',
    '@logtape/logtape',
    'tslog',
];
const runtimes = ['node', 'bun', 'chrome'] as const;
type Runtime = (typeof runtimes)[number];

function chromePath(configured?: string): string {
    if (configured) {
        return configured;
    }
    const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    if (existsSync(mac)) {
        return mac;
    }
    const detected = Bun.which('google-chrome') ?? Bun.which('chromium');
    if (!detected) {
        throw new Error(
            'Pass --chrome or set CHROME_PATH to a Chrome or Chromium binary',
        );
    }
    return detected;
}

async function packageVersions(): Promise<Record<string, string>> {
    const versions = await Promise.all(
        packageNames.map(async (name) => {
            const directory =
                name === 'zlog' ? root : join(root, 'node_modules', name);
            const manifest = (await Bun.file(
                join(directory, 'package.json'),
            ).json()) as {
                version: string;
            };
            return [name, manifest.version] as const;
        }),
    );
    return Object.fromEntries(versions);
}

function parseRuntime(value: string): Runtime[] {
    if (value === 'all') {
        return [...runtimes];
    }
    const runtime = runtimes.find((entry) => entry === value);
    if (!runtime) {
        throw new Error('--runtime must be all, node, bun, or chrome');
    }
    return [runtime];
}

async function main(): Promise<void> {
    const { values } = parseArgs({
        options: {
            runtime: { type: 'string', default: 'all' },
            node: {
                type: 'string',
                default: process.env['NODE_BINARY'] ?? 'node',
            },
            chrome: { type: 'string' },
            samples: { type: 'string', default: '7' },
            output: {
                type: 'string',
                default: join(root, 'benchmark', 'results'),
            },
            help: { type: 'boolean' },
        },
    });
    if (values.help) {
        console.log(
            'bun run benchmark [--runtime all|node|bun|chrome] [--node PATH] ' +
                '[--chrome PATH] [--samples 3–25] [--output FILE_STEM]',
        );
        return;
    }
    const rounds = Number(values.samples);
    if (!Number.isInteger(rounds) || rounds < 3 || rounds > 25) {
        throw new Error('--samples must be an integer between 3 and 25');
    }

    const selected = parseRuntime(values.runtime);
    const chrome = selected.includes('chrome')
        ? chromePath(values.chrome ?? process.env['CHROME_PATH'])
        : undefined;
    const settings: Settings = {
        rounds,
        warmup_ms: 35,
        sample_ms: 65,
        seed: 24_819,
    };
    const report: BenchmarkReport = {
        measured_at: new Date().toISOString(),
        host: {
            platform: process.platform,
            architecture: process.arch,
            os_release: release(),
            cpu: cpus()[0]?.model ?? 'unknown',
            logical_cores: cpus().length,
        },
        settings,
        packages: await packageVersions(),
        runs: [],
    };

    const work = await mkdtemp(join(root, '.zlog-bench-'));
    try {
        const nodeRunner = selected.some((entry) => entry !== 'chrome')
            ? await buildRunner(root, work, 'node')
            : undefined;
        for (const runtime of selected) {
            if (runtime === 'chrome') {
                const browserRunner = await buildRunner(root, work, 'browser');
                report.runs.push(
                    await runChrome(chrome!, browserRunner, work, settings),
                );
            } else {
                const binary =
                    runtime === 'bun' ? process.execPath : values.node;
                report.runs.push(
                    await runRuntime(runtime, binary, nodeRunner!, settings),
                );
            }
        }
        const output = resolve(values.output);
        await mkdir(dirname(output), { recursive: true });
        await writeReport(report, output);
        console.log(`Wrote ${output}.md and ${output}.json`);
    } finally {
        await rm(work, { recursive: true, force: true });
    }
}

await main();
