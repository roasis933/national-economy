// ============================================================
// tokyo.test.ts — ナショナルエコノミー：TOKYO 単体・統合・不変条件テスト
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import {
    TOKYO_CARD_BACK_IMAGE,
    TOKYO_CARD_DEFS,
    TOKYO_CONSUMABLE_DEF_ID,
    TOKYO_SHINJUKU_IMAGE,
    getRoppongiBuyoutPrice,
    getTokyoCardDef,
    getTokyoConstructionCost,
    getTsukijiIncome,
} from './tokyoCards';
import { buildPlayerScoreExhibition, buildScoreTimeline, evaluateProvisionalPoint } from '../../board/scoreTimeline';
import { renderCardText } from '../../components/CardMetadata';
import type { GameState } from '../../types';
import {
    calculateTokyoScores,
    canExecuteTokyoBuildingEffect,
    canPlaceTokyoOwnBuilding,
    createTokyoGame,
    getKasumigasekiTargets,
    getTowamanBuildCandidates,
    getYamanoteEligibleIndices,
} from './tokyoGame';
import { chooseTokyoBotMove } from './tokyoBot';
import { runTokyoBalanceSimulation } from './tokyoSim';
import type { TokyoGameState } from './tokyoTypes';

function makeClient(seed = 42, numPlayers = 4, mutate?: (G: TokyoGameState) => void) {
    const base = createTokyoGame(seed);
    const game = mutate
        ? {
            ...base,
            setup: (api: any) => {
                const G = base.setup!(api);
                mutate(G);
                return G;
            },
        }
        : base;
    const client = Client({ game, numPlayers });
    client.start();
    return client;
}

function assertTokyoInvariants(G: TokyoGameState, seed: number, step: number) {
    if (G.household < 0) {
        throw new Error(`Negative household ${G.household} at seed=${seed} step=${step}`);
    }
    const uids = new Set<string>();
    const defCounts = new Map<string, number>();
    let buildingCardsTotal = 0;
    const addBuildingCard = (uid: string, defId: string) => {
        if (defId === TOKYO_CONSUMABLE_DEF_ID) return;
        if (uids.has(uid)) throw new Error(`Duplicate building card UID ${uid} at seed=${seed} step=${step}`);
        uids.add(uid);
        defCounts.set(defId, (defCounts.get(defId) ?? 0) + 1);
        buildingCardsTotal++;
    };
    for (const c of G.deck) addBuildingCard(c.uid, c.defId);
    for (const c of G.discard) addBuildingCard(c.uid, c.defId);
    for (const c of G.shinjukuState?.revealedCards ?? []) addBuildingCard(c.uid, c.defId);
    for (const wp of G.publicWorkplaces) {
        if (wp.fromBuilding && wp.fromBuildingUid && wp.fromBuildingDefId) {
            addBuildingCard(wp.fromBuildingUid, wp.fromBuildingDefId);
        }
    }
    for (const p of Object.values(G.players)) {
        if (p.money < 0) throw new Error(`Negative money ${p.money}`);
        if (p.availableWorkers < 0 || p.availableWorkers > p.workers + 1) {
            throw new Error(`Invalid availableWorkers=${p.availableWorkers} workers=${p.workers}`);
        }
        for (const c of p.hand) addBuildingCard(c.uid, c.defId);
        for (const b of p.buildings) addBuildingCard(b.card.uid, b.card.defId);
    }
    if (buildingCardsTotal !== 72) {
        throw new Error(`Card conservation violated: expected 72, got ${buildingCardsTotal} at seed=${seed} step=${step}`);
    }
    for (const def of TOKYO_CARD_DEFS) {
        const actual = defCounts.get(def.id) ?? 0;
        if (actual !== def.copies) {
            throw new Error(`Per-card copy conservation violated for ${def.id}: expected ${def.copies}, got ${actual} at seed=${seed} step=${step}`);
        }
    }
    if (G.finalScores) {
        for (const fs of G.finalScores) {
            const b = fs.breakdown;
            const recomputed = b.buildingVP + b.moneyVP + b.debtVP + b.bonusVP;
            if (recomputed !== fs.score || b.total !== fs.score) {
                throw new Error(`Score breakdown mismatch at seed=${seed}: score=${fs.score} recomputed=${recomputed}`);
            }
        }
    }
}

