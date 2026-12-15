import { basename, join } from 'node:path';

import type { RuntimeRun } from './report.ts';
import {
    type Case,
    type Sample,
    schedule,
    type Settings,
} from './workloads.ts';

const caseTimeoutMs = 30_000;
const chromeTimeoutMs = 240_000;

export async function buildRunner(
    root: string,
    work: string,
    target: 'node' | 'browser',
): Promise<string> {
    const entry = target === 'node' ? 'runtime-worker' : 'browser-runner';
    const filename = `${entry}.mjs`;
    const result = await Bun.build({
        entrypoints: [join(root, 'benchmark', `${entry}.ts`)],
        outdir: work,
        naming: filename,
        target,
        format: 'esm',
        packages: target === 'node' ? 'external' : 'bundle',
        plugins: [
            {
                name: 'use-built-zlog',
                setup(builder) {
                    builder.onResolve(
                        { filter: /^\.\.\/src\/(index|fancy|json)\.ts$/ },
                        ({ path }) => ({
                            path: join(
                                root,
                                'dist',
                                `${basename(path, '.ts')}.js`,
                            ),
                            external: target === 'node',
                        }),
                    );
                },
            },
        ],
    });
    if (!result.success || result.outputs.length !== 1) {
        throw new Error(`Could not build ${entry}`);
    }
    return join(work, filename);
}

const environment: Record<string, string | undefined> = {
    ...process.env,
    NODE_ENV: 'production',
    CI: 'false',
    NO_COLOR: '1',
    TERM: 'dumb',
    TZ: 'UTC',
    DEBUG: '',
};
delete environment['FORCE_COLOR'];
delete environment['NODE_TEST_CONTEXT'];
delete environment['NODE_OPTIONS'];
delete environment['BUN_OPTIONS'];
delete environment['DEBUG_COLORS'];
delete environment['DEBUG_HIDE_DATE'];

async function capture(command: string[]): Promise<string> {
    const child = Bun.spawn(command, {
        stdout: 'pipe',
        stderr: 'pipe',
        env: environment,
    });
    let timedOut = false;
    const timer = setTimeout(() => {
        timedOut = true;
        child.kill();
    }, caseTimeoutMs);
    try {
        const [code, stdout, stderr] = await Promise.all([
            child.exited,
            new Response(child.stdout).text(),
            new Response(child.stderr).text(),
        ]);
        if (timedOut || code !== 0 || stderr.trim()) {
            const reason = timedOut ? 'timed out' : `exited with ${code}`;
            throw new Error(`${command[0]} ${reason}: ${stderr.trim()}`);
        }
        return stdout.trim();
    } finally {
        clearTimeout(timer);
    }
}

export async function runRuntime(
    runtime: 'node' | 'bun',
    binary: string,
    runner: string,
    settings: Settings,
): Promise<RuntimeRun> {
    const { version, cases } = JSON.parse(
        await capture([binary, runner, '--list']),
    ) as {
        version: string;
        cases: Case[];
    };
    if (runtime === 'node' && !(Number(version.split('.')[0]) >= 22)) {
        throw new Error(`Node 22 or newer is required, found ${version}`);
    }
    console.log(`Measuring ${cases.length} cases on ${runtime} ${version}`);
    const samples: Sample[] = [];
    for (const job of schedule(cases, settings)) {
        const sample = await capture([
            binary,
            runner,
            JSON.stringify({ job, settings }),
        ]);
        samples.push(JSON.parse(sample) as Sample);
    }
    return { runtime, version, samples };
}

type BrowserReply = { samples: Sample[] } | { error: string };

function serveBrowser(
    runner: string,
    settings: Settings,
    submit: (reply: BrowserReply) => void,
) {
    return Bun.serve({
        hostname: '127.0.0.1',
        port: 0,
        async fetch(request) {
            const { pathname } = new URL(request.url);
            switch (pathname) {
                case '/':
                    return new Response(
                        '<!doctype html><title>zlog benchmark</title><body>' +
                            '<script type="module" src="/runner.mjs"></script>',
                        {
                            headers: {
                                'Content-Type': 'text/html; charset=utf-8',
                            },
                        },
                    );
                case '/runner.mjs':
                    return new Response(Bun.file(runner), {
                        headers: { 'Content-Type': 'text/javascript' },
                    });
                case '/settings':
                    return Response.json(settings);
                case '/result':
                    if (request.method === 'POST') {
                        submit((await request.json()) as BrowserReply);
                        return new Response(null, { status: 204 });
                    }
            }
            return new Response(null, { status: 404 });
        },
    });
}

export async function runChrome(
    binary: string,
    runner: string,
    work: string,
    settings: Settings,
): Promise<RuntimeRun> {
    const version = await capture([binary, '--version']);
    console.log(`Measuring browser cases on ${version}`);
    let submit!: (reply: BrowserReply) => void;
    const result = new Promise<BrowserReply>((resolve) => {
        submit = resolve;
    });
    const server = serveBrowser(runner, settings, submit);
    try {
        const child = Bun.spawn(
            [
                binary,
                '--headless',
                '--no-first-run',
                '--no-default-browser-check',
                '--disable-background-networking',
                '--disable-background-timer-throttling',
                '--disable-renderer-backgrounding',
                `--user-data-dir=${join(work, 'chrome-profile')}`,
                server.url.href,
            ],
            { stdout: 'ignore', stderr: 'pipe', env: environment },
        );
        const stderr = new Response(child.stderr).text();
        const timer = setTimeout(
            () => submit({ error: 'Chromium benchmark timed out' }),
            chromeTimeoutMs,
        );
        try {
            const reply = await Promise.race([
                result,
                child.exited.then(async (code) => ({
                    error: `Chrome exited with ${code}: ${await stderr}`,
                })),
            ]);
            if ('error' in reply) {
                throw new Error(reply.error);
            }
            return { runtime: 'chrome', version, samples: reply.samples };
        } finally {
            clearTimeout(timer);
            if (child.exitCode === null) {
                child.kill();
            }
            await child.exited;
        }
    } finally {
        await server.stop(true);
    }
}
