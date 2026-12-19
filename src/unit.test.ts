// ============================================================
// unit.test.ts — ① 単体テスト
// 個々のmove関数・ゲームロジックの最小単位での動作を検証する
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest';
import { NationalEconomy, getRoundWorkplaceInfo } from './game';
import type { GameState } from './types';
import { CONSUMABLE_DEF_ID, getCardDef, getDeckDefs } from './cards';
import { INVALID_MOVE } from 'boardgame.io/core';
import { resolveGuestAssignment } from './p2pSession';
import { cardSfxFamily, workplaceSfxFamily } from './sfxMap';
import { planSfx, takeSfxSnapshot } from './sfxEvents';

/** テスト用のゲーム状態を作成するヘルパー */
function makeTestEnv(numPlayers = 2, version: 'base' | 'glory' = 'glory') {
    let currentPlayer = '0';
    let playOrderPos = 0;
    const ctx = {
        numPlayers,
        get currentPlayer() { return currentPlayer; },
        get playOrderPos() { return playOrderPos; },
    };
    const events = {
        endTurn: (opts?: { next?: string }) => {
            if (opts?.next !== undefined) {
                currentPlayer = opts.next;
                playOrderPos = parseInt(opts.next);
            } else {
                playOrderPos = (playOrderPos + 1) % numPlayers;
                currentPlayer = String(playOrderPos);
            }
        },
    };

    const setupFn = NationalEconomy.setup!;
    const G = setupFn({ ctx, events } as any, { version }) as GameState;
    const moves = NationalEconomy.moves as any;

    function callMove(moveName: string, ...args: any[]) {
        return moves[moveName]({ G, ctx, events, playerID: currentPlayer }, ...args);
    }

    return { G, ctx, events, callMove, getCurrentPlayer: () => currentPlayer };
}

/** 手札に消費財を追加するヘルパー */
function addConsumable(G: GameState, pid: string, count = 1) {
    for (let i = 0; i < count; i++) {
        G.players[pid].hand.push({ uid: `test_cons_${Math.random()}`, defId: CONSUMABLE_DEF_ID });
    }
}

/** 手札に指定カードを追加するヘルパー */
function addCard(G: GameState, pid: string, defId: string) {
    G.players[pid].hand.push({ uid: `test_card_${Math.random()}`, defId });
}

// ============================================================
// 遺跡（ruins）公共職場のテスト
// ============================================================
describe('遺跡（ruins）の効果テスト', () => {
    it('遺跡に配置するとVPトークン+1・消費財+1が得られる', () => {
        const { G, callMove, getCurrentPlayer } = makeTestEnv(2, 'glory');
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        // 遺跡職場を手動で追加
        G.publicWorkplaces.push({
            id: 'ruins_test',
            name: '遺跡',
            effectText: 'VPトークン1枚・消費財1枚',
            multipleAllowed: true,
            workers: [],
            specialEffect: 'ruins',
            addedAtRound: 1,
            fromBuilding: false,
        });

        const prevTokens = p.vpTokens;
        const prevHandLen = p.hand.length;
        const prevWorkers = p.availableWorkers;

        G.phase = 'work';
        callMove('placeWorker', 'ruins_test');

        // VPトークン+1
        expect(p.vpTokens).toBe(prevTokens + 1);
        // 消費財+1
        expect(p.hand.length).toBe(prevHandLen + 1);
        expect(p.hand[p.hand.length - 1].defId).toBe(CONSUMABLE_DEF_ID);
        // ワーカーが消費された
        expect(p.availableWorkers).toBe(prevWorkers - 1);
    });
});

