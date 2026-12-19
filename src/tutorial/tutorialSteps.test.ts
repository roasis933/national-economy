// ============================================================
// tutorialSteps.test.ts — チュートリアルの案内（4人戦・あなた＋CPU3人）
// あなたの席が案内どおりに置き続けて、案内が置けない場所を指さないこと、
// 建設・給料日の案内が出ること、第4ラウンドで「自由に」に切り替わることを確かめる。
// ============================================================
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Client } from 'boardgame.io/client';
import { NationalEconomy } from '../game';
import { decideCPUMove } from '../bots';
import type { GameState } from '../types';
import { TOUR_STEPS, TUTORIAL_FREE_ROUND, tutorialStep, type TutorialStepId } from './tutorialSteps';

const ME = '0';
// 配りの数（ふだんは8。TUT_SEEDS で増やして洗い出せる）
const SEEDS = Array.from({ length: Number(process.env.TUT_SEEDS ?? 8) }, (_, i) => `tut-${i}`);

afterEach(() => vi.restoreAllMocks());

/** 配りは Math.random を使うので、配りごとに決まった乱数列にする（どの配りでも同じ結果になるように） */
function seedRandom(seed: string) {
    let h = 2166136261;
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    let a = h >>> 0;
    vi.spyOn(Math, 'random').mockImplementation(() => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
}

function startClient(seed: string) {
    seedRandom(seed);
    const client = Client({
        game: { ...NationalEconomy, setup: (ctx: any) => NationalEconomy.setup!(ctx, { version: 'base' }) } as any,
        numPlayers: 4,
    });
    client.start();
    return client;
}

type Played = { seen: Set<TutorialStepId>; followed: number; final: GameState; acked: string[] };

/**
 * あなたの席は案内どおりに置き（案内がないときは CPU と同じ手）、ほかの席は CPU で打つ。
 * 「次へ」の説明は出たらすぐ押したことにする。stopRound のラウンドに入ったら止める。
 */
function playFollowingTutorial(seed: string, stopRound = 99): Played {
    const client = startClient(seed);
    const acked: string[] = [...TOUR_STEPS];
    const seen = new Set<TutorialStepId>();
    let followed = 0;
    for (let step = 0; step < 4000; step++) {
        const { G: raw, ctx } = client.getState()!;
        const G = raw as GameState;
        if (G.phase === 'gameEnd' || G.round >= stopRound) break;
        // ローカル対戦の給料日・手札整理は1人ずつ（activePlayer）
        const actor = G.phase === 'payday' || G.phase === 'cleanup' ? String(G.activePlayer) : ctx.currentPlayer;
        const view = tutorialStep(G, ME, actor === ME, acked);
        if (view) {
            seen.add(view.id);
            if (view.manual) {
                if (view.id === 'finish') expect(G.round).toBe(TUTORIAL_FREE_ROUND);
                if (view.id === 'payday-info') expect(G.round).toBe(2);
                acked.push(view.id);
                continue;
            }
        }
        if (actor === ME && view && G.phase === 'work' && view.id.startsWith('place-')) {
            // 案内が指した場所に置く（置けなければ案内が間違い）。
            // ラウンドの最後の1人だと労働者数はすぐ戻るので、置けたかは配置の記録で見る
            const seqBefore = G.lastPlacementEvent?.seq ?? -1;
            const wp = view.target!.match(/data-workplace-id="(.+)"\]$/)?.[1];
            const uid = view.target!.match(/data-building-uid="(.+)"\]$/)?.[1];
            expect(wp ?? uid, view.target).toBeTruthy();
            if (wp) client.moves.placeWorker(wp);
            else client.moves.placeWorkerOnBuilding(uid!);
            const placed = (client.getState()!.G as GameState).lastPlacementEvent;
            expect(!!placed && placed.seq !== seqBefore && placed.playerId === ME, `${view.id} ${view.target} round ${G.round}`).toBe(true);
            followed++;
            continue;
        }
        const action = decideCPUMove(G, actor, 'heuristic');
        expect(action, `round ${G.round} phase ${G.phase}`).toBeTruthy();
        (client.moves as any)[action!.moveName](...action!.args);
    }
    return { seen, followed, final: client.getState()!.G as GameState, acked };
}

describe('チュートリアルの案内', () => {
    it('最初は「次へ」で進む説明が順に出て、押すと次に進む', () => {
        const client = startClient('tut-intro');
        const { G, ctx } = client.getState()!;
        const acked: string[] = [];
        const seen: string[] = [];
        for (let i = 0; i < TOUR_STEPS.length; i++) {
            const view = tutorialStep(G as GameState, ME, ctx.currentPlayer === ME, acked)!;
            expect(view.manual).toBe(true);
            expect(view.focus).toBe('area');
            seen.push(view.id);
            acked.push(view.id);
        }
        expect(seen).toEqual(TOUR_STEPS);
        const next = tutorialStep(G as GameState, ME, ctx.currentPlayer === ME, acked)!;
        expect(next.manual).toBe(false);
        expect(tutorialStep(G as GameState, ME, true, [...acked, 'finish'])).toBeNull();
    });

    for (const seed of SEEDS) {
        it(`配り ${seed}：案内どおりに置けて、給料日の説明が出て、第${TUTORIAL_FREE_ROUND}ラウンドで自由に切り替わる`, () => {
            const { seen, followed, final, acked } = playFollowingTutorial(seed);
            expect(final.phase).toBe('gameEnd');
            expect(followed).toBeGreaterThan(3);
            expect(seen.has('payday-info'), [...seen].join(',')).toBe(true);
            expect(seen.has('finish'), [...seen].join(',')).toBe(true);
            // 終わったあとは何も出さない
            expect(tutorialStep(final, ME, true, acked)).toBeNull();
        });
    }

    it('ほとんどの配りで、大工で建てる案内と、建てるカード選び・コスト払いの案内が出る', () => {
        let builds = 0;
        for (const seed of SEEDS) {
            const { seen } = playFollowingTutorial(seed, TUTORIAL_FREE_ROUND);
            if (seen.has('place-build') && seen.has('build-select') && seen.has('build-discard')) builds++;
        }
        expect(builds).toBeGreaterThanOrEqual(Math.ceil(SEEDS.length * 0.75));
    });
});
