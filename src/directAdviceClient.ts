// シングルトン Worker 管理・事前ロード・LRU キャッシュ・重複推論抑制・古い結果破棄・安全フォールバック
import { loadLearnedPolicy } from './learnedMatch';
import type { Move } from './learnedObservation';
import { decide, forward, type Net } from './learnedPolicy';
import { loadMecenatPolicy } from './mecenatModel';
import type {
    DirectAdviceGame,
    DirectAdviceWorkerRequest,
    DirectAdviceWorkerResponse,
} from './directAdviceWorker';

export type { DirectAdviceGame };

export interface DirectAdviceTiming {
    modelInitMs: number;
    observationMs: number;
    inferenceMs: number;
    searchMs: 0;
    wasCold: boolean;
}

export interface DirectAdviceResult {
    stateKey: string;
    bestIndex: number;
    move: Move;
    timing: DirectAdviceTiming;
}

interface RawInferenceOutput {
    bestIndex: number;
    modelInitMs: number;
    inferenceMs: number;
    searchMs: 0;
    wasCold: boolean;
}

const CACHE_MAX = 64;

let sharedWorker: Worker | null = null;
let workerUnavailable = false;
let nextRequestId = 1;
let latestSeq = 0;

const resultCache = new Map<string, { bestIndex: number; move: Move }>();
const inflightByStateKey = new Map<string, Promise<RawInferenceOutput | null>>();
const pendingInfer = new Map<number, {
    resolve: (out: RawInferenceOutput) => void;
    reject: (err: Error) => void;
}>();
const pendingPreload = new Map<number, {
    resolve: () => void;
    reject: (err: Error) => void;
}>();
const preloadPromises = new Map<DirectAdviceGame, Promise<void>>();

// Worker 非対応/失敗時のフォールバック用ウォーム状態
const fallbackWarmed = new Set<DirectAdviceGame>();
const fallbackNetPromises = new Map<DirectAdviceGame, Promise<Net>>();

function setCachedResult(stateKey: string, entry: { bestIndex: number; move: Move }): void {
    if (resultCache.has(stateKey)) {
        resultCache.delete(stateKey);
    } else if (resultCache.size >= CACHE_MAX) {
        const oldestKey = resultCache.keys().next().value;
        if (oldestKey !== undefined) resultCache.delete(oldestKey);
    }
    resultCache.set(stateKey, entry);
}

function getCachedResult(stateKey: string): { bestIndex: number; move: Move } | undefined {
    const hit = resultCache.get(stateKey);
    if (!hit) return undefined;
    // LRU 更新
    resultCache.delete(stateKey);
    resultCache.set(stateKey, hit);
    return hit;
}

function failAllPendingWorkerRequests(reason: string): void {
    const err = new Error(reason);
    for (const entry of pendingInfer.values()) entry.reject(err);
    pendingInfer.clear();
    for (const entry of pendingPreload.values()) entry.reject(err);
    pendingPreload.clear();
}

function getWorker(): Worker | null {
    if (workerUnavailable || typeof Worker === 'undefined') return null;
    if (sharedWorker) return sharedWorker;
    try {
        const w = new Worker(new URL('./directAdviceWorker.ts', import.meta.url), { type: 'module' });
        w.addEventListener('message', ({ data }: MessageEvent<DirectAdviceWorkerResponse>) => {
            if (data.type === 'preloaded') {
                const pending = pendingPreload.get(data.id);
                if (pending) {
                    pendingPreload.delete(data.id);
                    pending.resolve();
                }
                return;
            }
            if (data.type === 'preload_error') {
                const pending = pendingPreload.get(data.id);
                if (pending) {
                    pendingPreload.delete(data.id);
                    pending.reject(new Error(data.message));
                }
                return;
            }
            if (data.type === 'result') {
                const pending = pendingInfer.get(data.requestId);
                if (pending) {
                    pendingInfer.delete(data.requestId);
                    pending.resolve({
                        bestIndex: data.bestIndex,
                        modelInitMs: data.modelInitMs,
                        inferenceMs: data.inferenceMs,
                        searchMs: 0,
                        wasCold: data.wasCold,
                    });
                }
                return;
            }
            if (data.type === 'error') {
                const pending = pendingInfer.get(data.requestId);
                if (pending) {
                    pendingInfer.delete(data.requestId);
                    pending.reject(new Error(data.message));
                }
            }
        });
        w.addEventListener('error', () => {
            workerUnavailable = true;
            if (sharedWorker === w) {
                sharedWorker = null;
            }
            try { w.terminate(); } catch { /* noop */ }
            failAllPendingWorkerRequests('Direct advice worker error');
        });
        sharedWorker = w;
        return w;
    } catch {
        workerUnavailable = true;
        return null;
    }
}

