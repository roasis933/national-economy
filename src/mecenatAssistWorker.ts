// メセナの上達モードの調べ物を裏で回す Worker。いま見ている局面を最優先にし、合間に過去の局面（判定のための追加）を埋める。
// 先読みに使うのは、研究で採用した Bronze（相手に選んだモデルとは別）。
import { checkMecenatSpec, MECENAT_MODELS } from './mecenatModel';
import { loadNet, type EngineNet } from './mecenatSearchEngine.mjs';
import { createMecenatAssistJob, MecenatAssistJob, type MecenatAssistRequest, type MecenatAssistResult } from './mecenatAssistAnalysis';

export type MecenatAssistWorkerMessage =
    | { type: 'analyze'; request: MecenatAssistRequest }
    /** あなたが選んだ手（判定のために同じ世界で調べる） */
    | { type: 'chosen'; position: number; index: number }
    | { type: 'reset' };

export type MecenatAssistWorkerReply =
    | { type: 'result'; result: MecenatAssistResult; done: boolean }
    | { type: 'error'; position: number; error: 'mismatch' | 'failed' };

let net: Promise<EngineNet> | undefined;
const jobs = new Map<number, MecenatAssistJob>();
let focus = -1;
let running = false;
let generation = 0;
/** 選んだ手を受け取った局面（判定のための追加を終えたら、世界を手放してよい） */
const chosen = new Set<number>();
/** ジョブができる前（モデルの読み込み中など）に届いた、選んだ手 */
const early = new Map<number, number>();

const post = (reply: MecenatAssistWorkerReply) => self.postMessage(reply);

function loadSearchNet(): Promise<EngineNet> {
    const info = MECENAT_MODELS.bronze;
    return fetch(`${import.meta.env.BASE_URL}${info.file}`)
        .then(response => {
            if (!response.ok) throw new Error('model');
            return response.json();
        })
        .then(spec => {
            checkMecenatSpec(spec, 'bronze');
            return loadNet(spec);
        });
}

function nextJob(): MecenatAssistJob | undefined {
    const current = jobs.get(focus);
    if (current && !current.done) return current;
    return [...jobs.values()].filter(job => !job.done).sort((a, b) => a.position - b.position)[0];
}

async function pump() {
    if (running) return;
    running = true;
    const gen = generation;
    try {
        let job: MecenatAssistJob | undefined;
        let lastPost = 0;
        while (gen === generation && (job = nextJob())) {
            job.step();
            const done = job.done;
            const now = Date.now();
            // 途中経過は 0.4 秒おきに返す
            if (done || now - lastPost > 400) {
                lastPost = now;
                post({ type: 'result', result: job.result(), done });
            }
            if (done && chosen.has(job.position)) job.release();
            // メッセージ（あなたが手を打った等）を受け取れるよう、毎回いったん手放す
            await new Promise(resolve => setTimeout(resolve, 0));
        }
    } finally {
        running = false;
    }
}

self.addEventListener('message', async ({ data }: MessageEvent<MecenatAssistWorkerMessage>) => {
    if (data.type === 'reset') {
        generation++;
        jobs.clear();
        chosen.clear();
        early.clear();
        focus = -1;
        return;
    }
    if (data.type === 'chosen') {
        const job = jobs.get(data.position);
        if (job) {
            job.include(data.index);
            chosen.add(data.position);
            if (job.done) job.release();
            void pump();
        } else {
            early.set(data.position, data.index);
        }
        return;
    }
    const { request } = data;
    try {
        net ??= loadSearchNet();
        const searchNet = await net;
        focus = request.position;
        if (jobs.has(request.position)) { void pump(); return; }
        const job = createMecenatAssistJob(request, searchNet);
        if (!job) { post({ type: 'error', position: request.position, error: 'mismatch' }); return; }
        jobs.set(request.position, job);
        if (early.has(request.position)) {
            job.include(early.get(request.position)!);
            chosen.add(request.position);
            early.delete(request.position);
        }
        post({ type: 'result', result: job.result(), done: job.done });
        void pump();
    } catch {
        net = undefined;
        post({ type: 'error', position: request.position, error: 'failed' });
    }
});
