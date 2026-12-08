import { describe, expect, it, vi } from 'vitest';
import { INVALID_MOVE } from 'boardgame.io/core';
import { decideCPUMove } from './bots';
import { CONSUMABLE_DEF_ID } from './cards';
import {
    NationalEconomy, calculateScores, canPlaceOwnedWorkplace, canPlacePublicWorkplace,
    getConstructionCost, getPaydaySale,
} from './game';
import type { Card, GameVersion } from './types';

function makeTestEnv(version: GameVersion = 'glory', numPlayers = 2) {
    const ctx = { numPlayers, currentPlayer: '0', playOrderPos: 0 };
    const events = {
        endTurn: ({ next }: { next: string }) => {
            ctx.currentPlayer = next;
            ctx.playOrderPos = Number(next);
        },
    };
    const G = NationalEconomy.setup!({ ctx, events } as any, { version });
    const moves = NationalEconomy.moves as any;
    const move = (name: string, ...args: unknown[]) =>
        moves[name]({ G, ctx, events, playerID: ctx.currentPlayer }, ...args);
    return { G, p: G.players['0'], move, ctx };
}

function cards(count: number, prefix: string, defId = 'farm'): Card[] {
    return Array.from({ length: count }, (_, index) => ({ uid: prefix + index, defId }));
}

function building(defId: string, uid = defId) {
    return { card: { uid, defId }, workerPlaced: false };
}

describe('建設と給料日の確定', () => {
    it.each([['build', false], ['gl_modernism_construction', true]])(
        '建設元が %s のときだけ消費財を2コスト分にする', (action, doublesConsumables) => {
            const { G, p, move } = makeTestEnv();
            p.hand = [
                { uid: 'target', defId: 'gl_modernism_construction' },
                ...cards(2, 'goods', CONSUMABLE_DEF_ID), ...cards(2, 'other', 'gl_studio'),
            ];
            G.phase = 'build';
            G.buildState = { action, costReduction: 0, drawAfterBuild: 0 };
            move('selectBuildCard', 0);
            move('toggleDiscard', 1);
            move('toggleDiscard', 2);
            if (!doublesConsumables) {
                expect(move('confirmDiscard')).toBe(INVALID_MOVE);
                move('toggleDiscard', 3);
                move('toggleDiscard', 4);
            }
            expect(move('confirmDiscard')).not.toBe(INVALID_MOVE);
            expect(p.buildings[0].card.uid).toBe('target');
            expect(p.hand).toHaveLength(doublesConsumables ? 2 : 0);
        },
    );

    it('全棟を選んでいても売りすぎを拒否し、必要な1棟だけなら確定できる', () => {
        const { G, p, move } = makeTestEnv();
        p.money = 0;
        p.buildings = [building('gl_village'), building('gl_steam_factory')];
        const payday = { step: 'payday' as const, confirmed: false, needsSelling: true, totalWage: 8,
            selectedBuildingIndices: [], selectedIndices: [], excessCount: 0 };
        G.phase = 'payday';
        G.paydayState = { currentPlayerIndex: 0, totalWage: 8, playerStates: { '0': payday } };
        move('togglePaydaySell', 0);
        move('togglePaydaySell', 1);
        expect(getPaydaySale(p, payday)).toMatchObject({ excessive: true, canConfirm: false });
        expect(move('confirmPaydaySell')).toBe(INVALID_MOVE);
        move('togglePaydaySell', 0);
        expect(getPaydaySale(p, payday)).toMatchObject({ excessive: false, canConfirm: true });
        expect(move('confirmPaydaySell')).not.toBe(INVALID_MOVE);
        expect(p.money).toBe(2);
    });
});