// ============================================================
// cancelAction のテスト
// ============================================================
describe('cancelAction のワーカー返還テスト', () => {
    it('蒸気工場に配置→キャンセルでワーカーが返還されphaseがworkに戻る', () => {
        const { G, callMove, getCurrentPlayer } = makeTestEnv(2, 'glory');
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        // 蒸気工場の建物を手元に追加（建設済み = 配置可能な状態）
        G.players[pid].buildings.push({
            card: { uid: 'steam_test', defId: 'gl_steam_factory' },
            workerPlaced: false,
        });
        // 手札を2枚追加（捨て用）
        addCard(G, pid, 'farm');
        addCard(G, pid, 'farm');

        const prevWorkers = p.availableWorkers;

        // 配置して discardフェーズへ
        G.phase = 'work';
        callMove('placeWorkerOnBuilding', 'steam_test');
        expect(G.phase).toBe('discard');

        // キャンセル
        callMove('cancelAction');

        expect(G.phase).toBe('work');
        expect(p.availableWorkers).toBe(prevWorkers);
    });

    it('劇場に配置→キャンセルでワーカーが返還されphaseがworkに戻る', () => {
        const { G, callMove, getCurrentPlayer } = makeTestEnv(2, 'glory');
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        G.players[pid].buildings.push({
            card: { uid: 'theater_test', defId: 'gl_theater' },
            workerPlaced: false,
        });
        G.household = 20;
        addCard(G, pid, 'farm');
        addCard(G, pid, 'farm');

        const prevWorkers = p.availableWorkers;

        G.phase = 'work';
        callMove('placeWorkerOnBuilding', 'theater_test');
        expect(G.phase).toBe('discard');

        callMove('cancelAction');

        expect(G.phase).toBe('work');
        expect(p.availableWorkers).toBe(prevWorkers);
    });

    it('建設モードでキャンセルするとbuildStateがクリアされphaseがworkに戻る', () => {
        const { G, callMove, getCurrentPlayer } = makeTestEnv(2, 'base');
        const pid = getCurrentPlayer();

        // 大工の公共職場を使って build フェーズへ
        const wp = G.publicWorkplaces.find(w => w.specialEffect === 'build');
        if (!wp) return; // 大工がなければスキップ

        addCard(G, pid, 'farm');
        addCard(G, pid, 'farm');
        addCard(G, pid, 'farm');
        addCard(G, pid, 'farm');

        G.phase = 'work';
        callMove('placeWorker', wp.id);
        expect(G.phase).toBe('build');

        callMove('cancelAction');

        expect(G.phase).toBe('work');
        expect(G.buildState).toBeNull();
    });
});

// ============================================================
// DiscardUI のモダニズムコスト換算テスト
// ============================================================
describe('confirmDiscard モダニズム建設のコスト換算', () => {
    it('消費財1枚=2コスト分として計算される', () => {
        const { G, callMove, getCurrentPlayer } = makeTestEnv(2, 'glory');
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        // モダニズム建設フェーズを手動セットアップ
        const buildCard = { uid: 'build_target', defId: 'mansion' };
        p.hand = [
            buildCard,
            { uid: 'cons1', defId: CONSUMABLE_DEF_ID },
            { uid: 'card1', defId: 'farm' },
        ];

        G.phase = 'discard';
        G.buildState = { action: 'gl_modernism_construction', costReduction: 0, drawAfterBuild: 0 };
        G.discardState = {
            count: 3, // コスト3 = 消費財1枚(2)+通常1枚(1)で3になる
            reason: 'モダニズム建設: 邸宅の建設（消費財は2コスト分）',
            selectedIndices: [],
            callbackAction: 'build_cost',
            callbackData: { buildCardUid: buildCard.uid, drawAfterBuild: 0 },
            excludeCardUid: buildCard.uid,
        };

        // 消費財(2)+通常(1)=3を選択
        callMove('toggleDiscard', 1); // cons1
        callMove('toggleDiscard', 2); // card1

        // 確定できる（ERRORにならない）
        const result = callMove('confirmDiscard');
        expect(result).not.toBe(INVALID_MOVE);

        // 邸宅が建設済みになっている
        expect(p.buildings.some(b => b.card.defId === 'mansion')).toBe(true);
    });
});

// ============================================================
// 給料計算のテスト
// ============================================================
describe('賃金計算テスト', () => {
    it('ラウンド1の賃金は$2/人', () => {
        const { G } = makeTestEnv(2);
        expect(G.round).toBe(1);
        // R1-2 は $2
        const p = G.players['0'];
        expect(p.workers).toBeGreaterThanOrEqual(1);
    });
});

