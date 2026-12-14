/// <reference lib="webworker" />
// 先読み探索ゼロの学習済みポリシー直接推論 Worker（Glory: Garnet / Mecenat: Bronze）
// モンテカルロ探索・ロールアウト・ゲームツリー探索は一切行わない。
import { fetchLearnedSpec } from './learnedModel';
import { decide, forward, loadNet, type Net } from './learnedPolicy';
import { checkMecenatSpec, MECENAT_MODELS } from './mecenatModel';

export type DirectAdviceGame = 'glory' | 'mecenat';

export type DirectAdviceWorkerRequest =
    | { type: 'preload'; id: number; game: DirectAdviceGame }
    | {
        type: 'infer';
        requestId: number;
        stateKey: string;
        game: DirectAdviceGame;
        x: number[];
        a: number[][];
    };

export type DirectAdviceWorkerResponse =
    | { type: 'preloaded'; id: number; game: DirectAdviceGame; modelInitMs: number; wasCold: boolean }
    | { type: 'preload_error'; id: number; game: DirectAdviceGame; message: string }
    | {
        type: 'result';
        requestId: number;
        stateKey: string;
        bestIndex: number;
        modelInitMs: number;
        inferenceMs: number;
        searchMs: 0;
        wasCold: boolean;
    }
    | { type: 'error'; requestId: number; stateKey: string; message: string };

const netCache = new Map<DirectAdviceGame, Promise<Net>>();
const loadedSet = new Set<DirectAdviceGame>();

async function fetchAndWarmNet(game: DirectAdviceGame): Promise<Net> {
    let net: Net;
    let inputSize: number;
    if (game === 'glory') {
        const spec = await fetchLearnedSpec();
        inputSize = spec.input_size;
        net = loadNet(spec);
    } else {
        const response = await fetch(`${import.meta.env.BASE_URL}${MECENAT_MODELS.bronze.file}`);
        if (!response.ok) throw new Error('AIモデルを読み込めませんでした');
        const rawSpec = await response.json();
        const spec = checkMecenatSpec(rawSpec, 'bronze');
        inputSize = spec.input_size;
        net = loadNet(spec);
    }
    // JIT ウォームアップ＆スクラッチバッファ初期化
    const dummyX = new Array<number>(inputSize).fill(0);
    const dummyA = [[1, 1, 0]];
    forward(net, dummyX, dummyA);
    loadedSet.add(game);
    return net;
}

async function ensureNet(game: DirectAdviceGame): Promise<{ net: Net; modelInitMs: number; wasCold: boolean }> {
    if (loadedSet.has(game)) {
        const cached = netCache.get(game);
        if (cached) {
            return { net: await cached, modelInitMs: 0, wasCold: false };
        }
    }
    const t0 = performance.now();
    let promise = netCache.get(game);
    if (!promise) {
        promise = fetchAndWarmNet(game).catch((err) => {
            netCache.delete(game);
            loadedSet.delete(game);
            throw err;
        });
        netCache.set(game, promise);
    }
    const net = await promise;
    const modelInitMs = performance.now() - t0;
    return { net, modelInitMs, wasCold: true };
}

self.addEventListener('message', async ({ data }: MessageEvent<DirectAdviceWorkerRequest>) => {
    if (data.type === 'preload') {
        try {
            const { modelInitMs, wasCold } = await ensureNet(data.game);
            const reply: DirectAdviceWorkerResponse = {
                type: 'preloaded',
                id: data.id,
                game: data.game,
                modelInitMs,
                wasCold,
            };
            self.postMessage(reply);
        } catch (err) {
            const reply: DirectAdviceWorkerResponse = {
                type: 'preload_error',
                id: data.id,
                game: data.game,
                message: err instanceof Error ? err.message : String(err),
            };
            self.postMessage(reply);
        }
        return;
    }

    if (data.type === 'infer') {
        try {
            const { net, modelInitMs, wasCold } = await ensureNet(data.game);
            const t0 = performance.now();
            const out = decide(net, data.x, data.a, null);
            const inferenceMs = performance.now() - t0;
            const reply: DirectAdviceWorkerResponse = {
                type: 'result',
                requestId: data.requestId,
                stateKey: data.stateKey,
                bestIndex: out.index,
                modelInitMs,
                inferenceMs,
                searchMs: 0,
                wasCold,
            };
            self.postMessage(reply);
        } catch (err) {
            const reply: DirectAdviceWorkerResponse = {
                type: 'error',
                requestId: data.requestId,
                stateKey: data.stateKey,
                message: err instanceof Error ? err.message : String(err),
            };
            self.postMessage(reply);
        }
    }
});
