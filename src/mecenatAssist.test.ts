// メセナの上達モード：対局の記録と、先読み用の打ち直し（研究の写し）が、画面の対局と同じ局面を作ることを確かめる。
// 研究の search.ts との一致は scripts/check-mecenat-search-parity.mjs が確かめる（重いので別）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import { loadNet } from './learnedPolicy';
import { chooseMecenatMove, mecenatFrame } from './mecenatObservation';
import { checkMecenatSpec, MECENAT_MODELS } from './mecenatModel';
import { createMecenatRecordedGame, mecenatRecord } from './mecenatRecord';
import { createMecenatAssistJob, MecenatAssistJob, replayMecenatMatch } from './mecenatAssistAnalysis';
import { loadNet as engineLoadNet } from './mecenatSearchEngine.mjs';
import type { GameState } from './types';

const spec = JSON.parse(readFileSync(new URL(`../public/${MECENAT_MODELS.bronze.file}`, import.meta.url), 'utf8'));
const net = loadNet(checkMecenatSpec(spec, 'bronze'));
const engineNet = engineLoadNet(spec);

/** 画面の状態と、研究の写しの状態を比べられる形にする（ログ・統計・記録は画面側だけが持つ） */
function comparable(state: GameState) {
    const { log: _log, stats: _stats, mecenatMatch: _record, ...rest } = state as GameState & { mecenatMatch?: unknown };
    return JSON.parse(JSON.stringify(rest));
}

function mulberry(seed: number) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let x = Math.imul(s ^ (s >>> 15), 1 | s);
        x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
        return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
}