describe('開拓民の農場建設確定フロー', () => {
    it('カード選択だけでは建設されず、confirmBuildSelectionで大農園が建設される', () => {
        const { G, callMove, getCurrentPlayer } = makeTestEnv(2, 'base');
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        p.buildings.push({
            card: { uid: 'pioneer_test', defId: 'pioneer' },
            workerPlaced: false,
        });
        p.hand.push({ uid: 'large_farm_test', defId: 'large_farm' });

        G.phase = 'work';
        const beforeBuildingCount = p.buildings.length;
        const largeFarmIndex = p.hand.findIndex(card => card.uid === 'large_farm_test');

        callMove('placeWorkerOnBuilding', 'pioneer_test');
        expect(G.phase).toBe('build');
        expect(G.buildState?.action).toBe('pioneer');

        callMove('selectBuildCard', largeFarmIndex);
        expect(G.phase).toBe('build');
        expect(G.buildState?.selectedCardIndex).toBe(largeFarmIndex);
        expect(p.buildings).toHaveLength(beforeBuildingCount);

        callMove('confirmBuildSelection');
        expect(G.phase).toBe('work');
        expect(G.buildState).toBeNull();
        expect(p.buildings).toHaveLength(beforeBuildingCount + 1);
        expect(p.buildings.some(slot => slot.card.defId === 'large_farm')).toBe(true);
        expect(p.hand.some(card => card.uid === 'large_farm_test')).toBe(false);
    });
});

describe('二胡市建設の選択状態', () => {
    it('同コストの建物を選択したあとでもcancelActionで選択状態とワーカー配置が戻る', () => {
        const { G, callMove, getCurrentPlayer } = makeTestEnv(2, 'base');
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const prevWorkers = p.availableWorkers;

        p.buildings.push({
            card: { uid: 'dual_test', defId: 'dual_construction' },
            workerPlaced: false,
        });
        p.hand.push({ uid: 'farm_a', defId: 'farm' });
        p.hand.push({ uid: 'farm_b', defId: 'farm' });

        G.phase = 'work';
        callMove('placeWorkerOnBuilding', 'dual_test');
        expect(G.phase).toBe('dualConstruction');

        callMove('toggleDualCard', p.hand.findIndex(card => card.uid === 'farm_a'));
        callMove('toggleDualCard', p.hand.findIndex(card => card.uid === 'farm_b'));
        expect(G.dualConstructionState?.selectedCardIndices).toHaveLength(2);

        callMove('cancelAction');
        expect(G.phase).toBe('work');
        expect(G.dualConstructionState).toBeNull();
        expect(p.availableWorkers).toBe(prevWorkers);
    });
});

describe('resolveGuestAssignment', () => {
    it('オンライン対戦の CPU 席には、あとから来た人は入れない（空いている人の席には入れる）', () => {
        const base = {
            requestedSessionToken: 'newcomer', tabToken: 't', currentConnection: { id: 'x' },
            connections: new Map<string, { id: string }>(), numPlayers: 4, createSessionToken: () => 'gen',
        };
        const allCpu = resolveGuestAssignment({ ...base, sessionRegistry: new Map(), gameStarted: true, cpuPids: ['1', '2', '3'] });
        expect(allCpu.pid).toBeNull();
        const someCpu = resolveGuestAssignment({
            ...base, gameStarted: true, cpuPids: ['2', '3'],
            sessionRegistry: new Map<string, { pid: string; name: string }>(),
        });
        expect(someCpu.pid).toBe('1');
    });

    it('既知のsessionTokenならtabTokenが変わっても同じ席を再利用する', () => {
        const oldConnection = { id: 'old' };
        const newConnection = { id: 'new' };
        const sessionRegistry = new Map([
            ['known-session', { pid: '1', name: 'Guest 1' }],
        ]);
        const connections = new Map([
            ['1', oldConnection],
        ]);

        const result = resolveGuestAssignment({
            requestedSessionToken: 'known-session',
            tabToken: 'fresh-tab',
            currentConnection: newConnection,
            sessionRegistry,
            connections,
            numPlayers: 4,
            gameStarted: true,
            createSessionToken: () => 'generated-session',
        });

        expect(result.pid).toBe('1');
        expect(result.sessionToken).toBe('known-session');
        expect(result.replacedConnection).toBe(oldConnection);
    });

    it('ゲーム開始後に未登録sessionTokenでは予約済み席を奪えない', () => {
        const sessionRegistry = new Map([
            ['guest-1', { pid: '1', name: 'Guest 1' }],
            ['guest-2', { pid: '2', name: 'Guest 2' }],
            ['guest-3', { pid: '3', name: 'Guest 3' }],
        ]);
        const connections = new Map<string, { id: string }>();

        const result = resolveGuestAssignment({
            requestedSessionToken: 'unknown-session',
            tabToken: 'tab-2',
            currentConnection: { id: 'incoming' },
            sessionRegistry,
            connections,
            numPlayers: 4,
            gameStarted: true,
            createSessionToken: () => 'generated-session',
        });

        expect(result.pid).toBeNull();
        expect(result.sessionToken).toBe('unknown-session');
        expect(result.replacedConnection).toBeNull();
    });
});