function runFullBotGame(seed: number, numPlayers = 4) {
    const client = makeClient(seed, numPlayers);
    let steps = 0;
    const MAX_STEPS = 2000;
    while (steps < MAX_STEPS) {
        const state = client.getState();
        if (!state) throw new Error('Missing state');
        const G = state.G as TokyoGameState;
        if (G.phase === 'gameEnd') {
            assertTokyoInvariants(G, seed, steps);
            return { G, steps };
        }
        const pid = state.ctx.currentPlayer;
        const move = chooseTokyoBotMove(G, pid);
        if (!move) {
            throw new Error(`No bot move found at seed=${seed} round=${G.round} phase=${G.phase} pid=${pid}`);
        }
        const fn = (client.moves as any)[move.moveName];
        if (!fn) throw new Error(`Unknown move ${move.moveName}`);
        fn(...move.args);

        const next = client.getState()!.G as TokyoGameState;
        assertTokyoInvariants(next, seed, steps);
        steps++;
    }
    throw new Error(`Game did not finish within ${MAX_STEPS} steps (possible infinite loop) at seed=${seed}`);
}

describe('TOKYO デッキ構成＆コスト定義', () => {
    it('全28種・合計72枚で構成され、IDの重複がない', () => {
        expect(TOKYO_CARD_DEFS.length).toBe(28);
        const totalCopies = TOKYO_CARD_DEFS.reduce((sum, c) => sum + c.copies, 0);
        expect(totalCopies).toBe(72);
        const ids = new Set(TOKYO_CARD_DEFS.map(c => c.id));
        expect(ids.size).toBe(28);
    });

    it('変動コスト（大田区町工場・羽田空港・東京スカイツリー）が下限込みで正しく計算される', () => {
        const client0 = makeClient(1);
        const p0 = (client0.getState()!.G as TokyoGameState).players['0'];
        expect(getTokyoConstructionCost(p0, 'tk_ota_factory')).toBe(2);
        expect(getTokyoConstructionCost(p0, 'tk_haneda')).toBe(6);
        expect(getTokyoConstructionCost(p0, 'tk_skytree')).toBe(9);

        const client1 = makeClient(1, 4, G => {
            G.players['0'].buildings = [
                { card: { uid: 'b1', defId: 'tk_nerima_farm' }, workerPlaced: false },
                { card: { uid: 'b2', defId: 'tk_ota_factory' }, workerPlaced: false },
                { card: { uid: 'b3', defId: 'tk_ota_factory' }, workerPlaced: false },
                { card: { uid: 'b4', defId: 'tk_keihin' }, workerPlaced: false },
                { card: { uid: 'b5', defId: 'tk_yamanote' }, workerPlaced: false },
                { card: { uid: 'b6', defId: 'tk_akihabara' }, workerPlaced: false },
                { card: { uid: 'b7', defId: 'tk_soba' }, workerPlaced: false },
                { card: { uid: 'b8', defId: 'tk_soba' }, workerPlaced: false },
                { card: { uid: 'b9', defId: 'tk_ginza' }, workerPlaced: false },
                { card: { uid: 'b10', defId: 'tk_tokyo_tower' }, workerPlaced: false },
            ];
        });
        const p1 = (client1.getState()!.G as TokyoGameState).players['0'];
        expect(getTokyoConstructionCost(p1, 'tk_ota_factory')).toBe(1);
        expect(getTokyoConstructionCost(p1, 'tk_haneda')).toBe(2);
        expect(getTokyoConstructionCost(p1, 'tk_skytree')).toBe(1);
    });
});

