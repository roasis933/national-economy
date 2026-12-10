import { fetchLearnedSpec } from './learnedModel';
import { loadNet } from './learnedSearchEngine.mjs';
import type { LearnedSearchRequest, LearnedSearchResponse } from './learnedSearchProtocol';
import { runLearnedSearch } from './runLearnedSearch';

let model: Promise<unknown> | undefined;

self.addEventListener('message', async ({ data }: MessageEvent<LearnedSearchRequest>) => {
    const position = data.position;
    let response: LearnedSearchResponse;
    try {
        model ??= fetchLearnedSpec().then(loadNet);
        const result = runLearnedSearch(data, await model);
        response = result ? { position, index: result.index } : { position, error: 'mismatch' };
    } catch {
        model = undefined;
        response = { position, error: 'failed' };
    }
    self.postMessage(response);
});
