import { setImmediate } from 'node:timers/promises';

import { runtimeCandidates } from './runtime.ts';
import { type Job, listCases, measure, type Settings } from './workloads.ts';

const candidates = runtimeCandidates;
const input = process.argv[2];

if (input === '--list') {
    process.stdout.write(
        JSON.stringify({
            version: process.versions.bun
                ? `${process.versions.bun} (${Bun.revision.slice(0, 9)})`
                : process.versions.node,
            cases: listCases(candidates),
        }),
    );
} else {
    if (!input) {
        throw new Error('Expected a benchmark job');
    }
    const { job, settings } = JSON.parse(input) as {
        job: Job;
        settings: Settings;
    };
    const sample = await measure(candidates, job, settings, async () => {
        await setImmediate();
    });
    process.stdout.write(JSON.stringify(sample));
}
