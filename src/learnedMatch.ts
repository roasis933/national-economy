import type { Game } from 'boardgame.io';
import { INVALID_MOVE } from 'boardgame.io/core';
import { NationalEconomy } from './game';
import { learnedFrame } from './learnedObservation';
import { decide, loadNet, samplerRng, type Net } from './learnedPolicy';
import { fetchLearnedSpec, LEARNED_MODEL, LEARNED_MODEL_SHA256 } from './learnedModel';
import { LEARNED_SEARCH_REVISION } from './learnedSearchProtocol';
import type { GameState } from './types';

type MatchRecord = NonNullable<GameState['learnedMatch']>;
export type LearnedSelection = MatchRecord['selection'];
export { LEARNED_MODEL, LEARNED_MODEL_SHA256 } from './learnedModel';
const REPLAY_KEY = 'ne-learned-replay-';
const LATEST_REPLAY_KEY = REPLAY_KEY + 'latest';

let policyRequest: Promise<Net> | undefined;

export function loadLearnedPolicy(): Promise<Net> {
    policyRequest ??= fetchLearnedSpec().then(loadNet)
        .catch(error => {
            policyRequest = undefined;
            throw error;
        });
    return policyRequest;
}

export function chooseLearnedMove(net: Net, G: GameState, actor: string, currentPlayer: string,
    frame = learnedFrame(G, Number(actor), currentPlayer)) {
    const record = G.learnedMatch;
    if (!record) throw new Error('学習AIの対戦記録がありません');
    const { x, a, candidates } = frame;
    if (net.inputSize !== x.length) throw new Error('学習AIの入力サイズが一致しません');
    const rng = record.selection === 'sample' ? samplerRng(record.seed, record.actions.length) : null;
    const [moveName, arg] = candidates[decide(net, x, a, rng).index].move;
    return { moveName, args: arg === undefined ? [] : [arg] };
}

export function createLearnedGame(seed: number, selection: LearnedSelection, searchSeed?: number): Game<GameState> {
    const moves = Object.fromEntries(Object.entries(NationalEconomy.moves!)
        .filter(([name]) => !name.startsWith('debug_'))
        .map(([name, move]) => [name, ((context, ...args) => {
            const { G, ctx, playerID } = context;
            const round = G.round;
            const player = playerID ?? ctx.currentPlayer;
            const result = move(context, ...args);
            if (result !== INVALID_MOVE) {
                G.learnedMatch!.actions.push({ round, player, move: name, args });
            }
            return result;
        }) satisfies NonNullable<Game<GameState>['moves']>[string]]));

    return {
        ...NationalEconomy,
        setup(api) {
            const G = NationalEconomy.setup!(api, { version: 'glory', dealSeed: seed });
            G.learnedMatch = { seed, selection, searchSeed, actions: [] };
            return G;
        },
        moves,
    };
}

export function learnedReplayJSON(record: MatchRecord, finalScores?: GameState['finalScores']): string {
    return JSON.stringify({
        format: 'national-economy-web.learned-replay.v1',
        version: 'glory', ruleset: 'r2', observationVersion: 3,
        rulesFixes: ['modernism-construction-payment'],
        policy: LEARNED_MODEL, policySha256: LEARNED_MODEL_SHA256,
        humanSeat: 0, cpuSeats: [1, 2, 3],
        ...record,
        ...(record.searchSeed === undefined ? {} : { searchRevision: LEARNED_SEARCH_REVISION }),
        finalScores: finalScores?.map(({ playerIndex, score }) => ({ playerIndex, score })),
    }, null, 2);
}

export function saveLearnedReplay(record: MatchRecord, finalScores: GameState['finalScores']) {
    try {
        const key = REPLAY_KEY + record.seed;
        localStorage.setItem(key, learnedReplayJSON(record, finalScores));
        localStorage.setItem(LATEST_REPLAY_KEY, key);
    } catch {
        // A full or disabled localStorage does not stop the game or the in-game download.
    }
}

export function latestLearnedReplay(): string | null {
    try {
        const key = localStorage.getItem(LATEST_REPLAY_KEY);
        return key ? localStorage.getItem(key) : null;
    } catch {
        return null;
    }
}

export function downloadLearnedReplay(json: string) {
    const { seed } = JSON.parse(json);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `glory-r2-${seed}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