describe('r2 の家計と配置判定', () => {
    it.each([[1, 10], [2, 5]])('カフェの配置前に残り%d人なら家計から$%dを得る', (availableWorkers, income) => {
        const { G, p, move } = makeTestEnv();
        const cafe = building('gl_game_cafe');
        Object.assign(p, { buildings: [cafe], workers: 3, robotWorkers: 1, availableWorkers, money: 0 });
        expect(G.players['1'].availableWorkers).toBeGreaterThan(0);

        G.household = income - 1;
        expect(canPlaceOwnedWorkplace(G, p, cafe)).toBe(false);
        expect(move('placeWorkerOnBuilding', cafe.card.uid)).toBe(INVALID_MOVE);
        expect(p.availableWorkers).toBe(availableWorkers);

        G.household = income;
        expect(canPlaceOwnedWorkplace(G, p, cafe)).toBe(true);
        expect(move('placeWorkerOnBuilding', cafe.card.uid)).not.toBe(INVALID_MOVE);
        expect(p.money).toBe(income);
        expect(G.household).toBe(0);
    });

    it.each([
        ['gl_theater', 2, 20],
        ['gl_museum', 5, 14],
        ['gl_museum', 4, 7],
    ])('%s の所持金条件を個人と公共の職場で共用する', (defId, handCount, income) => {
        const { G, p, move } = makeTestEnv();
        const slot = building(defId);
        const publicSlot = {
            ...G.publicWorkplaces[0], id: 'sold', specialEffect: 'none', fromBuildingDefId: defId, fromBuilding: true,
        };
        G.publicWorkplaces.push(publicSlot);
        Object.assign(p, { buildings: [slot], hand: cards(handCount, 'hand'), money: 0 });
        G.household = income - 1;
        expect(canPlaceOwnedWorkplace(G, p, slot)).toBe(false);
        expect(canPlacePublicWorkplace(G, p, publicSlot)).toBe(false);
        expect(move('placeWorker', 'sold')).toBe(INVALID_MOVE);
        expect(move('placeWorkerOnBuilding', defId)).toBe(INVALID_MOVE);

        G.household = income;
        expect(canPlaceOwnedWorkplace(G, p, slot)).toBe(true);
        expect(canPlacePublicWorkplace(G, p, publicSlot)).toBe(true);
        expect(move('placeWorker', 'sold')).not.toBe(INVALID_MOVE);
        if (defId === 'gl_theater') {
            move('toggleDiscard', 0);
            move('toggleDiscard', 1);
            expect(move('confirmDiscard')).not.toBe(INVALID_MOVE);
        }
        expect(p.money).toBe(income);
        expect(G.household).toBe(0);
    });
});

