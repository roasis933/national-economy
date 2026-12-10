import type { LearnedSearchRequest, LearnedSearchResponse } from './learnedSearchProtocol';

const SEARCH_TIMEOUT_MS = 12_000;

export function createLearnedSearchClient() {
    let worker: Worker | undefined;
    return {
        decide(request: LearnedSearchRequest, signal: AbortSignal): Promise<number | undefined> {
            if (signal.aborted) return Promise.resolve(undefined);
            return new Promise(resolve => {
                try {
                    worker ??= new Worker(new URL('./learnedSearchWorker.ts', import.meta.url), { type: 'module' });
                } catch {
                    resolve(undefined);
                    return;
                }
                const active = worker;
                const finish = (index?: number, reset = false) => {
                    clearTimeout(timeout);
                    signal.removeEventListener('abort', stop);
                    active.removeEventListener('message', receive);
                    active.removeEventListener('error', stop);
                    active.removeEventListener('messageerror', stop);
                    if (reset) {
                        active.terminate();
                        if (worker === active) worker = undefined;
                    }
                    resolve(index);
                };
                const stop = () => finish(undefined, true);
                const receive = ({ data }: MessageEvent<LearnedSearchResponse>) => {
                    if (data.position !== request.position) return;
                    finish('index' in data && Number.isInteger(data.index) ? data.index : undefined);
                };
                const timeout = setTimeout(stop, SEARCH_TIMEOUT_MS);
                signal.addEventListener('abort', stop, { once: true });
                active.addEventListener('message', receive);
                active.addEventListener('error', stop);
                active.addEventListener('messageerror', stop);
                try {
                    active.postMessage(request);
                } catch {
                    stop();
                }
            });
        },
        dispose() {
            worker?.terminate();
            worker = undefined;
        },
    };
}