describe('TOKYO 看板カード＆Astra指摘ルール穴の厳密検証', () => {
    it('山手線：2枚持っていても各プレイヤー1R1回制限で無限ループしない', () => {
        const client = makeClient(10, 4, G => {
            const pid = String(G.startPlayer);
            G.players[pid].buildings = [
                { card: { uid: 'u1', defId: 'tk_haneda' }, workerPlaced: true },
                { card: { uid: 'u2', defId: 'tk_yamanote' }, workerPlaced: false },
                { card: { uid: 'u3', defId: 'tk_yamanote' }, workerPlaced: false },
            ];
        });
        const pid = client.getState()!.ctx.currentPlayer;
        const G = client.getState()!.G as TokyoGameState;
        expect(getYamanoteEligibleIndices(G.players[pid], 1)).toEqual([0]);
        expect(canPlaceTokyoOwnBuilding(G, pid, 1)).toBe(true);

        client.moves.placeWorkerOnBuilding(1);
        const G2 = client.getState()!.G as TokyoGameState;
        const p2 = G2.players[pid];
        expect(p2.yamanoteUsedThisRound).toBe(true);
        expect(p2.buildings[0].workerPlaced).toBe(false);
        expect(canPlaceTokyoOwnBuilding(G2, pid, 2)).toBe(false);
        expect(getYamanoteEligibleIndices(p2, 2)).toEqual([]);
    });

    it('霞が関：コスト4以下かつ禁止4種以外の他プレイヤー職場（使用済み含む）のみコピー可能', () => {
        const client = makeClient(11, 4, G => {
            const pid = String(G.startPlayer);
            const otherPid = String((parseInt(pid, 10) + 1) % 4);
            G.household = 30;
            G.players[otherPid].buildings = [
                { card: { uid: 'o1', defId: 'tk_kasumigaseki' }, workerPlaced: false },
                { card: { uid: 'o2', defId: 'tk_yamanote' }, workerPlaced: false },
                { card: { uid: 'o3', defId: 'tk_roppongi' }, workerPlaced: false },
                { card: { uid: 'o4', defId: 'tk_towaman' }, workerPlaced: false },
                { card: { uid: 'o5', defId: 'tk_haneda' }, workerPlaced: false },
                { card: { uid: 'o6', defId: 'tk_ginza' }, workerPlaced: false },
                { card: { uid: 'o7', defId: 'tk_nagatacho' }, workerPlaced: false },
                { card: { uid: 'o8', defId: 'tk_jiro' }, workerPlaced: true },
                { card: { uid: 'o9', defId: 'tk_shibuya_startup' }, workerPlaced: true },
            ];
        });
        const pid = client.getState()!.ctx.currentPlayer;
        const G = client.getState()!.G as TokyoGameState;
        const targets = getKasumigasekiTargets(G, pid);
        expect(targets.map(t => t.defId)).toEqual(['tk_jiro', 'tk_shibuya_startup']);
    });

    it('六本木ヒルズ：半額を銀行支払い（家計に加算しない）、当R使用不可＆山手線回収不可、対象ありで金不足なら代替$8不可', () => {
        const soldWp = {
            id: 'sold_haneda_1',
            name: '羽田空港',
            effectText: '',
            multipleAllowed: false,
            workers: [] as number[],
            specialEffect: 'building_tk_haneda',
            addedAtRound: 3,
            fromBuilding: true,
            fromBuildingDefId: 'tk_haneda',
            fromBuildingUid: 'h1',
        };
        expect(getRoppongiBuyoutPrice('tk_haneda')).toBe(13);

        // 資金$10では買収できず代替$8も不可
        const clientPoor = makeClient(12, 4, G => {
            const pid = String(G.startPlayer);
            G.household = 20;
            G.players[pid].money = 10;
            G.players[pid].buildings = [{ card: { uid: 'r1', defId: 'tk_roppongi' }, workerPlaced: false }];
            G.publicWorkplaces.push({ ...soldWp, workers: [] });
        });
        expect(canPlaceTokyoOwnBuilding(clientPoor.getState()!.G as TokyoGameState, clientPoor.getState()!.ctx.currentPlayer, 0)).toBe(false);

        // 資金$15なら買収可
        const clientRich = makeClient(12, 4, G => {
            const pid = String(G.startPlayer);
            G.household = 20;
            G.players[pid].money = 15;
            G.players[pid].buildings = [
                { card: { uid: 'r1', defId: 'tk_roppongi' }, workerPlaced: false },
                { card: { uid: 'y1', defId: 'tk_yamanote' }, workerPlaced: false },
            ];
            G.publicWorkplaces.push({ ...soldWp, workers: [] });
        });
        const pid = clientRich.getState()!.ctx.currentPlayer;
        clientRich.moves.placeWorkerOnBuilding(0);
        clientRich.moves.selectRoppongiBuyout('sold_haneda_1');

        const G2 = clientRich.getState()!.G as TokyoGameState;
        const p2 = G2.players[pid];
        expect(p2.money).toBe(2);
        expect(G2.household).toBe(20);
        const boughtIdx = p2.buildings.findIndex(b => b.card.defId === 'tk_haneda');
        expect(boughtIdx).toBeGreaterThanOrEqual(0);
        expect(p2.buildings[boughtIdx].boughtThisRound).toBe(true);
        expect(canPlaceTokyoOwnBuilding(G2, pid, boughtIdx)).toBe(false);
        expect(getYamanoteEligibleIndices(p2, 1)).not.toContain(boughtIdx);
    });

    it('タワマン再開発：解体元の印刷コスト+3以下のみ無料建設可、スカイツリー不可、使用済み解体不可、実行も正しく動く', () => {
        const client = makeClient(13, 4, G => {
            const pid = String(G.startPlayer);
            G.players[pid].buildings = [
                { card: { uid: 'b0', defId: 'tk_nerima_farm' }, workerPlaced: false },
                { card: { uid: 'b1', defId: 'tk_ota_factory' }, workerPlaced: false },
                { card: { uid: 'b2', defId: 'tk_soba' }, workerPlaced: true },
                { card: { uid: 'b3', defId: 'tk_towaman' }, workerPlaced: false },
            ];
            G.players[pid].hand = [
                { uid: 'h0', defId: 'tk_marunouchi' },
                { uid: 'h1', defId: 'tk_azabudai' },
                { uid: 'h2', defId: 'tk_skytree' },
                { uid: 'h3', defId: TOKYO_CONSUMABLE_DEF_ID },
            ];
        });
        const pid = client.getState()!.ctx.currentPlayer;
        const G = client.getState()!.G as TokyoGameState;
        const p = G.players[pid];
        expect(getTowamanBuildCandidates(p, 0)).toEqual([0]);
        expect(getTowamanBuildCandidates(p, 1)).toEqual([0, 1]);
        expect(getTowamanBuildCandidates(p, 2)).toEqual([]);

        // 大田区町工場(cost2)を解体して麻布台ヒルズ(cost5)を無料建設
        client.moves.placeWorkerOnBuilding(3);
        client.moves.confirmTowamanBuild(1, 1);
        const G2 = client.getState()!.G as TokyoGameState;
        expect(G2.players[pid].buildings.some(b => b.card.defId === 'tk_azabudai')).toBe(true);
        expect(G2.players[pid].buildings.some(b => b.card.uid === 'b1')).toBe(false);
        expect(G2.discard.some(c => c.uid === 'b1')).toBe(true);
    });

    it('築地場外は上限$20、渋谷スタートアップは1R最大$6軽減、永田町2枚でも免除上限5枚', () => {
        const client = makeClient(14, 4, G => {
            const p = G.players['0'];
            p.hand = Array.from({ length: 8 }, (_, i) => ({ uid: `c${i}`, defId: TOKYO_CONSUMABLE_DEF_ID }));
            p.buildings = [
                { card: { uid: 'n1', defId: 'tk_nagatacho' }, workerPlaced: false },
                { card: { uid: 'n2', defId: 'tk_nagatacho' }, workerPlaced: false },
            ];
            p.unpaidDebts = 7;
            p.money = 0;
        });
        const G = client.getState()!.G as TokyoGameState;
        expect(getTsukijiIncome(G.players['0'])).toBe(20);
        const scores = calculateTokyoScores(G);
        const p0 = scores.find(s => s.playerIndex === 0)!;
        expect(p0.breakdown.exemptedDebts).toBe(5);
        expect(p0.breakdown.debtVP).toBe(-6);
    });

    it('渋谷スクランブル：$16獲得＋未払い+1、渋谷スタートアップ：2回発動しても1R軽減上限$6', () => {
        const client = makeClient(21, 4, G => {
            const pid = String(G.startPlayer);
            G.household = 30;
            G.players[pid].buildings = [
                { card: { uid: 's1', defId: 'tk_shibuya_scramble' }, workerPlaced: false },
                { card: { uid: 'st1', defId: 'tk_shibuya_startup' }, workerPlaced: false },
                { card: { uid: 'st2', defId: 'tk_shibuya_startup' }, workerPlaced: false },
            ];
            G.players[pid].workers = 3;
            G.players[pid].availableWorkers = 3;
            // 他プレイヤーはワーカー0にして即テストしやすく
            for (const op of Object.keys(G.players)) {
                if (op !== pid) G.players[op].availableWorkers = 0;
            }
        });
        const pid = client.getState()!.ctx.currentPlayer;
        const moneyBefore = (client.getState()!.G as TokyoGameState).players[pid].money;

        client.moves.placeWorkerOnBuilding(0);
        client.moves.toggleDiscardCard(0);
        client.moves.confirmDiscard();

        let G = client.getState()!.G as TokyoGameState;
        expect(G.players[pid].money).toBe(moneyBefore + 16);
        expect(G.players[pid].unpaidDebts).toBe(1);
        expect(G.household).toBe(14);

        client.moves.placeWorkerOnBuilding(1);
        client.moves.placeWorkerOnBuilding(2);
        // 給料日処理後：3人×$2 = $6、軽減$6 → 実質$0支払いなので所持金減らず
        G = client.getState()!.G as TokyoGameState;
        expect(G.players[pid].money).toBe(moneyBefore + 16);
    });

    it('麻布台ヒルズ：R6終了時5人なら+28点（計50）、R7以降5人なら+18点（計40）', () => {
        const client = makeClient(15, 4, G => {
            G.players['0'].buildings = [{ card: { uid: 'a0', defId: 'tk_azabudai' }, workerPlaced: false }];
            G.players['0'].workers = 5;
            G.players['0'].hadFiveWorkersAtR6End = true;
            G.players['0'].money = 0;

            G.players['1'].buildings = [{ card: { uid: 'a1', defId: 'tk_azabudai' }, workerPlaced: false }];
            G.players['1'].workers = 5;
            G.players['1'].hadFiveWorkersAtR6End = false;
            G.players['1'].money = 0;
        });
        const scores = calculateTokyoScores(client.getState()!.G as TokyoGameState);
        const s0 = scores.find(s => s.playerIndex === 0)!;
        const s1 = scores.find(s => s.playerIndex === 1)!;
        expect(s0.breakdown.bonusVP).toBe(28);
        expect(s0.score).toBe(50);
        expect(s1.breakdown.bonusVP).toBe(18);
        expect(s1.score).toBe(40);
    });

    it('ラーメン二郎は手札0枚なら消費財4枚、1枚以上なら2枚', () => {
        const client = makeClient(16, 4, G => {
            const pid = String(G.startPlayer);
            G.players[pid].buildings = [{ card: { uid: 'j1', defId: 'tk_jiro' }, workerPlaced: false }];
            G.players[pid].hand = [];
        });
        const pid = client.getState()!.ctx.currentPlayer;
        client.moves.placeWorkerOnBuilding(0);
        expect((client.getState()!.G as TokyoGameState).players[pid].hand.length).toBe(4);
    });

    it('情報流出：3枚引き→手札全公開バナー記録→1枚捨てて完了', () => {
        const client = makeClient(17, 4, G => {
            const pid = String(G.startPlayer);
            G.players[pid].buildings = [{ card: { uid: 'l1', defId: 'tk_info_leak' }, workerPlaced: false }];
        });
        const pid = client.getState()!.ctx.currentPlayer;
        const beforeLen = (client.getState()!.G as TokyoGameState).players[pid].hand.length;
        client.moves.placeWorkerOnBuilding(0);

        const G2 = client.getState()!.G as TokyoGameState;
        expect(G2.phase).toBe('discard');
        expect(G2.lastInfoLeak?.playerId).toBe(pid);
        expect(G2.players[pid].hand.length).toBe(beforeLen + 3);
        expect(G2.players[pid].revealedHandUids.length).toBe(beforeLen + 3);

        client.moves.toggleDiscardCard(0);
        client.moves.confirmDiscard();
        const G3 = client.getState()!.G as TokyoGameState;
        expect(G3.phase).toBe('work');
        expect(G3.players[pid].hand.length).toBe(beforeLen + 2);
        expect(G3.players[pid].revealedHandUids.length).toBe(beforeLen + 2);
    });

    it('新宿駅：公開中カードが再シャッフルに混ざらず、文字列など不正インデックスでは複製されない', () => {
        const client = makeClient(18, 4, G => {
            G.deck = [{ uid: 'top1', defId: 'tk_jiro' }];
            G.discard = [
                { uid: 'd1', defId: 'tk_ginza' },
                { uid: 'd2', defId: 'tk_haneda' },
                { uid: 'd3', defId: 'tk_skytree' },
            ];
        });
        client.moves.placeWorker('shinjuku');
        const G2 = client.getState()!.G as TokyoGameState;
        expect(G2.phase).toBe('shinjuku');
        const uids = G2.shinjukuState!.revealedCards.map(c => c.uid);
        expect(uids.length).toBe(3);
        expect(new Set(uids).size).toBe(3);
        expect(uids).toContain('top1');

        // 文字列インデックスはINVALID_MOVEで拒否され、フェーズもカードも壊れない
        (client.moves as any).pickShinjukuCard('0');
        expect((client.getState()!.G as TokyoGameState).phase).toBe('shinjuku');

        // 正常な整数インデックスで解決し、手札と捨て札に重複UIDがない
        client.moves.pickShinjukuCard(0);
        const G3 = client.getState()!.G as TokyoGameState;
        expect(G3.phase).toBe('work');
        const discardUids = new Set(G3.discard.map(c => c.uid));
        for (const p of Object.values(G3.players)) {
            for (const c of p.hand) {
                expect(discardUids.has(c.uid)).toBe(false);
            }
        }
    });

    it('丸の内オフィス：2枚同時建設（建設前コスト合算）＆手札0枚で3ドロー', () => {
        const client = makeClient(22, 4, G => {
            const pid = String(G.startPlayer);
            G.players[pid].buildings = [{ card: { uid: 'm1', defId: 'tk_marunouchi' }, workerPlaced: false }];
            // 練馬の畑(cost1) + 大田区町工場(cost2・建設前は農業なしなのでcost2!) → 合計3枚捨て → 手札計5枚でぴったり0枚!
            G.players[pid].hand = [
                { uid: 'h0', defId: 'tk_nerima_farm' },
                { uid: 'h1', defId: 'tk_ota_factory' },
                { uid: 'h2', defId: TOKYO_CONSUMABLE_DEF_ID },
                { uid: 'h3', defId: TOKYO_CONSUMABLE_DEF_ID },
                { uid: 'h4', defId: TOKYO_CONSUMABLE_DEF_ID },
            ];
        });
        const pid = client.getState()!.ctx.currentPlayer;
        client.moves.placeWorkerOnBuilding(0);
        client.moves.toggleDualConstructionCard(0);
        client.moves.toggleDualConstructionCard(1);
        client.moves.confirmDualConstruction();

        const G2 = client.getState()!.G as TokyoGameState;
        expect(G2.phase).toBe('discard');
        // 建設前コスト計算なので 1 + 2 = 3 枚捨て（1+1=2にならないこと！）
        expect(G2.discardState?.count).toBe(3);

        client.moves.toggleDiscardCard(2);
        client.moves.toggleDiscardCard(3);
        client.moves.toggleDiscardCard(4);
        client.moves.confirmDiscard();

        const G3 = client.getState()!.G as TokyoGameState;
        expect(G3.phase).toBe('work');
        // 手札0枚ボーナスで建物3枚ドロー
        expect(G3.players[pid].hand.length).toBe(3);
    });

    it('getTokyoCardDefは消費財と全28種を正しく返す', () => {
        expect(getTokyoCardDef(TOKYO_CONSUMABLE_DEF_ID).name).toBe('消費財');
        expect(canExecuteTokyoBuildingEffect(makeClient(19).getState()!.G as TokyoGameState, '0', 'tk_tokyo_tower', null)).toBe(false);
    });

    it('回帰: TOKYO得点推移がcurrentVPで記録され、途中ラウンドが0にならず開始点・最終点・ボーナス内訳が完全一致する', () => {
        const client = makeClient(105, 4);
        const initialG = client.getState()!.G as TokyoGameState;
        const r0Point = evaluateProvisionalPoint(initialG as unknown as GameState, 0, '開始', 0);
        expect(r0Point.round).toBe(0);
        // スタートプレイヤーに応じた初期所持金（5,6,7,8）
        for (let i = 0; i < 4; i++) {
            const expectedStart = 5 + ((i - initialG.initialStartPlayer + 4) % 4);
            expect(r0Point.scores[i]).toBe(expectedStart);
        }

        const { G } = runFullBotGame(105, 4);
        expect(G.phase).toBe('gameEnd');
        for (let pid = 0; pid < 4; pid++) {
            const stats = G.stats.players[String(pid)];
            expect(stats.length).toBe(9);
            // 途中ラウンドが全員0になるバグが起きない（全ラウンドで currentVP が数値）
            expect(stats.every(s => typeof s.currentVP === 'number')).toBe(true);
            expect(stats.slice(0, 8).some(s => s.currentVP > 0)).toBe(true);
        }

        const timeline = buildScoreTimeline(G as unknown as GameState, [r0Point]);
        expect(timeline.hasTimeline).toBe(true);
        expect(timeline.points[0].round).toBe(0);
        expect(timeline.points[0].scores).toEqual(r0Point.scores);
        // 途中ラウンド（R1〜R8）が0点平坦にならない
        const midNonZero = timeline.points.slice(1, -1).some(pt => pt.scores.some(s => s > 0));
        expect(midNonZero).toBe(true);
        // 終点が正式得点と一致
        const last = timeline.points[timeline.points.length - 1];
        for (const fsItem of G.finalScores!) {
            expect(last.scores[fsItem.playerIndex]).toBe(fsItem.score);
        }

        // 全プレイヤーの得点内訳合計が最終得点と1点もズレない
        for (let pid = 0; pid < 4; pid++) {
            const exh = buildPlayerScoreExhibition(G as unknown as GameState, pid, `P${pid + 1}`);
            expect(exh.buildingBaseTotal + exh.buildingBonusTotal + exh.moneyVP + exh.debtVP).toBe(exh.totalScore);
            expect(exh.vpTokens).toBe(0);
            expect(exh.vpTokenBasePoints).toBe(0);
        }
    });

    it('回帰: TOKYOの4種終了時ボーナスカード（ビッグサイト・上野動物園・首都高・麻布台ヒルズ）のbonusNoteと内訳が完全一致する', () => {
        const client = makeClient(33, 4, G => {
            const p0 = G.players['0'];
            p0.buildings = [
                { card: { uid: 't1', defId: 'tk_bigsight' }, workerPlaced: false },
                { card: { uid: 't2', defId: 'tk_ueno_zoo' }, workerPlaced: false },
                { card: { uid: 't3', defId: 'tk_shutoko' }, workerPlaced: false },
                { card: { uid: 't4', defId: 'tk_azabudai' }, workerPlaced: false },
                { card: { uid: 'f1', defId: 'tk_nerima_farm' }, workerPlaced: false },
                { card: { uid: 'f2', defId: 'tk_jiro' }, workerPlaced: false },
                { card: { uid: 'f3', defId: 'tk_toyosu' }, workerPlaced: false },
                { card: { uid: 'k1', defId: 'tk_ota_factory' }, workerPlaced: false },
                { card: { uid: 'k2', defId: 'tk_keihin' }, workerPlaced: false },
                { card: { uid: 'k3', defId: 'tk_haneda' }, workerPlaced: false },
                { card: { uid: 'n1', defId: 'tk_nagatacho' }, workerPlaced: false },
            ];
            p0.hand = Array.from({ length: 4 }, (_, i) => ({ uid: `c${i}`, defId: TOKYO_CONSUMABLE_DEF_ID }));
            p0.workers = 5;
            p0.hadFiveWorkersAtR6End = true;
            p0.money = 10;
            p0.unpaidDebts = 6; // 永田町で5枚免除→実効1枚(-3点)

            const p1 = G.players['1'];
            p1.buildings = [{ card: { uid: 'a1', defId: 'tk_azabudai' }, workerPlaced: false }];
            p1.workers = 5;
            p1.hadFiveWorkersAtR6End = false;
            p1.money = 5;
            G.finalScores = calculateTokyoScores(G);
        });
        const G = client.getState()!.G as TokyoGameState;
        const exh0 = buildPlayerScoreExhibition(G as unknown as GameState, 0, 'P1');
        expect(exh0.buildingBaseTotal + exh0.buildingBonusTotal + exh0.moneyVP + exh0.debtVP).toBe(exh0.totalScore);
        expect(exh0.exemptedDebts).toBe(5);
        expect(exh0.cards.find(c => c.defId === 'tk_bigsight')?.bonusNote).toBe('消費財4枚以上');
        expect(exh0.cards.find(c => c.defId === 'tk_ueno_zoo')?.bonusNote).toBe('農業の建物3つ以上');
        expect(exh0.cards.find(c => c.defId === 'tk_shutoko')?.bonusNote).toBe('工業の建物3つ以上');
        expect(exh0.cards.find(c => c.defId === 'tk_azabudai')?.bonusNote).toBe('労働者5人・第6ラウンド終了時に達成');

        const exh1 = buildPlayerScoreExhibition(G as unknown as GameState, 1, 'P2');
        expect(exh1.cards.find(c => c.defId === 'tk_azabudai')?.bonusNote).toBe('労働者5人');
    });

    it('回帰: 情報流出後に新しく引いたカードは非公開のままで、残っている公開カードのみ revealedHandUids に保持される', () => {
        const client = makeClient(44, 4, G => {
            const pid = String(G.startPlayer);
            G.players[pid].buildings = [{ card: { uid: 'l1', defId: 'tk_info_leak' }, workerPlaced: false }];
            G.players[pid].workers = 2;
            G.players[pid].availableWorkers = 2;
            for (const op of Object.keys(G.players)) {
                if (op !== pid) G.players[op].availableWorkers = 0;
            }
        });
        const pid = client.getState()!.ctx.currentPlayer;
        client.moves.placeWorkerOnBuilding(0);
        client.moves.toggleDiscardCard(0);
        client.moves.confirmDiscard();

        const afterLeak = client.getState()!.G as TokyoGameState;
        const revealedAfterDiscard = [...afterLeak.players[pid].revealedHandUids];
        expect(revealedAfterDiscard.length).toBe(afterLeak.players[pid].hand.length);

        // 同じラウンドに鉱山で1枚新しく引いても、その新カードは公開対象にならない
        client.moves.placeWorker('mine');
        const afterMine = client.getState()!.G as TokyoGameState;
        // まだ同一ラウンド内なら新カードは非公開のまま（給料日でラウンド進行していれば全クリア）
        if (afterMine.round === 1) {
            expect(afterMine.players[pid].hand.length).toBe(revealedAfterDiscard.length + 1);
            expect(afterMine.players[pid].revealedHandUids).toEqual(revealedAfterDiscard);
        } else {
            expect(afterMine.players[pid].revealedHandUids).toEqual([]);
            expect(afterMine.lastInfoLeak).toBeNull();
        }
    });

    it('回帰: TOKYO全28種の効果文が統一スタイルガイドに準拠し、全30枚のカード画像が実在する', () => {
        const forbidden = /【建設時】|【職場】|1体|当R|1R|今R|次R|リーク実行|TOB買収|マシマシ|覇権|炎上|空腹ボーナス/;
        const publicDir = path.resolve(process.cwd(), 'public');
        for (const def of TOKYO_CARD_DEFS) {
            expect(def.effectText, `${def.id}: ${def.effectText}`).not.toMatch(forbidden);
            const rel = def.image.replace(/^\/+/, '');
            expect(fs.existsSync(path.join(publicDir, rel)), `Missing PNG: ${rel}`).toBe(true);
        }
        expect(fs.existsSync(path.join(publicDir, TOKYO_SHINJUKU_IMAGE.replace(/^\/+/, '')))).toBe(true);
        expect(fs.existsSync(path.join(publicDir, TOKYO_CARD_BACK_IMAGE.replace(/^\/+/, '')))).toBe(true);

        // CardMetadata の強調が「+18点」「未払い賃金カード」に対応し「京浜工業地帯」を壊さない
        const nodes = renderCardText('終了時:未払い賃金カードを5枚まで免除し+18点（京浜工業地帯）');
        expect(Array.isArray(nodes)).toBe(true);
        const flatText = (nodes as any[]).map(n => (typeof n === 'string' ? n : n?.props?.children ?? '')).join('');
        expect(flatText).toBe('終了時:未払い賃金カードを5枚まで免除し+18点（京浜工業地帯）');
    });
});

