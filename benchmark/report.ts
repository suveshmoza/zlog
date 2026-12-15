import assert from 'node:assert/strict';
import { basename } from 'node:path';

import {
    type Sample,
    type Scenario,
    scenarios,
    type Settings,
} from './workloads.ts';

export interface RuntimeRun {
    runtime: 'node' | 'bun' | 'chrome';
    version: string;
    samples: Sample[];
}

export interface BenchmarkReport {
    measured_at: string;
    host: {
        platform: string;
        architecture: string;
        os_release: string;
        cpu: string;
        logical_cores: number;
    };
    settings: Settings;
    packages: Record<string, string>;
    runs: RuntimeRun[];
}

const runtimeNames = {
    node: 'Node.js',
    bun: 'Bun',
    chrome: 'Chrome',
} as const;

const scenarioNames = {
    filtered: 'Filtered calls',
    console: 'Console to memory',
    structured: 'JSON to memory',
} as const;

function resultTiming(
    samples: Sample[],
    name: string,
    scenario: Scenario,
    rounds: number,
) {
    const selected = samples.filter(
        (sample) => sample.name === name && sample.scenario === scenario,
    );
    if (!selected.length) {
        return undefined;
    }
    assert.equal(selected.length, rounds, `${name} / ${scenario} sample count`);
    const times = selected.map(
        (sample) => (sample.elapsed_ms * 1_000_000) / sample.calls,
    );
    times.sort((left, right) => left - right);
    const midpoint = (times.length - 1) / 2;
    return (times[Math.floor(midpoint)]! + times[Math.ceil(midpoint)]!) / 2;
}

function resultsTable(report: BenchmarkReport, scenario: Scenario): string[] {
    const names = Object.keys(report.packages);
    const rounds = report.settings.rounds;
    const columns = report.runs.map(({ runtime }) => runtimeNames[runtime]);
    const rankColumn = Math.max(
        0,
        report.runs.findIndex(({ runtime }) => runtime === 'node'),
    );
    const results = names.map((name) => {
        const timings = report.runs.map(({ samples }) =>
            resultTiming(samples, name, scenario, rounds),
        );
        return {
            name,
            timings,
            median: timings[rankColumn] ?? Infinity,
        };
    });
    results.sort(
        (left, right) =>
            (left.median === right.median ? 0 : left.median - right.median) ||
            left.name.localeCompare(right.name, 'en'),
    );
    const rows = [
        `### ${scenarioNames[scenario]}`,
        '',
        `| Logger | ${columns.join(' | ')} |`,
        `| --- | ${columns.map(() => '---:').join(' | ')} |`,
    ];
    for (const { name, timings } of results) {
        if (timings.some((timing) => timing !== undefined)) {
            const cells = timings.map((timing) => timing?.toFixed(2) ?? '—');
            rows.push(`| \`${name}\` | ${cells.join(' | ')} |`);
        }
    }
    rows.push('');
    return rows;
}

const methodology = `## Workloads

- **Filtered** calls a debug method with a formatted message while the logger is set to info.
  The \`debug\` package uses a disabled namespace.
- **Console to memory** emits \`event %d\` with a changing number or uses the library’s equivalent
  interpolation. The sink receives the reporter’s output without rendering it. Some loggers
  forward native arguments, while others format them before handoff. Chrome runs in real pages
  with intercepted console methods, which are the end of the measured logging path.
- **JSON to memory** emits the plain message \`event\` with a fresh object containing a changing
  \`iteration\` and fixed \`service\` field. The sink receives a complete JSON string from
  first-party formatting. Field layout, metadata, and byte count can differ by logger.

Each sample runs in a fresh process or browser frame. A seeded shuffle varies order on each repeat.
Setup, a changing-payload probe, and calibration warmup precede the timed batch. Each batch caps
at 50 million calls. Fast cases can reach the cap before the target duration. The harness checks exact
sink counts before and after draining deferred notifications, then validates the final payload.
The sink retains a counter and the last payload. Terminal and DevTools rendering, disk and network
I/O, and async transport flushes are outside this benchmark.
`;

function markdown(report: BenchmarkReport, rawFilename: string): string {
    const { host, settings } = report;
    const names = new Set(Object.keys(report.packages));
    for (const { runtime, samples } of report.runs) {
        assert.deepEqual(
            new Set(samples.map(({ name }) => name)),
            names,
            `${runtime} logger lineup`,
        );
    }
    const versions = report.runs.map(({ runtime, version }) =>
        runtime === 'chrome' ? version : `${runtimeNames[runtime]} ${version}`,
    );
    return [
        '# Logger benchmark results',
        '',
        'This benchmark compares zlog with other loggers that support Node.js and browsers.',
        'It measures filtered calls, console handoff, and JSON serialization using in-memory sinks.',
        '',
        '## Benchmark environment',
        '',
        `- Measured ${report.measured_at}.`,
        `- ${host.cpu} with ${host.logical_cores} logical cores, running ${host.platform} ` +
            `${host.os_release} on ${host.architecture}.`,
        `- Runtimes used were ${versions.join(', ')}.`,
        `- ${settings.rounds} samples per case with shuffle seed ${settings.seed}, ` +
            `a ${settings.warmup_ms} ms warmup, and a ${settings.sample_ms} ms timing target.`,
        '',
        'Package versions',
        '',
        ...Object.entries(report.packages).map(
            ([name, version]) => `- \`${name}\` ${version}`,
        ),
        '',
        '## Reproduce',
        '',
        '```sh',
        'bun install --frozen-lockfile --ignore-scripts',
        'bun run benchmark',
        '```',
        '',
        'Use `--node PATH` and `--chrome PATH` to select binaries, `--runtime node|bun|chrome` to',
        'run a single target, and `--output FILE_STEM` to save a separate report.',
        '',
        `[Raw samples and settings](${encodeURIComponent(rawFilename)})`,
        '',
        '## Results',
        '',
        'Cells show median duration in **ns per call**.',
        'Rows are sorted by the unrounded Node.js median, or by the first runtime shown when',
        'Node.js is absent. A dash indicates a missing measurement.',
        '',
        ...scenarios.flatMap((scenario) => resultsTable(report, scenario)),
        methodology,
    ].join('\n');
}

export async function writeReport(
    report: BenchmarkReport,
    output: string,
): Promise<void> {
    await Promise.all([
        Bun.write(`${output}.md`, markdown(report, `${basename(output)}.json`)),
        Bun.write(`${output}.json`, `${JSON.stringify(report, null, 2)}\n`),
    ]);
}
