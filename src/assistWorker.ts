// 上達モードの調べ物を裏で回す Worker。いま見ている局面を最優先にし、合間に過去の局面を埋める
import { fetchLearnedSpec } from './learnedModel';
import { loadNet, type Net } from './learnedPolicy';
import { AssistJob, createAssistJob, type AssistRequest } from './assistAnalysis';

export type AssistWorkerMessage =
    | { type: 'analyze'; request: AssistRequest; focus: boolean }
    /** あなたが選んだ手（先読みの対象外なら足す）。これを受け取って調べ終えた局面は消してよい */
    | { type: 'chosen'; position: number; index: number }
    | { type: 'reset' };

export type AssistWorkerReply =
    | { type: 'result'; result: import('./assistAnalysis').AssistResult; done: boolean }
    | { type: 'error'; position: number; error: 'mismatch' | 'failed' };

let net: Promise<Net> | undefined;
const jobs = new Map<number, AssistJob>();
let focus = -1;
let cache: Parameters<typeof createAssistJob>[2];
let running = false;
let generation = 0;
/** 選んだ手を受け取った局面 */
const chosen = new Set<number>();

const post = (reply: AssistWorkerReply) => self.postMessage(reply);

function nextJob(): AssistJob | undefined {
    const current = jobs.get(focus);
    if (current && !current.done) return current;
    // 過去の局面は古い順に埋める
    return [...jobs.values()].filter(job => !job.done).sort((a, b) => a.position - b.position)[0];
}

async function pump() {
    if (running) return;
    running = true;
    const gen = generation;
    try {
        let job: AssistJob | undefined;
        let lastPost = 0;
        while (gen === generation && (job = nextJob())) {
            job.step();
            const done = job.done;
            const now = Date.now();
            // 途中経過は 0.4 秒おき（最初の1世界はすぐ）に返す
            if (done || now - lastPost > 400 || job.result().worlds === 1) {
                lastPost = now;
                post({ type: 'result', result: job.result(), done });
            }
            if (done && job.position !== focus && chosen.has(job.position)) jobs.delete(job.position);
            // メッセージ（あなたが手を打った等）を受け取れるよう、毎回いったん手放す
            await new Promise(resolve => setTimeout(resolve, 0));
        }
    } finally {
        running = false;
    }
}

self.addEventListener('message', async ({ data }: MessageEvent<AssistWorkerMessage>) => {
    if (data.type === 'reset') {
        generation++;
        jobs.clear();
        chosen.clear();
        cache = undefined;
        focus = -1;
        return;
    }
    if (data.type === 'chosen') {
        const job = jobs.get(data.position);
        if (job) {
            job.include(data.index);
            chosen.add(data.position);
            void pump();
        }
        return;
    }
    const { request } = data;
    try {
        net ??= fetchLearnedSpec().then(loadNet);
        const policyNet = await net;
        if (data.focus) focus = request.position;
        for (const [position, old] of jobs) if (old.done && position !== focus && chosen.has(position)) jobs.delete(position);
        if (jobs.has(request.position)) { void pump(); return; }
        const { match, job } = createAssistJob(request, policyNet, cache);
        if (!cache || request.position >= cache.position) cache = { match, position: request.position, seed: request.seed };
        if (!job) { post({ type: 'error', position: request.position, error: 'mismatch' }); return; }
        jobs.set(request.position, job);
        post({ type: 'result', result: job.result(), done: job.done });
        void pump();
    } catch {
        net = undefined;
        post({ type: 'error', position: request.position, error: 'failed' });
    }
});
