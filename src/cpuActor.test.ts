import { describe, expect, it } from 'vitest';
import { decideCPUMove } from './bots';
import { chooseCpuActor } from './cpuActor';
import { NationalEconomy } from './game';
import type { Card, GameVersion, PaydayPlayerState } from './types';

function makeOfflineEnv(version: GameVersion, numPlayers: number) {
    const ctx = { numPlayers, currentPlayer: '0', playOrderPos: 0 };
    const events = {
        endTurn: ({ next }: { next: string }) => {
            ctx.currentPlayer = next;
            ctx.playOrderPos = Number(next);
        },
        setActivePlayers: () => undefined,
    };
    const G = NationalEconomy.setup!({ ctx, events } as any, { version });
    const moves = NationalEconomy.moves as any;
    // オフラインのクライアントと同じく、手は ctx.currentPlayer の操作として適用する
    const move = (name: string, ...args: unknown[]) =>
        moves[name]({ G, ctx, events, playerID: ctx.currentPlayer }, ...args);
    return { G, ctx, move };
}

function cards(count: number, prefix: string): Card[] {
    return Array.from({ length: count }, (_, index) => ({ uid: prefix + index, defId: 'farm' }));
}

function cleanupState(excessCount: number): PaydayPlayerState {
    return {
        step: 'cleanup', totalWage: 0, needsSelling: false, selectedBuildingIndices: [],
        excessCount, selectedIndices: [], confirmed: false,
    };
}

describe.each(['base', 'glory', 'mecenat'] as GameVersion[])('CPU の手番の選び方（%s）', (version) => {
    it('オフラインで人間と CPU が同時に精算するとき、CPU は人間の席の手を打たない', () => {
        const { G, ctx, move } = makeOfflineEnv(version, 2);
        const cpuPlayers = ['1'];
        const human = G.players['0'];
        const cpu = G.players['1'];
        human.hand = cards(7, 'h');
        cpu.hand = cards(7, 'c');
        const excess = human.hand.length - human.maxHandSize;
        expect(excess).toBeGreaterThan(0);
        G.phase = 'payday';
        G.paydayState = {
            wagePerWorker: 0,
            playerStates: { '0': cleanupState(excess), '1': cleanupState(cpu.hand.length - cpu.maxHandSize) },
            currentPlayerIndex: 0,
            totalWage: 0,
            selectedBuildingIndices: [],
        };
        ctx.currentPlayer = '0';

        // 画面の CPU の自動操作と同じく、選んだ席の手を決めて、クライアントに渡す
        const runCpu = (maxMoves: number) => {
            const applied: string[] = [];
            for (let step = 0; step < maxMoves; step++) {
                if (G.phase !== 'payday' || G.paydayState?.playerStates['1'].confirmed) break;
                const actor = chooseCpuActor(G, ctx.currentPlayer, cpuPlayers, { learned: false, online: false });
                if (!cpuPlayers.includes(actor)) break;
                const action = decideCPUMove(G, actor, 'heuristic');
                if (!action) break;
                applied.push(`${ctx.currentPlayer}:${action.moveName}`);
                move(action.moveName, ...action.args);
            }
            return applied;
        };

        // 人間（席0）の番のうちは、CPU は1手も打たない
        expect(runCpu(1)).toEqual([]);
        expect(G.paydayState!.playerStates['0'].selectedIndices).toEqual([]);
        expect(human.hand).toHaveLength(7);
        expect(cpu.hand).toHaveLength(7);

        // 人間が自分で選んで捨てる
        for (let i = 0; i < excess; i++) move('toggleDiscard', i);
        move('confirmDiscard');
        expect(human.hand).toHaveLength(human.maxHandSize);
        expect(human.hand.map(c => c.uid)).toEqual(cards(7, 'h').slice(excess).map(c => c.uid));

        // そのあと CPU が自分の席の手を打つ
        expect(ctx.currentPlayer).toBe('1');
        const cpuMoves = runCpu(50);
        expect(cpuMoves.length).toBeGreaterThan(0);
        expect(cpuMoves.every(m => m.startsWith('1:'))).toBe(true);
        expect(cpu.hand).toHaveLength(cpu.maxHandSize);
        expect(human.hand).toHaveLength(human.maxHandSize);
    });
});

describe('chooseCpuActor', () => {
    const G = { phase: 'payday', paydayState: {
        currentPlayerIndex: 0,
        playerStates: { '0': cleanupState(1), '1': cleanupState(1) },
    }, cleanupState: null } as any;

    it('オンラインでは、未確認の CPU の席を選ぶ', () => {
        expect(chooseCpuActor(G, '0', ['1'], { learned: false, online: true })).toBe('1');
    });

    it('オフラインでは、ctx.currentPlayer を選ぶ', () => {
        expect(chooseCpuActor(G, '0', ['1'], { learned: false, online: false })).toBe('0');
    });

    it('学習済み AI の対局では、給料日の現在の席を選ぶ', () => {
        expect(chooseCpuActor({ ...G, paydayState: { ...G.paydayState, currentPlayerIndex: 1 } }, '0', ['1'], { learned: true, online: false })).toBe('1');
    });
});