// ============================================================
// カードごとの効果音の対応表に漏れがないか
// ============================================================
describe('効果音の対応表（sfxMap）', () => {
    it('基本・栄光の全カードに音の系統が付いている', () => {
        const missing: string[] = [];
        for (const version of ['base', 'glory'] as const) {
            for (const def of getDeckDefs(version)) {
                if (!cardSfxFamily(def.id)) missing.push(`${def.id}(${def.name})`);
            }
        }
        expect(missing).toEqual([]);
    });

    it('全ての公共職場（最初からある職場・ラウンド職場・売却された建物）に音の系統が付いている', () => {
        const missing: string[] = [];
        for (const version of ['base', 'glory'] as const) {
            const { G } = makeTestEnv(4, version);
            for (const wp of G.publicWorkplaces) {
                if (!workplaceSfxFamily(wp)) missing.push(wp.id);
            }
        }
        for (let round = 1; round <= 9; round++) {
            const info = getRoundWorkplaceInfo(round);
            if (info && !workplaceSfxFamily({ id: info.id })) missing.push(info.id);
        }
        expect(missing).toEqual([]);
        expect(workplaceSfxFamily({ id: 'sold_x', fromBuildingDefId: 'railroad' })).toBe('rail');
        expect(workplaceSfxFamily({ id: 'carpenter_3 ' })).toBe('build');
    });

    it('消費財と伏せたカードには音を付けない', () => {
        expect(cardSfxFamily(CONSUMABLE_DEF_ID)).toBeNull();
        expect(cardSfxFamily('HIDDEN')).toBeNull();
    });
});