describe('メセナの上達モード：記録と打ち直し', () => {
    it.each([5, 97])('人間の席が取り消し・選び直しを含めて打っても、記録から同じ局面を作り直せる（配り %i）', (seed) => {
        const client = Client({ game: createMecenatRecordedGame(seed, true, 'test'), numPlayers: 4, debug: false });
        client.start();
        const random = mulberry(seed);
        const moves = client.moves as Record<string, (...args: unknown[]) => void>;
        let humanOnly = 0;
        let workChecks = 0;
        try {
            for (let guard = 0; guard < 4000; guard++) {
                const { G, ctx } = client.getState()!;
                if (G.phase === 'gameEnd') break;
                const record = mecenatRecord(G)!;
                const before = record.actions.length;
                const actor = ctx.currentPlayer;
                if (actor !== '0') {
                    const { moveName, args } = chooseMecenatMove(net, G, actor);
                    moves[moveName](...args);
                } else {
                    const legal = mecenatFrame(G, 0).candidates.map(c => c.move);
                    if (G.phase === 'work' && legal.length > 1) {
                        // 画面の候補と、写しの候補が一致する（一致しないと Worker は調べない）
                        const replayed = replayMecenatMatch(seed, record.actions);
                        expect(replayed.legal().map(c => c.move)).toEqual(legal);
                        workChecks++;
                    }
                    // 人間らしい手：ときどき取り消し・選び直し（研究の候補の一覧に無い手）を混ぜる
                    const hand = G.players['0'].hand.length;
                    const extras: [string, ...unknown[]][] = [['cancelAction'],
                        ['toggleDiscard', Math.floor(random() * Math.max(1, hand))],
                        ['toggleDualCard', Math.floor(random() * Math.max(1, hand))],
                        ['togglePaydaySell', Math.floor(random() * Math.max(1, G.players['0'].buildings.length))]];
                    if (G.phase !== 'work' && random() < 0.35) {
                        const [name, ...args] = extras[Math.floor(random() * extras.length)];
                        moves[name](...args);
                        const after = mecenatRecord(client.getState()!.G)!.actions.length;
                        if (after > before) { humanOnly++; continue; }
                    }
                    const [name, arg] = legal[Math.floor(random() * legal.length)];
                    moves[name](...(arg === undefined ? [] : [arg]));
                }
                const after = client.getState()!;
                expect(mecenatRecord(after.G)!.actions.length, `move refused at ${guard}`).toBe(before + 1);
                if (before % 40 === 0) {
                    const replayed = replayMecenatMatch(seed, mecenatRecord(after.G)!.actions);
                    expect(comparable(replayed.state as unknown as GameState)).toEqual(comparable(after.G));
                    expect(String(replayed.done ? after.ctx.currentPlayer : replayed.actor)).toBe(after.ctx.currentPlayer);
                }
            }
            const { G } = client.getState()!;
            expect(G.phase).toBe('gameEnd');
            const replayed = replayMecenatMatch(seed, mecenatRecord(G)!.actions);
            expect(comparable(replayed.state as unknown as GameState)).toEqual(comparable(G));
            console.log(`seed ${seed}: human-only moves ${humanOnly}, work checks ${workChecks}`);
            expect(humanOnly).toBeGreaterThan(0);
            expect(workChecks).toBeGreaterThan(10);
        } finally {
            client.stop();
        }
    });

    it('記録が食い違えば打ち直しは失敗し、候補が違えば調べない', () => {
        const client = Client({ game: createMecenatRecordedGame(11, true, 'test'), numPlayers: 4, debug: false });
        client.start();
        try {
            let state = client.getState()!;
            while (!(state.G.phase === 'work' && state.ctx.currentPlayer === '0')) {
                const { moveName, args } = chooseMecenatMove(net, state.G, state.ctx.currentPlayer);
                (client.moves as Record<string, (...a: unknown[]) => void>)[moveName](...args);
                state = client.getState()!;
            }
            const actions = mecenatRecord(state.G)!.actions;
            const moves = mecenatFrame(state.G, 0).candidates.map(c => c.move);
            expect(createMecenatAssistJob({ position: actions.length, seed: 11, actions, moves }, engineNet)).toBeInstanceOf(MecenatAssistJob);
            expect(createMecenatAssistJob({ position: actions.length, seed: 11, actions, moves: moves.slice(1) }, engineNet)).toBeNull();
            if (actions.length) {
                const wrong = actions.map((a, i) => i === 0 ? { ...a, player: String((Number(a.player) + 1) % 4) } : a);
                expect(() => replayMecenatMatch(11, wrong)).toThrow();
            }
            expect(() => replayMecenatMatch(11, [...actions, { round: state.G.round, player: '0', move: 'debug_setState', args: [] }])).toThrow();
        } finally {
            client.stop();
        }
    });

    it('労働フェーズ以外は先読みしない（勝率・順位を出さない）', () => {
        const client = Client({ game: createMecenatRecordedGame(23, true, 'test'), numPlayers: 4, debug: false });
        client.start();
        try {
            for (let guard = 0; guard < 3000; guard++) {
                const state = client.getState()!;
                if (state.G.phase === 'gameEnd') break;
                const actor = state.ctx.currentPlayer;
                if (actor === '0' && state.G.phase !== 'work') {
                    const actions = mecenatRecord(state.G)!.actions;
                    const moves = mecenatFrame(state.G, 0).candidates.map(c => c.move);
                    const job = createMecenatAssistJob({ position: actions.length, seed: 23, actions, moves }, engineNet)!;
                    const r = job.result();
                    expect(job.done).toBe(true);
                    expect(r.searched).toBe(false);
                    expect(r.best).toBeNull();
                    expect(r.win.every(v => v === null) && r.rank.every(v => v === null)).toBe(true);
                    return;
                }
                const { moveName, args } = chooseMecenatMove(net, state.G, actor);
                (client.moves as Record<string, (...a: unknown[]) => void>)[moveName](...args);
            }
            throw new Error('no non-work human decision');
        } finally {
            client.stop();
        }
    });
});

