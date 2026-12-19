// ============================================================
// cpuSeatDriver.test.ts — オンライン対戦に CPU 席を入れる
// ホストと同じく Local マルチプレイで席ごとのクライアントを立て、P1 は人（席の見え方で打つ）、
// 残りは CPU 席の駆動で最後まで打ち切る。CPU が受け取る状態に他人の手札が見えていないことも確かめる。
// ============================================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import { NationalEconomy } from '../game';
import { createTokyoGame } from '../modes/tokyo/tokyoGame';
import type { GameState, GameVersion } from '../types';
import { decideCpuSeatMove, isCpuSeatToAct, startCpuSeat } from './cpuSeatDriver';

const NAMES = { '0': 'はる', '1': 'CPU1', '2': 'CPU2', '3': 'CPU3' };

function makeGame(edition: GameVersion | 'tokyo', seed: number) {
    if (edition === 'tokyo') return createTokyoGame(seed, NAMES, { isOnline: true });
    return {
        ...NationalEconomy,
        seed: `cpu-seat-${seed}`,
        setup: (ctx: any) => NationalEconomy.setup!(ctx, { version: edition, isOnline: true, playerNames: NAMES }),
    };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('オンライン対戦の CPU 席', () => {
    const cases: Array<[GameVersion | 'tokyo', number, number]> = [
        ['base', 4, 1], ['base', 3, 2], ['glory', 4, 3], ['mecenat', 4, 4], ['tokyo', 4, 5], ['tokyo', 2, 6],
    ];
    for (const [edition, numPlayers, seed] of cases) {
        it(`${edition}・${numPlayers}人（人1＋CPU${numPlayers - 1}）：CPU 席が自分の見え方だけで最後まで打ち切る`, () => {
            const game = makeGame(edition, seed) as any;
            const multiplayer = Local();
            const seats = Array.from({ length: numPlayers }, (_, i) => {
                const c = Client({ game, numPlayers, playerID: String(i), multiplayer });
                c.start();
                return c;
            });
            // CPU 席が受け取った状態を見張る：他人の非公開の手札は隠れている
            let leaks = 0;
            const stops = seats.slice(1).map((c, k) => {
                const pid = String(k + 1);
                c.subscribe((state: any) => {
                    if (!state) return;
                    for (const [other, p] of Object.entries(state.G.players as Record<string, { hand: { defId: string }[] }>)) {
                        if (other === pid) continue;
                        const revealed = new Set((state.G.players[other] as any).revealedHandUids ?? []);
                        if (p.hand.some((card: any) => card.defId !== 'HIDDEN' && !revealed.has(card.uid) && !String(card.defId).includes('consumable'))) leaks++;
                    }
                });
                return startCpuSeat(c as any, pid, 'heuristic', { mainMs: 5, subMs: 1 });
            });

            const human = seats[0];
            for (let i = 0; i < 20000; i++) {
                const st = human.getState()!;
                const G = st.G as GameState;
                if (G.phase === 'gameEnd') break;
                if (isCpuSeatToAct(G, st.ctx.currentPlayer, '0')) {
                    const move = decideCpuSeatMove(G, '0', 'heuristic');
                    expect(move, `${G.phase} r${G.round}`).not.toBeNull();
                    (human.moves as any)[move!.moveName](...move!.args);
                } else {
                    vi.advanceTimersByTime(10);
                }
            }
            stops.forEach(stop => stop());
            const final = human.getState()!.G as GameState;
            const why = seats.map((c, i) => {
                const st = c.getState()!;
                const G = st.G as GameState;
                const act = isCpuSeatToAct(G, st.ctx.currentPlayer, String(i));
                let mv: unknown = null;
                try { mv = act ? decideCpuSeatMove(G, String(i), 'heuristic') : null; } catch (e) { mv = String(e); }
                return { i, cur: st.ctx.currentPlayer, phase: G.phase, act, mv, ds: G.discardState, bs: !!G.buildState, hand: G.players[String(i)].hand.length };
            });
            expect(final.phase, JSON.stringify(why)).toBe('gameEnd');
            expect(leaks).toBe(0);
            for (const s of seats) expect((s.getState()!.G as GameState).phase).toBe('gameEnd');
        });
    }

    it('止めたあとは打たない', () => {
        const game = makeGame('base', 9) as any;
        const multiplayer = Local();
        const seats = [0, 1].map(i => { const c = Client({ game, numPlayers: 2, playerID: String(i), multiplayer }); c.start(); return c; });
        const stop = startCpuSeat(seats[1] as any, '1', 'heuristic', { mainMs: 5, subMs: 1 });
        stop();
        const before = JSON.stringify(seats[0].getState()!.G);
        // P2 の番まで人が進めても、止めた CPU は動かない
        const st = seats[0].getState()!;
        if (st.ctx.currentPlayer === '0') {
            const move = decideCpuSeatMove(st.G as GameState, '0', 'heuristic')!;
            (seats[0].moves as any)[move.moveName](...move.args);
        }
        const mid = JSON.stringify(seats[0].getState()!.G);
        vi.advanceTimersByTime(5000);
        expect(JSON.stringify(seats[0].getState()!.G)).toBe(mid);
        void before;
    });
});