describe('r2 のカード補充', () => {
    it.each([[3, 4], [1, 3], [0, 2]])('蒸気工場は旧捨て札%d枚で建物%d枚を引く', (oldCount, buildingCount) => {
        const { G, p, move } = makeTestEnv();
        G.deck = [];
        G.discard = cards(oldCount, 'old');
        p.hand = cards(2, 'just-discarded');
        p.buildings = [building('gl_steam_factory')];
        move('placeWorkerOnBuilding', 'gl_steam_factory');
        move('toggleDiscard', 0);
        move('toggleDiscard', 1);
        expect(move('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.hand).toHaveLength(4);
        const drawn = p.hand.filter(c => c.defId !== CONSUMABLE_DEF_ID);
        expect(drawn).toHaveLength(buildingCount);
        expect(G.consumableCounter).toBe(4 - buildingCount);
        const recycled = [...drawn, ...G.deck];
        expect(new Set(recycled.map(c => c.uid))).toEqual(new Set([
            ...cards(oldCount, 'old'), ...cards(2, 'just-discarded'),
        ].map(c => c.uid)));
        expect(G.discard).toHaveLength(0);
    });

    it.each(['base', 'glory'] as const)('%s の鉱山も山札と捨て札が空なら消費財を引く', version => {
        const { G, p, move } = makeTestEnv(version);
        G.deck = [];
        G.discard = [];
        p.hand = [];
        expect(move('placeWorker', 'mine')).not.toBe(INVALID_MOVE);
        expect(p.hand.map(c => c.defId)).toEqual([CONSUMABLE_DEF_ID]);
        expect(G.consumableCounter).toBe(1);
    });

    it.each(['selectDesignOfficeCard', 'cancelAction'])('設計事務所の%sで補充分の消費財は建物の山札・捨て札に入らない', action => {
        const { G, p, move } = makeTestEnv('base');
        const remaining = cards(2, 'deck');
        G.deck = [...remaining];
        G.discard = [];
        p.hand = [];
        p.buildings = [building('design_office')];
        move('placeWorkerOnBuilding', 'design_office');
        expect(G.designOfficeState?.revealedCards.map(c => c.defId)).toEqual([
            'farm', 'farm', CONSUMABLE_DEF_ID, CONSUMABLE_DEF_ID, CONSUMABLE_DEF_ID,
        ]);
        if (action === 'cancelAction') {
            expect(move(action)).not.toBe(INVALID_MOVE);
            expect(G.deck).toEqual(remaining);
            expect(G.discard).toEqual([]);
            expect(p.hand).toEqual([]);
        } else {
            expect(move(action, 0)).not.toBe(INVALID_MOVE);
            expect(G.deck).toEqual([]);
            expect(G.discard).toEqual([remaining[0]]);
            expect(p.hand).toEqual([remaining[1]]);
        }
    });
});

describe('r2 の機械人形', () => {
    it('人間5人でも建てられ、その手番の残りワーカーに加わり、賃金は人間だけ', () => {
        const { G, p, move } = makeTestEnv();
        Object.assign(p, { workers: 5, availableWorkers: 1, money: 20 });
        const doll = { uid: 'new-doll', defId: 'gl_automaton' };
        p.hand = [doll, ...cards(getConstructionCost(p, doll.defId, 0), 'payment')];
        G.players['1'].availableWorkers = 0;
        const carpenter = G.publicWorkplaces.find(wp => wp.specialEffect === 'build')!;
        expect(move('placeWorker', carpenter.id)).not.toBe(INVALID_MOVE);
        move('selectBuildCard', 0);
        for (let i = 1; i < p.hand.length; i++) move('toggleDiscard', i);
        expect(move('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect([p.workers, p.robotWorkers, p.availableWorkers]).toEqual([6, 1, 1]);
        expect(G.phase).toBe('work');
        expect(move('placeWorkerOnBuilding', doll.uid)).toBe(INVALID_MOVE);
        const school = G.publicWorkplaces.find(wp => wp.id === 'school')!;
        expect(canPlacePublicWorkplace(G, p, school)).toBe(false);
        expect(move('placeWorker', school.id)).toBe(INVALID_MOVE);
        expect(move('placeWorker', 'mine')).not.toBe(INVALID_MOVE);
        expect(p.money).toBe(10);
        expect(p.robotWorkers).toBe(1);
    });

    it.each([
        ['school', 1, 4, 5, 1],
        ['high_school', 4, 3, 4, 1],
        ['university', 6, 4, 5, 1],
        ['vocational', 8, 4, 5, 2],
    ])('%s は人形を労働者の上限に数えない', (id, round, humans, after, available) => {
        const { G, p, move } = makeTestEnv();
        if (round > 1) {
            G.round = round - 1;
            G.startPlayer = 0;
            Object.values(G.players).forEach(player => Object.assign(player, { money: 30, availableWorkers: 0, hand: [] }));
            p.availableWorkers = 1;
            move('placeWorker', 'mine');
            expect(G.round).toBe(round);
        }
        Object.assign(p, { workers: humans + 1, robotWorkers: 1, availableWorkers: 2 });
        const workplace = G.publicWorkplaces.find(wp => wp.id === id)!;
        expect(canPlacePublicWorkplace(G, p, workplace)).toBe(true);
        expect(move('placeWorker', id)).not.toBe(INVALID_MOVE);
        expect([p.workers, p.robotWorkers, p.availableWorkers]).toEqual([after + 1, 1, available]);
    });

    it('旧対戦の未獲得のカードからだけ1体取れる', () => {
        const { G, p, move } = makeTestEnv();
        const claimed = building('gl_automaton', 'old-claimed');
        const unclaimed = building('gl_automaton', 'old-unclaimed');
        Object.assign(p, { buildings: [claimed, unclaimed], workers: 6, robotWorkers: 1 });
        expect(move('placeWorkerOnBuilding', claimed.card.uid)).toBe(INVALID_MOVE);
        expect(move('placeWorkerOnBuilding', unclaimed.card.uid)).not.toBe(INVALID_MOVE);
        unclaimed.workerPlaced = false;
        expect(p.robotWorkers).toBe(2);
        expect(canPlaceOwnedWorkplace(G, p, unclaimed)).toBe(false);
        expect(canPlaceOwnedWorkplace(G, p, claimed)).toBe(false);
    });

    it('旧対戦の重複獲得は別のカードの人形を取得済みにしない', () => {
        const { G, p, move } = makeTestEnv();
        const claimed = building('gl_automaton', 'old-claimed');
        const unclaimed = building('gl_automaton', 'old-unclaimed');
        Object.assign(p, { buildings: [claimed, unclaimed], workers: 5, robotWorkers: 3 });
        const oldLog = 'P1は機械人形を獲得し、即座に使用可能になった！';
        G.log.push({ text: oldLog, round: 2 }, { text: oldLog, round: 3 });
        expect(canPlaceOwnedWorkplace(G, p, claimed)).toBe(false);
        expect(move('placeWorkerOnBuilding', unclaimed.card.uid)).not.toBe(INVALID_MOVE);
        unclaimed.workerPlaced = false;
        expect(canPlaceOwnedWorkplace(G, p, unclaimed)).toBe(false);
        expect(p.robotWorkers).toBe(4);
    });
});

describe('r2 の開始順と順位', () => {
    it.each([0, 1, 2, 3])('開始席%dから手番順に5ドルから配る', seat => {
        const random = vi.spyOn(Math, 'random').mockReturnValue((seat + 0.5) / 4);
        try {
            for (const version of ['base', 'glory'] as const) {
                const { G } = makeTestEnv(version, 4);
                expect(G.startPlayer).toBe(seat);
                expect(Array.from({ length: 4 }, (_, i) => G.players[(seat + i) % 4].money)).toEqual([5, 6, 7, 8]);
            }
        } finally {
            random.mockRestore();
        }
    });

    it('30点で3人が並んだ場合は開始席から時計回り、得点差があれば高得点が先', () => {
        const { G } = makeTestEnv('glory', 4);
        G.startPlayer = 2;
        [30, 30, 30, 10].forEach((money, i) => { G.players[i].money = money; });
        expect(calculateScores(G).map(s => s.playerIndex)).toEqual([2, 0, 1, 3]);
    });

    it.each(['base', 'glory'] as const)('%s の最終ラウンドで採石場が動かした開始マーカーを使う', version => {
        const { G, ctx, move } = makeTestEnv(version);
        G.round = 9;
        G.startPlayer = 0;
        ctx.currentPlayer = '1';
        Object.values(G.players).forEach(p => Object.assign(p, { money: 20, hand: [], availableWorkers: 1 }));
        expect(move('placeWorker', 'quarry')).not.toBe(INVALID_MOVE);
        expect(G.startPlayer).toBe(1);
        expect(ctx.currentPlayer).toBe('0');
        expect(move('placeWorker', 'mine')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('gameEnd');
        expect(G.finalScores?.map(s => [s.playerIndex, s.score])).toEqual([[1, 10], [0, 10]]);
    });
});

it('CPUは開拓民でコストを払えない農場も無料で選び、その選択を確定する', () => {
    const { G, p, move } = makeTestEnv('base');
    p.hand = cards(1, 'farm', 'large_farm');
    p.buildings = [building('pioneer')];
    move('placeWorkerOnBuilding', 'pioneer');
    expect(decideCPUMove(G, '0', 'heuristic')).toEqual({ moveName: 'selectBuildCard', args: [0] });
    move('selectBuildCard', 0);
    expect(decideCPUMove(G, '0', 'heuristic')).toEqual({ moveName: 'confirmBuildSelection', args: [] });
    move('confirmBuildSelection');
    expect(p.buildings.map(b => b.card.defId)).toEqual(['pioneer', 'large_farm']);
});