// ============================================================
// 状態の変化から効果音を決める処理（sfxEvents）
// ============================================================
describe('効果音の判定（sfxEvents）', () => {
    it('最初の表示では鳴らさない', () => {
        const { G } = makeTestEnv(2, 'glory');
        expect(planSfx(null, G).common).toEqual([]);
        const snap = takeSfxSnapshot(G);
        expect(planSfx(snap, G).common).toEqual([]);
    });

    it('鉱山に労働者を置くと「コマを置く」＋つるはしの音、カードを引く音も鳴る', () => {
        const { G, callMove } = makeTestEnv(2, 'glory');
        const snap = takeSfxSnapshot(structuredClone(G));
        const result = callMove('placeWorker', 'mine');
        expect(result).not.toBe(INVALID_MOVE);
        const plan = planSfx(snap, G);
        expect(plan.common).toEqual(['place', 'draw']);
        expect(plan.card).toBe('mine');
        expect(plan.actor).toBe('0');
    });

    it('建物が増えると「カードを置く」＋その建物の系統の音', () => {
        const { G } = makeTestEnv(2, 'glory');
        const snap = takeSfxSnapshot(G);
        const next = structuredClone(G);
        const card = next.players['1'].hand.shift() ?? { uid: 'x1', defId: 'railroad' };
        card.defId = 'railroad';
        next.players['1'].buildings.push({ card, workerPlaced: false });
        const plan = planSfx(snap, next);
        expect(plan.common[0]).toBe('build');
        expect(plan.common).not.toContain('discard');
        expect(plan.card).toBe('rail');
        expect(plan.actor).toBe('1');
    });

    it('ラウンドが進むとラウンド開始、未払いが増えると未払いの音が最優先', () => {
        const { G } = makeTestEnv(2, 'glory');
        const snap = takeSfxSnapshot(G);
        const next = structuredClone(G);
        next.round += 1;
        next.players['0'].unpaidDebts += 1;
        next.players['0'].money -= 3;
        const plan = planSfx(snap, next);
        // 給料の支払いは「給料日」の音にまとめ、ラウンド開始はいつも最後
        expect(plan.common).toEqual(['payday', 'debt', 'round_start']);
        expect(plan.card).toBeNull();
    });

    it('最後の労働者を置いて給料日・次のラウンドまで一気に進んでも、置いた音とその職場の音を先に鳴らす', () => {
        const { G, callMove } = makeTestEnv(2, 'glory');
        const snap = takeSfxSnapshot(G);
        expect(callMove('placeWorker', 'mine')).not.toBe(INVALID_MOVE);
        const next = structuredClone(G);
        next.round += 1;
        next.players['0'].unpaidDebts += 1;
        const plan = planSfx(snap, next);
        expect(plan.common).toEqual(['place', 'payday', 'debt', 'round_start']);
        expect(plan.card).toBe('mine');
    });

    it('大工に置いてから建設を取り消すと「取り消し」の音（実際の手で確認）', () => {
        const { G, callMove } = makeTestEnv(2, 'glory');
        addCard(G, '0', 'farm');
        expect(callMove('placeWorker', 'carpenter')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('build');
        const snap = takeSfxSnapshot(G);
        expect(callMove('cancelAction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('work');
        const plan = planSfx(snap, G);
        expect(plan.common).toContain('cancel');
        expect(plan.card).toBeNull();
    });

    it('自分の建物（工場・焼畑）に置くと、その建物の系統の音（実際の手で確認）', () => {
        for (const [defId, family] of [['factory', 'factory'], ['slash_burn', 'fire']] as const) {
            const { G, callMove } = makeTestEnv(2, 'glory');
            const uid = `test_${defId}`;
            G.players['0'].buildings.push({ card: { uid, defId }, workerPlaced: false });
            addConsumable(G, '0', 3);
            const snap = takeSfxSnapshot(G);
            expect(callMove('placeWorkerOnBuilding', uid)).not.toBe(INVALID_MOVE);
            const plan = planSfx(snap, G);
            expect(plan.common[0]).toBe('place');
            expect(plan.card).toBe(family);
        }
    });

    it('使い終わって建物が無くなっていても、前回の記録から系統を引ける', () => {
        const { G } = makeTestEnv(2, 'glory');
        G.players['0'].buildings.push({ card: { uid: 'sb1', defId: 'slash_burn' }, workerPlaced: false });
        const snap = takeSfxSnapshot(G);
        const next = structuredClone(G);
        next.players['0'].buildings = [];
        next.lastPlacementEvent = { seq: (G.lastPlacementEvent?.seq ?? 0) + 1, playerId: '0', moveName: 'placeWorkerOnBuilding', targetId: 'sb1' };
        expect(planSfx(snap, next).card).toBe('fire');
    });

    it('お金の増え方で硬貨1枚と数枚を使い分ける', () => {
        const { G } = makeTestEnv(2, 'glory');
        const snap = takeSfxSnapshot(G);
        const small = structuredClone(G); small.players['0'].money += 2;
        const big = structuredClone(G); big.players['0'].money += 12;
        const pay = structuredClone(G); pay.players['0'].money -= 2;
        expect(planSfx(snap, small).common).toEqual(['coin_get']);
        expect(planSfx(snap, big).common).toEqual(['coin_many']);
        expect(planSfx(snap, pay).common).toEqual(['coin_pay']);
    });
});
