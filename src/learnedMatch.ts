import type { Game } from 'boardgame.io';
import { Client as HeadlessClient } from 'boardgame.io/client';
import { INVALID_MOVE } from 'boardgame.io/core';
import { NationalEconomy } from './game';
import { learnedFrame } from './learnedObservation';
import { decide, loadNet, samplerRng, type Net } from './learnedPolicy';
import { fetchLearnedSpec, LEARNED_MODEL, LEARNED_MODEL_NICKNAME, LEARNED_MODEL_RULESET, LEARNED_MODEL_SHA256 } from './learnedModel';
import { LEARNED_MATCH_RULESET, LEARNED_SEARCH_REVISION } from './learnedSearchProtocol';
import { queueLearnedReplay } from './learnedReplayUpload';
import type { GameState } from './types';

type MatchRecord = NonNullable<GameState['learnedMatch']>;
export type LearnedSelection = MatchRecord['selection'];
export { LEARNED_MODEL, LEARNED_MODEL_NICKNAME, LEARNED_MODEL_SHA256 } from './learnedModel';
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

export function createLearnedGame(seed: number, selection: LearnedSelection, searchSeed?: number,
    options: { assist?: boolean; retryFrom?: number } = {}): Game<GameState> {
    const startedAt = new Date().toISOString();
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
            G.learnedMatch = {
                seed, ruleset: LEARNED_MATCH_RULESET, startedAt, selection, searchSeed,
                model: { id: LEARNED_MODEL, nickname: LEARNED_MODEL_NICKNAME, ruleset: LEARNED_MODEL_RULESET, sha256: LEARNED_MODEL_SHA256 },
                ...(options.assist ? { assist: true } : {}),
                ...(options.retryFrom !== undefined ? { retryFrom: options.retryFrom } : {}),
                actions: [],
            };
            return G;
        },
        moves,
    };
}

export function learnedReplayJSON(record: MatchRecord, finalScores?: GameState['finalScores']): string {
    const { model: recorded, ...rest } = record;
    const ruleset = rest.ruleset ?? LEARNED_MATCH_RULESET;
    // モデル名は対局を始めたときのもの（古い対局は記録が無いので、いまの定数）
    const model = recorded ?? { id: LEARNED_MODEL, nickname: LEARNED_MODEL_NICKNAME, ruleset: LEARNED_MODEL_RULESET, sha256: LEARNED_MODEL_SHA256 };
    return JSON.stringify({
        format: 'national-economy-web.learned-replay.v1',
        version: 'glory', ruleset, observationVersion: 3,
        rulesFixes: ruleset === 'r3'
            ? ['modernism-construction-payment', 'modernism-exact-payment', 'studio-workplace-only', 'relic-construction-only', 'automaton-construction-only']
            : ['modernism-construction-payment'],
        policy: model.id, policyNickname: model.nickname, policyRuleset: model.ruleset, policySha256: model.sha256,
        meta: {
            ruleset,
            model: model.id,
            modelNickname: model.nickname,
            modelRuleset: model.ruleset,
            modelSha256: model.sha256,
        },
        humanSeat: 0, cpuSeats: [1, 2, 3],
        ...rest,
        ...(rest.searchSeed === undefined ? {} : { searchRevision: LEARNED_SEARCH_REVISION }),
        finalScores: finalScores?.map(({ playerIndex, score }) => ({ playerIndex, score })),
    }, null, 2);
}

export function saveLearnedReplay(record: MatchRecord, finalScores: GameState['finalScores']) {
    const json = learnedReplayJSON(record, finalScores);
    try {
        const key = REPLAY_KEY + record.seed + (record.startedAt ? `-${record.startedAt}` : '');
        localStorage.setItem(key, json);
        localStorage.setItem(LATEST_REPLAY_KEY, key);
    } catch {
        // A full or disabled localStorage does not stop the game or the in-game download.
    }
    // やり直しの対局は途中から人の手が入れ替わるので、学習用の記録としては送らない
    if (record.startedAt && record.retryFrom === undefined) queueLearnedReplay(`${record.seed}-${record.startedAt}`, json);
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
    const { seed, ruleset } = JSON.parse(json);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `glory-${ruleset === 'r3' ? 'r3' : 'r2'}-${seed}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 振り返りの「この場面からやり直す」：同じ配り（seed）の対局を、記録した手で途中まで進めた状態を作る。
 * boardgame.io は setup から ctx（手番など）を決められないので、画面なしのクライアントで実際に手を打ち直す。
 */
export function buildRetryState(game: Game<GameState>, actions: MatchRecord['actions']) {
    const client = HeadlessClient({ game, numPlayers: 4, debug: false });
    client.start();
    try {
        for (const { move, args } of actions) {
            const fn = (client.moves as Record<string, (...a: unknown[]) => void>)[move];
            if (!fn) throw new Error('やり直し：知らない手 ' + move);
            fn(...args);
        }
        const state = client.store.getState();
        if (state.G.learnedMatch?.actions.length !== actions.length) throw new Error('やり直し：途中の手が受け付けられませんでした');
        return state;
    } finally {
        client.stop();
    }
}