describe('メセナの上達モード：判定と表示の並べ方', () => {
    const base = (over: Partial<import('./mecenatAssistAnalysis').MecenatAssistResult> = {}) => ({
        position: 3, round: 2, phase: 'work', moves: [['placeWorker', 'quarry'], ['placeWorker', 'mine'], ['placeWorker', 'carpenter'], ['placeWorker', 'stall'], ['placeWorker', 'market']] as [string, string][],
        policy: [0.5, 0.2, 0.1, 0.1, 0.1], policyIndex: 0, searched: true, complete: true, worlds: 32, target: 32,
        evaluated: [0, 1, 2, 3], pruned: [2, 3], n: [32, 32, 8, 16, 0],
        win: [0.3, 0.2, 0.1, 0.1, null], rank: [2.0, 2.4, 3.0, 2.8, null],
        gains: [0, -0.1, -0.5, -0.3, null], gainSe: [0, 0.05, 0.2, 0.1, null], gainN: [32, 32, 8, 16, 0],
        best: 0, loss: [0, 0.4, 1.0, 0.8, null], lossSe: [0, 0.1, 0.3, 0.2, null], lossN: [32, 32, 8, 16, 0], rollouts: 88,
        ...over,
    });

    it('推奨は最善、ぶれの範囲は好手、はっきり損なら疑問手・悪手', async () => {
        const { gradeMecenatMove } = await import('./mecenatAssistView');
        expect(gradeMecenatMove(base(), 0)?.grade).toBe('最善');
        expect(gradeMecenatMove(base({ loss: [0, 0.15, 1, 0.8, null] }), 1)?.grade).toBe('好手');
        expect(gradeMecenatMove(base({ loss: [0, 0.3, 1, 0.8, null] }), 1)?.grade).toBe('疑問手');
        expect(gradeMecenatMove(base(), 1)?.grade).toBe('悪手');
    });

    it('調べた手がどれも1位でも、あなたの手（対象外）がはっきり負けるなら判定する', async () => {
        const { gradeMecenatMove } = await import('./mecenatAssistView');
        const r = base({ worlds: 8, evaluated: [0, 1], pruned: [1], n: [8, 8, 0, 0, 8], rank: [1, 1, null, null, 3],
            win: [1, 1, null, null, 0], loss: [0, 0, null, null, 2], lossSe: [0, 0, null, null, 0], lossN: [8, 8, 0, 0, 8] });
        expect(gradeMecenatMove(r, 4)?.grade).toBe('悪手');
        expect(gradeMecenatMove(r, 1)).toBeNull(); // 調べた手どうしは勝負が決まっている
    });

    it('全部の世界で比べていない手・先読みを終えていない局面・先読みしない局面は判定しない', async () => {
        const { gradeMecenatMove } = await import('./mecenatAssistView');
        expect(gradeMecenatMove(base(), 2)).toBeNull(); // 8 世界で打ち切った手（判定のための追加がまだ）
        expect(gradeMecenatMove(base({ complete: false }), 0)).toBeNull();
        expect(gradeMecenatMove(base({ searched: false, best: null }), 0)).toBeNull();
    });

    it('候補は 推奨→最後まで調べた手→打ち切った手（世界の数つき）の順。対象外の手は数だけ', async () => {
        const { mecenatCandidateViews } = await import('./mecenatAssistView');
        const { views, outside } = mecenatCandidateViews(base(), ['採石場', '鉱山', '大工', '露店', '市場']);
        expect(views).toEqual([
            { index: 0, kind: 'best' }, { index: 1, kind: 'full' },
            { index: 3, kind: 'pruned', n: 16 }, { index: 2, kind: 'pruned', n: 8 },
        ]);
        expect(outside).toBe(1);
        // 同じ名前の手（大工が2つ等）は1つにまとめる
        expect(mecenatCandidateViews(base(), ['採石場', '大工', '大工', '露店', '大工']).views.map(v => v.index)).toEqual([0, 1, 3]);
    });
});
