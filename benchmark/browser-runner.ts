import { browserCandidates } from './browser.ts';
import {
    type Job,
    listCases,
    measure,
    type Sample,
    schedule,
    type Settings,
} from './workloads.ts';

const candidates = browserCandidates;

type Invocation = { job: Job; settings: Settings };
type Reply = { sample: Sample } | { error: string };

async function runIsolated(invocation: Invocation): Promise<void> {
    let reply: Reply;
    try {
        const { job, settings } = invocation;
        const sample = await measure(
            candidates,
            job,
            settings,
            () => new Promise<void>((done) => window.setTimeout(done, 0)),
        );
        reply = { sample };
    } catch (error) {
        reply = { error: String(error) };
    }
    window.parent.postMessage(reply, window.location.origin);
}

async function runInFrame(invocation: Invocation): Promise<Sample> {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    const url = new URL('/', window.location.href);
    url.searchParams.set('job', JSON.stringify(invocation));
    frame.src = url.href;

    const reply = await new Promise<Reply>((resolve) => {
        const timer = window.setTimeout(() => {
            finish({ error: `Browser case timed out: ${invocation.job.name}` });
        }, 20_000);
        function finish(reply: Reply): void {
            window.clearTimeout(timer);
            window.removeEventListener('message', receive);
            frame.remove();
            resolve(reply);
        }
        function receive(event: MessageEvent<Reply>): void {
            if (
                event.origin === window.location.origin &&
                event.source === frame.contentWindow
            ) {
                finish(event.data);
            }
        }
        window.addEventListener('message', receive);
        document.body.append(frame);
    });
    if ('error' in reply) {
        throw new Error(reply.error);
    }
    return reply.sample;
}

async function runBrowser(): Promise<void> {
    let result: { samples: Sample[] } | { error: string };
    try {
        const settings = (await (await fetch('/settings')).json()) as Settings;
        const samples: Sample[] = [];
        for (const job of schedule(listCases(candidates), settings)) {
            samples.push(await runInFrame({ job, settings }));
        }
        result = { samples };
    } catch (error) {
        result = { error: String(error) };
    }
    await fetch('/result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result),
    });
}

const job = new URL(window.location.href).searchParams.get('job');
if (job) {
    await runIsolated(JSON.parse(job) as Invocation);
} else {
    await runBrowser();
}
