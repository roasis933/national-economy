import type { Move } from './learnedObservation';
import type { GameState } from './types';

export const LEARNED_SEARCH_REVISION = '083665e';
export const LEARNED_MATCH_RULESET = 'r3';

type ReplayAction = NonNullable<GameState['learnedMatch']>['actions'][number];

export interface LearnedSearchRequest {
    position: number;
    seed: number;
    searchSeed: number;
    actions: ReplayAction[];
    expected: {
        round: number;
        actor: number;
        dealRuntime: NonNullable<GameState['dealRuntime']>;
        x: number[];
        a: number[][];
        moves: Move[];
    };
}

export type LearnedSearchResponse = { position: number; index: number } | { position: number; error: 'mismatch' | 'failed' };
