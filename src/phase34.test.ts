import { describe, it, expect } from 'vitest';
import { Client } from 'boardgame.io/client';
import { NationalEconomy, calculateScores } from './game';
import { decideCPUMove } from './bots';
import { MECENAT_CARD_DEFS } from './mecenat_cards';
import { CARD_SFX_BY_DEF, cardSfxFamily } from './sfxMap';
import { diffDisplayEvents, takeDisplaySnapshot } from './board/displayEvents';
import { buildPlayerScoreExhibition, buildScoreTimeline, evaluateProvisionalPoint, type ScorePoint } from './board/scoreTimeline';
import { getSpeedProfile, computeStagger, type AnimSpeed } from './board/speedConfig';
import { triggerHaptic, setHapticsEnabled } from './board/haptics';
import type { GameState } from './types';

function runDeterministicMatch(version: 'base' | 'glory' | 'mecenat', seed: number, speed: AnimSpeed) {
    // Seeded Math.random so setup & moves are 100% reproducible
    let s = seed >>> 0;
    const origRandom = Math.random;
    Math.random = () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
    try {
        // Read speed profile during match to prove speed config has zero effect on game logic / RNG
        const profile = getSpeedProfile(speed, false);
        expect(profile.speed).toBe(speed);

        const client = Client({
            game: {
                ...NationalEconomy,
                setup: (ctx: unknown) => NationalEconomy.setup(ctx, { version }),
            },
            numPlayers: 4,
        });
        client.start();

        const timeline: ScorePoint[] = [];
        let steps = 0;
        while (steps < 900) {
            const st = client.getState()!;
            const G = st.G as GameState;
            if (steps === 0) timeline.push(evaluateProvisionalPoint(G, 0, '開始'));
            if (G.phase === 'gameEnd') break;

            const activePid = String(G.paydayState?.currentPlayerIndex ?? G.cleanupState?.currentPlayerIndex ?? st.ctx.currentPlayer);
            const action = decideCPUMove(G, activePid, 'heuristic');
            expect(action).toBeTruthy();
            (client.moves as Record<string, (...a: unknown[]) => void>)[action!.moveName](...action!.args);
            steps++;
        }
        const finalState = client.getState()!.G as GameState;
        client.stop();
        return { finalState, timeline, steps };
    } finally {
        Math.random = origRandom;
    }
}

describe('Phase 3・4 検証テスト', () => {
    it('演出速度設定（標準/高速/最速）によって同一シードの対局結果が一切変化しない', () => {
        const rStd = runDeterministicMatch('glory', 20261215, 'standard');
        const rFast = runDeterministicMatch('glory', 20261215, 'fast');
        const rFastest = runDeterministicMatch('glory', 20261215, 'fastest');

        expect(rStd.finalState.phase).toBe('gameEnd');
        expect(rStd.finalState.finalScores).toEqual(rFast.finalState.finalScores);
        expect(rStd.finalState.finalScores).toEqual(rFastest.finalState.finalScores);
        expect(rStd.steps).toBe(rFast.steps);
        expect(rStd.steps).toBe(rFastest.steps);
    });

    it('全3作品（無印・メセナ・グローリー）で対局完走し、スコア推移の終点が正式得点と完全一致する', () => {
        for (const version of ['base', 'mecenat', 'glory'] as const) {
            const { finalState, timeline } = runDeterministicMatch(version, 424242, 'standard');
            expect(finalState.phase).toBe('gameEnd');
            expect(finalState.finalScores).toBeTruthy();

            const built = buildScoreTimeline(finalState, timeline);
            expect(built.hasTimeline).toBe(true);
            const lastPoint = built.points[built.points.length - 1];
            for (const fs of finalState.finalScores!) {
                expect(lastPoint.scores[fs.playerIndex]).toBe(fs.score);
            }

            // Card exhibition matches official score & breakdown identity for every player
            for (let pid = 0; pid < finalState.numPlayers; pid++) {
                const exh = buildPlayerScoreExhibition(finalState, pid, `P${pid + 1}`);
                const official = calculateScores(finalState).find(x => x.playerIndex === pid)!;
                expect(exh.totalScore).toBe(official.score);
                expect(
                    exh.buildingBaseTotal +
                    exh.buildingBonusTotal +
                    exh.moneyVP +
                    exh.vpTokenBasePoints +
                    exh.debtVP,
                ).toBe(exh.totalScore);
            }
        }
    });

    it('履歴データ欠損時は架空の推移を捏造せずフォールバックする', () => {
        const { finalState } = runDeterministicMatch('base', 9991, 'fastest');
        const stripped: GameState = { ...finalState, stats: undefined };
        const built = buildScoreTimeline(stripped, []);
        expect(built.hasTimeline).toBe(false);
        expect(built.finalScores).toEqual(finalState.finalScores);
    });

    it('displayEvents は playerView でマスクされた非公開情報を一切漏洩しない', () => {
        const { finalState } = runDeterministicMatch('glory', 777, 'fastest');
        // Mask opponent hands like playerView does
        const maskedPrev: GameState = structuredClone(finalState);
        maskedPrev.round = 1;
        maskedPrev.players['1'].hand = [{ uid: 'h1', defId: 'HIDDEN' }];
        const maskedNext: GameState = structuredClone(maskedPrev);
        maskedNext.players['1'].hand = [
            { uid: 'h1', defId: 'HIDDEN' },
            { uid: 'h2', defId: 'HIDDEN' },
            { uid: 'h3', defId: 'HIDDEN' },
        ];
        const snap = takeDisplaySnapshot(maskedPrev);
        const events = diffDisplayEvents(snap, maskedNext, 0);
        const drawEv = events.find(e => e.kind === 'card_draw');
        expect(drawEv).toBeTruthy();
        if (drawEv && drawEv.kind === 'card_draw') {
            expect(drawEv.isOwn).toBe(false);
            expect(drawEv.count).toBe(2);
            expect(drawEv.drawnUids).toEqual([]);
        }
    });

    it('複数枚破棄の時間差は上限でクランプされ枚数に比例して増大しない', () => {
        const std = getSpeedProfile('standard', false);
        const spread1 = computeStagger(1, std) * 0;
        const spread3 = computeStagger(3, std) * 2;
        const spread5 = computeStagger(5, std) * 4;
        const spread10 = computeStagger(10, std) * 9;
        expect(spread1).toBe(0);
        expect(spread3).toBeLessThanOrEqual(std.maxStaggerSpreadMs);
        expect(spread5).toBeLessThanOrEqual(std.maxStaggerSpreadMs);
        expect(spread10).toBeLessThanOrEqual(std.maxStaggerSpreadMs);
    });

    it('メセナ全27種の建物カードが sfxMap に漏れなく登録されている', () => {
        expect(MECENAT_CARD_DEFS.length).toBe(27);
        for (const def of MECENAT_CARD_DEFS) {
            expect(CARD_SFX_BY_DEF[def.id]).toBeTruthy();
            expect(cardSfxFamily(def.id)).toBeTruthy();
        }
    });

    it('非対応環境でもハプティクス呼び出しが例外なく安全に省略される', () => {
        setHapticsEnabled(true);
        expect(() => triggerHaptic('place')).not.toThrow();
        expect(() => triggerHaptic('win')).not.toThrow();
        setHapticsEnabled(false);
        expect(triggerHaptic('place')).toBe(false);
        setHapticsEnabled(true);
    });
});