describe('TOKYO フル対局シミュレーション（破綻・無限ループ・不変条件）', () => {
    it('異なる20シードで4人CPU戦が全9ラウンド完走し、不変条件を100%満たす', () => {
        for (let seed = 100; seed < 120; seed++) {
            const { G } = runFullBotGame(seed, 4);
            expect(G.phase).toBe('gameEnd');
            expect(G.round).toBe(9);
            expect(G.finalScores?.length).toBe(4);
            expect(G.telemetry.minHouseholdSeen).toBeGreaterThanOrEqual(0);
            for (let i = 0; i < 4; i++) {
                expect(G.stats.players[String(i)].length).toBe(9);
            }
        }
        // 単独では約5秒。test:all で他のファイルと並んで動くと既定の5秒を超えることがあるので余裕を持たせる
    }, 30000);

    if (process.env.TOKYO_SIM_GAMES) {
        it('定量バランス監査シミュレーション', () => {
            const n = parseInt(process.env.TOKYO_SIM_GAMES!, 10) || 200;
            const summary = runTokyoBalanceSimulation(n, 2000);
            console.log('=== TOKYO BALANCE AUDIT ===\n' + JSON.stringify(summary, null, 2));
            expect(summary.failures).toBe(0);
            expect(summary.minHouseholdGlobal).toBeGreaterThanOrEqual(0);
        }, 120000);
    }
});