async function ensureFallbackNet(game: DirectAdviceGame): Promise<{ net: Net; modelInitMs: number; wasCold: boolean }> {
    if (fallbackWarmed.has(game)) {
        const cached = fallbackNetPromises.get(game);
        if (cached) {
            return { net: await cached, modelInitMs: 0, wasCold: false };
        }
    }
    const t0 = performance.now();
    let p = fallbackNetPromises.get(game);
    if (!p) {
        p = (game === 'glory' ? loadLearnedPolicy() : loadMecenatPolicy('bronze'))
            .then((net) => {
                const dummyX = new Array<number>(net.inputSize).fill(0);
                forward(net, dummyX, [[1, 1, 0]]);
                fallbackWarmed.add(game);
                return net;
            })
            .catch((err) => {
                fallbackNetPromises.delete(game);
                fallbackWarmed.delete(game);
                throw err;
            });
        fallbackNetPromises.set(game, p);
    }
    const net = await p;
    return { net, modelInitMs: performance.now() - t0, wasCold: true };
}

async function runFallbackInfer(
    game: DirectAdviceGame,
    x: number[],
    a: number[][],
): Promise<RawInferenceOutput> {
    // 非同期マイクロタスクで UI ブロックを最小化
    await Promise.resolve();
    const { net, modelInitMs, wasCold } = await ensureFallbackNet(game);
    const t0 = performance.now();
    const out = decide(net, x, a, null);
    const inferenceMs = performance.now() - t0;
    return {
        bestIndex: out.index,
        modelInitMs,
        inferenceMs,
        searchMs: 0,
        wasCold,
    };
}

function runWorkerPreload(w: Worker, game: DirectAdviceGame): Promise<void> {
    const id = nextRequestId++;
    return new Promise<void>((resolve, reject) => {
        pendingPreload.set(id, { resolve, reject });
        const msg: DirectAdviceWorkerRequest = { type: 'preload', id, game };
        try {
            w.postMessage(msg);
        } catch (err) {
            pendingPreload.delete(id);
            reject(err instanceof Error ? err : new Error(String(err)));
        }
    });
}

function runWorkerInfer(
    w: Worker,
    stateKey: string,
    game: DirectAdviceGame,
    x: number[],
    a: number[][],
): Promise<RawInferenceOutput> {
    const requestId = nextRequestId++;
    return new Promise<RawInferenceOutput>((resolve, reject) => {
        pendingInfer.set(requestId, { resolve, reject });
        const msg: DirectAdviceWorkerRequest = {
            type: 'infer',
            requestId,
            stateKey,
            game,
            x,
            a,
        };
        try {
            w.postMessage(msg);
        } catch (err) {
            pendingInfer.delete(requestId);
            reject(err instanceof Error ? err : new Error(String(err)));
        }
    });
}

export function preloadDirectAdvice(game: DirectAdviceGame): Promise<void> {
    const existing = preloadPromises.get(game);
    if (existing) return existing;

    const task = (async () => {
        const w = getWorker();
        if (w) {
            try {
                await runWorkerPreload(w, game);
                return;
            } catch {
                // Worker 失敗時は安全フォールバックへ
            }
        }
        try {
            await ensureFallbackNet(game);
        } catch {
            // 次回の推論時に再試行できるようにクリア
            preloadPromises.delete(game);
        }
    })();

    preloadPromises.set(game, task);
    return task;
}

export async function requestDirectAdvice(params: {
    stateKey: string;
    game: DirectAdviceGame;
    x: number[];
    a: number[][];
    moves: Move[];
    observationMs: number;
}): Promise<DirectAdviceResult | null> {
    const { stateKey, game, x, a, moves, observationMs } = params;
    const seq = ++latestSeq;

    if (moves.length === 0 || a.length === 0) {
        return null;
    }

    const cached = getCachedResult(stateKey);
    if (
        cached &&
        cached.bestIndex >= 0 &&
        cached.bestIndex < moves.length &&
        JSON.stringify(moves[cached.bestIndex]) === JSON.stringify(cached.move)
    ) {
        return {
            stateKey,
            bestIndex: cached.bestIndex,
            move: cached.move,
            timing: {
                modelInitMs: 0,
                observationMs,
                inferenceMs: 0,
                searchMs: 0,
                wasCold: false,
            },
        };
    }

    let inflight = inflightByStateKey.get(stateKey);
    if (!inflight) {
        inflight = (async (): Promise<RawInferenceOutput | null> => {
            const w = getWorker();
            if (w) {
                try {
                    return await runWorkerInfer(w, stateKey, game, x, a);
                } catch {
                    // Worker 失敗時はフォールバックで推論を完遂する
                }
            }
            try {
                return await runFallbackInfer(game, x, a);
            } catch {
                return null;
            }
        })().finally(() => {
            inflightByStateKey.delete(stateKey);
        });
        inflightByStateKey.set(stateKey, inflight);
    }

    const raw = await inflight;
    if (!raw || seq < latestSeq) {
        return null;
    }

    const bestIndex = raw.bestIndex >= 0 && raw.bestIndex < moves.length ? raw.bestIndex : 0;
    const move = moves[bestIndex];
    setCachedResult(stateKey, { bestIndex, move });

    return {
        stateKey,
        bestIndex,
        move,
        timing: {
            modelInitMs: raw.modelInitMs,
            observationMs,
            inferenceMs: raw.inferenceMs,
            searchMs: 0,
            wasCold: raw.wasCold,
        },
    };
}

export function resetDirectAdviceCache(): void {
    resultCache.clear();
    latestSeq += 1;
}
