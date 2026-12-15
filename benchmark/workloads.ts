export const scenarios = ['filtered', 'console', 'structured'] as const;
export type Scenario = (typeof scenarios)[number];
export type Consumer = (value: unknown) => void;

export interface Candidate {
    name: string;
    scenarios: readonly Scenario[];
    build(scenario: Scenario, consume: Consumer): (iteration: number) => void;
}

export interface Case {
    name: string;
    scenario: Scenario;
}

export interface Job extends Case {
    round: number;
}

// Settings and sample field names are part of the raw benchmark report format.
export interface Settings {
    rounds: number;
    warmup_ms: number;
    sample_ms: number;
    seed: number;
}

export interface Sample extends Job {
    calls: number;
    elapsed_ms: number;
    delivered: number;
    warmup_calls: number;
    warmup_ms: number;
}

export function listCases(candidates: readonly Candidate[]): Case[] {
    return candidates.flatMap(({ name, scenarios }) =>
        scenarios.map((scenario) => ({ name, scenario })),
    );
}

export function schedule(cases: readonly Case[], settings: Settings): Job[] {
    let state = settings.seed;
    const jobs: Job[] = [];
    for (let round = 0; round < settings.rounds; round++) {
        const order = [...cases];
        for (let index = order.length - 1; index > 0; index--) {
            state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
            const other = state % (index + 1);
            [order[index], order[other]] = [order[other]!, order[index]!];
        }
        jobs.push(...order.map((entry) => ({ ...entry, round })));
    }
    return jobs;
}

export async function measure(
    candidates: readonly Candidate[],
    job: Job,
    settings: Settings,
    settle: () => Promise<void>,
): Promise<Sample> {
    const candidate = candidates.find(({ name }) => name === job.name);
    if (!candidate?.scenarios.includes(job.scenario)) {
        throw new Error(
            `Unknown benchmark case: ${job.name} / ${job.scenario}`,
        );
    }

    let delivered = 0;
    let lastPayload: unknown;
    const invoke = candidate.build(job.scenario, (payload) => {
        delivered++;
        lastPayload = payload;
    });
    const enabled = job.scenario !== 'filtered';
    const probe = 9_173_179;
    invoke(probe);
    verifyDelivery(job, delivered, enabled ? 1 : 0);
    if (enabled) {
        verifyPayload(job, lastPayload, probe);
    }

    // Warm the same call site, then drain deferred notifications outside the timer.
    const batchCalls = 4_096;
    const maxCalls = 50_000_000;
    let warmupCalls = 0;
    let warmupMs: number;
    const startWarmup = performance.now();
    do {
        invokeBatch(invoke, batchCalls);
        warmupCalls += batchCalls;
        warmupMs = performance.now() - startWarmup;
    } while (warmupMs < settings.warmup_ms && warmupCalls < maxCalls);
    await settle();
    verifyDelivery(job, delivered, enabled ? warmupCalls + 1 : 0);

    const estimate = Math.round((warmupCalls / warmupMs) * settings.sample_ms);
    const calls = Math.max(batchCalls, Math.min(maxCalls, estimate));
    delivered = 0;
    const start = performance.now();
    invokeBatch(invoke, calls);
    const elapsedMs = performance.now() - start;
    verifyDelivery(job, delivered, enabled ? calls : 0);
    await settle();
    verifyDelivery(job, delivered, enabled ? calls : 0);
    if (enabled) {
        verifyPayload(job, lastPayload, calls - 1);
    }
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
        throw new Error(
            `Invalid clock interval: ${job.name} / ${job.scenario}`,
        );
    }
    return {
        ...job,
        calls,
        elapsed_ms: elapsedMs,
        delivered,
        warmup_calls: warmupCalls,
        warmup_ms: warmupMs,
    };
}

function invokeBatch(invoke: (iteration: number) => void, calls: number): void {
    for (let iteration = 0; iteration < calls; iteration++) {
        invoke(iteration);
    }
}

function verifyDelivery(job: Job, delivered: number, expected: number): void {
    if (delivered !== expected) {
        throw new Error(
            `${job.name} / ${job.scenario} delivered ${delivered}, expected ${expected}`,
        );
    }
}

function verifyPayload(job: Job, payload: unknown, iteration: number): void {
    let record = payload;
    if (job.scenario === 'structured') {
        if (typeof payload !== 'string') {
            throw new Error(`${job.name} must write a complete JSON string`);
        }
        record = JSON.parse(payload);
    }
    const text = JSON.stringify(record);
    const expected =
        job.scenario === 'structured'
            ? [`"iteration":${iteration}`, '"service":"api"', 'event']
            : ['event', String(iteration)];
    if (!text || !expected.every((part) => text.includes(part))) {
        throw new Error(
            `${job.name} / ${job.scenario} lost event ${iteration}`,
        );
    }
}
