import { describe, it, expect } from 'vitest';
import { INVALID_MOVE } from 'boardgame.io/core';
import spec from '../docs/mecenat-card-spec.json';
import { NationalEconomy, calculateScores, canPlaceOnBuilding, getConstructionCost } from './game';
import { decideCPUMove, type AIDifficulty } from './bots';
import { CONSUMABLE_DEF_ID, getCardDef, getDeckDefs } from './cards';
import type { Card, GameState } from './types';

function makeMecenatEnv(numPlayers = 2, dealSeed = 12345) {
    let currentPlayer = '0';
    const ctx: any = {
        numPlayers,
        get currentPlayer() { return currentPlayer; },
        playOrder: Array.from({ length: numPlayers }, (_, i) => String(i)),
        playOrderPos: 0,
    };
    const events: any = {
        endTurn: (arg?: { next?: string }) => {
            if (arg?.next !== undefined) {
                currentPlayer = String(arg.next);
            } else {
                currentPlayer = String((parseInt(currentPlayer, 10) + 1) % numPlayers);
            }
            ctx.playOrderPos = parseInt(currentPlayer, 10);
        },
        setActivePlayers: () => {},
    };

    const G = (NationalEconomy.setup as any)({ ctx }, { version: 'mecenat', dealSeed }) as GameState;
    currentPlayer = String(G.startPlayer);
    ctx.playOrderPos = G.startPlayer;

    let seq = 9000;
    const mkCard = (defId: string): Card => ({ uid: `t_${seq++}`, defId });
    const mkCons = (): Card => mkCard(CONSUMABLE_DEF_ID);

    const callMove = (moveName: string, ...args: any[]) => {
        const moveFn = (NationalEconomy.moves as any)[moveName];
        if (!moveFn) throw new Error(`Unknown move: ${moveName}`);
        return moveFn({ G, ctx, events, playerID: currentPlayer }, ...args);
    };

    const addBuilding = (pid: string, defId: string) => {
        const card = mkCard(defId);
        G.players[pid].buildings.push({ card, workerPlaced: false });
        return card;
    };

    return {
        G,
        ctx,
        events,
        mkCard,
        mkCons,
        addBuilding,
        callMove,
        getCurrentPlayer: () => currentPlayer,
        setCurrentPlayer: (pid: string) => {
            currentPlayer = pid;
            ctx.playOrderPos = parseInt(pid, 10);
        },
    };
}

describe('メセナ仕様表（docs/mecenat-card-spec.json）準拠テスト', () => {
    it('全27種のカード定義が仕様表JSONと完全一致し、合計73枚である', () => {
        const defs = getDeckDefs('mecenat');
        expect(defs.length).toBe(27);
        expect(spec.cards.length).toBe(27);

        const totalCopies = defs.reduce((s, d) => s + d.copies, 0);
        expect(totalCopies).toBe(spec.totalCopies);
        expect(totalCopies).toBe(73);

        for (const sc of spec.cards) {
            const def = getCardDef(sc.id);
            expect(def.name).toBe(sc.name);
            expect(def.copies).toBe(sc.copies);
            expect(def.cost).toBe(sc.cost);
            expect(def.vp).toBe(sc.vp);
            expect(def.tags).toEqual(sc.tags);
            expect(def.unsellable).toBe(sc.unsellable);
            if (sc.variableCost) {
                expect(def.variableCostType).toBe(sc.variableCost.type);
            } else {
                expect(def.variableCostType).toBeUndefined();
            }
        }
    });

    it('初期セットアップ：初期公共職場に遺跡は無く、人数別の大工枚数・初期手札・初期資金が正しい', () => {
        for (const [n, expectedCarp] of [[2, 1], [3, 2], [4, 3]] as const) {
            const { G } = makeMecenatEnv(n, 77 + n);
            expect(G.version).toBe('mecenat');
            expect(G.publicWorkplaces.some(w => w.id === 'ruins')).toBe(false);
            expect(G.publicWorkplaces.some(w => w.id === 'quarry')).toBe(true);
            expect(G.publicWorkplaces.some(w => w.id === 'mine')).toBe(true);
            expect(G.publicWorkplaces.some(w => w.id === 'school')).toBe(true);
            const carps = G.publicWorkplaces.filter(w => w.specialEffect === 'build');
            expect(carps.length).toBe(expectedCarp);
            expect(G.deck.length).toBe(73 - n * 3);

            for (let i = 0; i < n; i++) {
                const p = G.players[String(i)];
                expect(p.hand.length).toBe(3);
                expect(p.workers).toBe(2);
                expect(p.availableWorkers).toBe(2);
                const expectedMoney = 5 + ((i - G.startPlayer + n) % n);
                expect(p.money).toBe(expectedMoney);
            }
        }
    });

    it('🔴売却不可（unsellable）の9種はすべて配置不可である', () => {
        const { G, getCurrentPlayer } = makeMecenatEnv(2);
        const p = G.players[getCurrentPlayer()];
        const unsellableSpec = spec.cards.filter(c => c.unsellable);
        expect(unsellableSpec.length).toBe(9);
        for (const sc of unsellableSpec) {
            expect(sc.placeable).toBe(false);
            expect(canPlaceOnBuilding(G, p, sc.id)).toBe(false);
        }
    });
});

describe('メセナ 変動建設コスト', () => {
    it('食品工場：農業建物1つ以上でコスト-1（2つ以上でも-1、旧市街も農業扱い）', () => {
        const { G, addBuilding, getCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        expect(getConstructionCost(p, 'mc_food_factory', 0)).toBe(2);
        addBuilding(pid, 'mc_old_town');
        expect(getConstructionCost(p, 'mc_food_factory', 0)).toBe(1);
        addBuilding(pid, 'mc_potato_field');
        expect(getConstructionCost(p, 'mc_food_factory', 0)).toBe(1);
    });

    it('工業団地：工業建物1つにつきコスト-1（最小0、旧市街も工業扱い）', () => {
        const { G, addBuilding, getCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        expect(getConstructionCost(p, 'mc_industrial_park', 0)).toBe(5);
        addBuilding(pid, 'mc_old_town');
        addBuilding(pid, 'mc_ironworks');
        expect(getConstructionCost(p, 'mc_industrial_park', 0)).toBe(3);
        addBuilding(pid, 'mc_food_factory');
        addBuilding(pid, 'mc_shipyard');
        addBuilding(pid, 'mc_petrochemical_complex');
        addBuilding(pid, 'mc_ironworks');
        expect(getConstructionCost(p, 'mc_industrial_park', 0)).toBe(0);
    });

    it('大聖堂：勝利点カード5枚以上でコスト-4（4枚以下は10、建設時に消費しない）', () => {
        const { G, mkCard, mkCons, callMove, getCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        p.vpTokens = 4;
        expect(getConstructionCost(p, 'mc_cathedral', 0)).toBe(10);
        p.vpTokens = 5;
        expect(getConstructionCost(p, 'mc_cathedral', 0)).toBe(6);

        p.hand = [mkCard('mc_cathedral'), mkCons(), mkCons(), mkCons(), mkCons(), mkCons(), mkCons()];
        expect(callMove('placeWorker', 'carpenter')).not.toBe(INVALID_MOVE);
        expect(callMove('selectBuildCard', 0)).not.toBe(INVALID_MOVE);
        expect(G.discardState?.count).toBe(6);
        for (let i = 1; i <= 6; i++) callMove('toggleDiscard', i);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.buildings.some(b => b.card.defId === 'mc_cathedral')).toBe(true);
        expect(p.vpTokens).toBe(5);
    });
});

describe('メセナ 各職場カードの配置条件と効果', () => {
    it('芋畑：手札3枚以上不可、0→3枚、1→2枚、2→1枚の消費財を引く', () => {
        const { G, mkCons, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const b = addBuilding(pid, 'mc_potato_field');

        p.hand = [mkCons(), mkCons(), mkCons()];
        expect(canPlaceOnBuilding(G, p, 'mc_potato_field')).toBe(false);
        expect(callMove('placeWorkerOnBuilding', b.uid)).toBe(INVALID_MOVE);

        p.hand = [mkCons()];
        expect(callMove('placeWorkerOnBuilding', b.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(3);

        // 0枚ケース
        setCurrentPlayer(pid);
        const b2 = addBuilding(pid, 'mc_potato_field');
        p.availableWorkers = 2;
        p.hand = [];
        expect(callMove('placeWorkerOnBuilding', b2.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(3);
    });

    it('食堂・遊園地：手札・家計条件と捨て札→家計獲得、キャンセル時のワーカー回収', () => {
        const { G, mkCons, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const cafe = addBuilding(pid, 'mc_cafeteria');
        const park = addBuilding(pid, 'mc_amusement_park');

        p.money = 0;
        p.hand = [mkCons()];
        G.household = 7;
        expect(canPlaceOnBuilding(G, p, 'mc_cafeteria')).toBe(false);
        G.household = 8;
        expect(callMove('placeWorkerOnBuilding', cafe.uid)).not.toBe(INVALID_MOVE);
        // キャンセル確認
        expect(callMove('cancelAction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('work');
        expect(p.availableWorkers).toBe(2);
        // 再配置して確定
        expect(callMove('placeWorkerOnBuilding', cafe.uid)).not.toBe(INVALID_MOVE);
        callMove('toggleDiscard', 0);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.money).toBe(8);
        expect(G.household).toBe(0);

        // 遊園地
        setCurrentPlayer(pid);
        p.availableWorkers = 2;
        p.hand = [mkCons(), mkCons()];
        G.household = 24;
        expect(canPlaceOnBuilding(G, p, 'mc_amusement_park')).toBe(false);
        G.household = 25;
        expect(callMove('placeWorkerOnBuilding', park.uid)).not.toBe(INVALID_MOVE);
        callMove('toggleDiscard', 0);
        callMove('toggleDiscard', 1);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.money).toBe(33);
        expect(G.household).toBe(0);
    });

    it('鉄工所：現在ラウンドで本人の労働者が鉱山に配置されているときのみ使用可', () => {
        const { G, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const otherPid = pid === '0' ? '1' : '0';
        const p = G.players[pid];
        const iw = addBuilding(pid, 'mc_ironworks');

        expect(canPlaceOnBuilding(G, p, 'mc_ironworks')).toBe(false);

        // 他プレイヤーが鉱山に入っても不可
        setCurrentPlayer(otherPid);
        expect(callMove('placeWorker', 'mine')).not.toBe(INVALID_MOVE);
        setCurrentPlayer(pid);
        expect(canPlaceOnBuilding(G, p, 'mc_ironworks')).toBe(false);

        // 本人が鉱山に入ると使用可能になり建物2枚引く
        expect(callMove('placeWorker', 'mine')).not.toBe(INVALID_MOVE);
        setCurrentPlayer(pid);
        p.availableWorkers = 1;
        const handBefore = p.hand.length;
        expect(canPlaceOnBuilding(G, p, 'mc_ironworks')).toBe(true);
        expect(callMove('placeWorkerOnBuilding', iw.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(handBefore + 2);
    });

    it('宮大工：建設後に勝利点カード+1（大聖堂のコスト軽減は建設前VP5が必要、コスト0建設時も+1）', () => {
        const { G, mkCard, mkCons, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const sc1 = addBuilding(pid, 'mc_shrine_carpenter');

        // VP4では大聖堂は10コスト（6枚しか捨てられないため宮大工自体配置不可）
        p.vpTokens = 4;
        p.hand = [mkCard('mc_cathedral'), mkCons(), mkCons(), mkCons(), mkCons(), mkCons(), mkCons()];
        expect(canPlaceOnBuilding(G, p, 'mc_shrine_carpenter')).toBe(false);
        expect(callMove('placeWorkerOnBuilding', sc1.uid)).toBe(INVALID_MOVE);

        // VP5なら大聖堂コスト6で建設でき、建設後VP6になる
        p.vpTokens = 5;
        expect(callMove('placeWorkerOnBuilding', sc1.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('selectBuildCard', 0)).not.toBe(INVALID_MOVE);
        for (let i = 1; i <= 6; i++) callMove('toggleDiscard', i);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.buildings.some(b => b.card.defId === 'mc_cathedral')).toBe(true);
        expect(p.vpTokens).toBe(6);

        // コスト0建設（工業5件所有で工業団地コスト0）でもVP+1されること
        setCurrentPlayer(pid);
        p.availableWorkers = 2;
        for (let i = 0; i < 5; i++) addBuilding(pid, 'mc_ironworks');
        const sc2 = addBuilding(pid, 'mc_shrine_carpenter');
        p.hand = [mkCard('mc_industrial_park')];
        expect(callMove('placeWorkerOnBuilding', sc2.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('selectBuildCard', 0)).not.toBe(INVALID_MOVE);
        expect(p.vpTokens).toBe(7);
    });

    it('建築会社：🔴(unsellable)のみ建設可・対象変動コスト適用・建設後に建物2枚ドロー', () => {
        const { G, mkCard, mkCons, addBuilding, callMove, getCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const firm = addBuilding(pid, 'mc_architecture_firm');

        // 非🔴カードのみでは配置不可
        p.hand = [mkCard('mc_potato_field'), mkCons(), mkCons()];
        expect(canPlaceOnBuilding(G, p, 'mc_architecture_firm')).toBe(false);

        // 大聖堂（VP5→コスト6）＋6枚消費財（建設後2枚ドローは支払いに充当不可）
        p.vpTokens = 5;
        p.hand = [mkCard('mc_cathedral'), mkCons(), mkCons(), mkCons(), mkCons(), mkCons()]; // 5枚しか無いので不可
        expect(canPlaceOnBuilding(G, p, 'mc_architecture_firm')).toBe(false);

        p.hand.push(mkCons()); // 6枚揃ったので可
        expect(canPlaceOnBuilding(G, p, 'mc_architecture_firm')).toBe(true);
        expect(callMove('placeWorkerOnBuilding', firm.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('selectBuildCard', 0)).not.toBe(INVALID_MOVE);
        for (let i = 1; i <= 6; i++) callMove('toggleDiscard', i);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.buildings.some(b => b.card.defId === 'mc_cathedral')).toBe(true);
        expect(p.hand.length).toBe(2);
    });

    it('菜園・研究所・養殖場・宝くじ・観光牧場・食品工場・造船所・工業団地・石油コンビナート', () => {
        const { G, mkCard, mkCons, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];

        const vg = addBuilding(pid, 'mc_vegetable_garden');
        const lab = addBuilding(pid, 'mc_research_lab');
        const ff = addBuilding(pid, 'mc_fish_farm');
        const lot = addBuilding(pid, 'mc_lottery');
        const ranch = addBuilding(pid, 'mc_tourist_ranch');
        const food = addBuilding(pid, 'mc_food_factory');
        const ship = addBuilding(pid, 'mc_shipyard');
        const ip = addBuilding(pid, 'mc_industrial_park');
        const petro = addBuilding(pid, 'mc_petrochemical_complex');

        // 養殖場：消費財なし→+2、消費財あり→+3
        p.hand = [mkCard('mc_potato_field')];
        p.availableWorkers = 15;
        expect(callMove('placeWorkerOnBuilding', ff.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.filter(c => c.defId === CONSUMABLE_DEF_ID).length).toBe(2);

        setCurrentPlayer(pid);
        const ff2 = addBuilding(pid, 'mc_fish_farm');
        expect(callMove('placeWorkerOnBuilding', ff2.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.filter(c => c.defId === CONSUMABLE_DEF_ID).length).toBe(5);

        // 観光牧場：消費財5枚なら$20必要、捨てずに$20獲得
        setCurrentPlayer(pid);
        p.money = 0;
        G.household = 19;
        expect(canPlaceOnBuilding(G, p, 'mc_tourist_ranch')).toBe(false);
        G.household = 20;
        expect(callMove('placeWorkerOnBuilding', ranch.uid)).not.toBe(INVALID_MOVE);
        expect(p.money).toBe(20);
        expect(G.household).toBe(0);
        expect(p.hand.filter(c => c.defId === CONSUMABLE_DEF_ID).length).toBe(5);

        // T1: 消費財0枚時は家計$0でも配置可($0獲得)
        setCurrentPlayer(pid);
        const ranch2 = addBuilding(pid, 'mc_tourist_ranch');
        p.hand = [mkCard('mc_potato_field')];
        expect(canPlaceOnBuilding(G, p, 'mc_tourist_ranch')).toBe(true);
        expect(callMove('placeWorkerOnBuilding', ranch2.uid)).not.toBe(INVALID_MOVE);
        expect(p.money).toBe(20);

        // 宝くじ：家計$19不可、家計$20で正味+$10（家計残$10）
        setCurrentPlayer(pid);
        G.household = 19;
        expect(canPlaceOnBuilding(G, p, 'mc_lottery')).toBe(false);
        G.household = 20;
        expect(callMove('placeWorkerOnBuilding', lot.uid)).not.toBe(INVALID_MOVE);
        expect(p.money).toBe(30);
        expect(G.household).toBe(10);

        // 菜園（消費財2+VP1）・研究所（建物2+VP1）
        setCurrentPlayer(pid);
        p.hand = [];
        p.vpTokens = 0;
        expect(callMove('placeWorkerOnBuilding', vg.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(2);
        expect(p.vpTokens).toBe(1);

        setCurrentPlayer(pid);
        expect(callMove('placeWorkerOnBuilding', lab.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(4);
        expect(p.vpTokens).toBe(2);

        // 食品工場（2捨て4引き）・造船所（3捨て6引き）・工業団地（3引き）・石油コンビナート（4引き）
        setCurrentPlayer(pid);
        expect(callMove('placeWorkerOnBuilding', food.uid)).not.toBe(INVALID_MOVE);
        callMove('toggleDiscard', 0);
        callMove('toggleDiscard', 1);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(6);

        setCurrentPlayer(pid);
        expect(callMove('placeWorkerOnBuilding', ship.uid)).not.toBe(INVALID_MOVE);
        callMove('toggleDiscard', 0);
        callMove('toggleDiscard', 1);
        callMove('toggleDiscard', 2);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(9);

        setCurrentPlayer(pid);
        expect(callMove('placeWorkerOnBuilding', ip.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(12);

        setCurrentPlayer(pid);
        expect(callMove('placeWorkerOnBuilding', petro.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(16);
    });

    it('プレハブ工務店（T4）：基本資産価値10以下の9種（墓地・旧市街含む）は無料建設、VP12以上は不可', () => {
        const { G, mkCard, addBuilding, callMove, getCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const prefab = addBuilding(pid, 'mc_prefab_builder');

        p.hand = [mkCard('mc_food_factory'), mkCard('mc_accounting_office')];
        expect(canPlaceOnBuilding(G, p, 'mc_prefab_builder')).toBe(false);

        p.hand = [mkCard('mc_cemetery'), mkCard('mc_food_factory')];
        expect(callMove('placeWorkerOnBuilding', prefab.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('selectBuildCard', 1)).toBe(INVALID_MOVE); // VP12は不可
        expect(callMove('selectBuildCard', 0)).not.toBe(INVALID_MOVE); // 墓地(VP8)は無料建設
        expect(p.buildings.some(b => b.card.defId === 'mc_cemetery')).toBe(true);
        expect(p.hand.length).toBe(1);
    });

    it('地球建設：相互軽減不可4ケース・対象2枚重複選択不可・手札0枚時3枚ドロー', () => {
        const { G, mkCard, mkCons, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const ec = addBuilding(pid, 'mc_earth_construction');
        p.availableWorkers = 5;

        // ケース1: 旧市街(2) + 食品工場(2) -> 旧市街による同時軽減不可なので合計コスト4（残り3枚では不可）
        p.hand = [mkCard('mc_old_town'), mkCard('mc_food_factory'), mkCons(), mkCons(), mkCons()];
        expect(canPlaceOnBuilding(G, p, 'mc_earth_construction')).toBe(false);

        // 4枚目を足すと合計コスト4で可、建設後ちょうど手札0枚になり3枚ドロー
        p.hand.push(mkCons());
        expect(callMove('placeWorkerOnBuilding', ec.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('toggleDualCard', 0)).not.toBe(INVALID_MOVE);
        expect(callMove('toggleDualCard', 1)).not.toBe(INVALID_MOVE);
        expect(callMove('confirmDualConstruction')).not.toBe(INVALID_MOVE);
        expect(G.discardState?.count).toBe(4);
        // 建設対象2枚目(index 1)を捨て札に混ぜるとINVALID_MOVE
        callMove('toggleDiscard', 1);
        callMove('toggleDiscard', 2);
        callMove('toggleDiscard', 3);
        callMove('toggleDiscard', 4);
        expect(callMove('confirmDiscard')).toBe(INVALID_MOVE);
        // 対象外4枚(index 2,3,4,5)を捨てて確定
        callMove('toggleDiscard', 1);
        callMove('toggleDiscard', 5);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.buildings.some(b => b.card.defId === 'mc_old_town')).toBe(true);
        expect(p.buildings.some(b => b.card.defId === 'mc_food_factory')).toBe(true);
        expect(p.hand.length).toBe(3);

        // ケース2: 旧市街 + 工業団地 -> 同時軽減なし（すでに旧市街1+食品工場1=工業2あるので工業団地コスト3、旧市街2、計5。残り4枚では不可）
        setCurrentPlayer(pid);
        const ec2 = addBuilding(pid, 'mc_earth_construction');
        p.hand = [mkCard('mc_old_town'), mkCard('mc_industrial_park'), mkCons(), mkCons(), mkCons(), mkCons()];
        expect(canPlaceOnBuilding(G, p, 'mc_earth_construction')).toBe(false);

        // ケース3: 工業団地2枚（既存工業2→各コスト3→合計6。互いを工業として数えないので残り5枚では不可）
        p.hand = [mkCard('mc_industrial_park'), mkCard('mc_industrial_park'), mkCons(), mkCons(), mkCons(), mkCons(), mkCons()];
        expect(canPlaceOnBuilding(G, p, 'mc_earth_construction')).toBe(false);

        // ケース4: 既存工業5件以上で工業団地2枚のみの手札 -> 合計コスト0即建設 -> 手札0枚で3枚ドロー
        for (let i = 0; i < 3; i++) addBuilding(pid, 'mc_ironworks'); // 既存工業 2+3=5
        p.hand = [mkCard('mc_industrial_park'), mkCard('mc_industrial_park')];
        expect(callMove('placeWorkerOnBuilding', ec2.uid)).not.toBe(INVALID_MOVE);
        callMove('toggleDualCard', 0);
        callMove('toggleDualCard', 1);
        expect(callMove('confirmDualConstruction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('work');
        expect(p.hand.length).toBe(3);
    });

    it('醸造所（T2a/T2b）：売却・公共職場・複数使用・手札上限チェック後受取・R9終了時', () => {
        const { G, mkCons, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const otherPid = pid === '0' ? '1' : '0';
        const p = G.players[pid];
        const op = G.players[otherPid];

        const br1 = addBuilding(pid, 'mc_brewery');
        // 売却済みの公共醸造所も用意
        G.publicWorkplaces.push({
            id: 'sold_br_pub',
            name: '醸造所',
            effectText: '',
            multipleAllowed: false,
            workers: [],
            specialEffect: '',
            addedAtRound: 1,
            fromBuilding: true,
            fromBuildingDefId: 'mc_brewery',
        });

        p.money = 0; // 給料日にbr1売却が必要になるように
        p.hand = [mkCons(), mkCons(), mkCons(), mkCons(), mkCons(), mkCons()]; // 6枚（手札上限5枚超過）
        op.money = 20;
        op.hand = [];

        // P0: 私有醸造所を使用（消費財4予約、まだ手札は6枚のまま）
        expect(callMove('placeWorkerOnBuilding', br1.uid)).not.toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(6);
        expect(p.deferredConsumables).toBe(4);

        // P1: 公共醸造所を使用（P1に4予約）
        setCurrentPlayer(otherPid);
        expect(callMove('placeWorker', 'sold_br_pub')).not.toBe(INVALID_MOVE);
        expect(op.deferredConsumables).toBe(4);

        // 残りワーカーを鉱山へ出して給料日へ
        setCurrentPlayer(pid);
        callMove('placeWorker', 'mine');
        setCurrentPlayer(otherPid);
        callMove('placeWorker', 'mine');

        expect(G.phase).toBe('payday');
        // P0が醸造所を売却して賃金支払い＆手札上限5枚へ精算
        setCurrentPlayer(pid);
        const brIdx = p.buildings.findIndex(b => b.card.uid === br1.uid);
        expect(callMove('togglePaydaySell', brIdx)).not.toBe(INVALID_MOVE);
        expect(callMove('confirmPaydaySell')).not.toBe(INVALID_MOVE);
        // 手札超過分（7→5の2枚）を捨てて確定
        const excess = G.paydayState!.playerStates[pid].excessCount;
        for (let i = 0; i < excess; i++) callMove('toggleDiscard', i);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);

        // 次ラウンド開始（Round 2）で、手札5枚上限チェックの「後」に予約4枚が加わり手札9枚になる！
        expect(G.round).toBe(2);
        expect(p.hand.length).toBe(5 + 4);
        expect(p.deferredConsumables).toBe(0);
        // 公共醸造所を使ったP1も4枚受け取っている（鉱山1枚+予約4枚=5枚）
        expect(op.hand.length).toBe(1 + 4);
        expect(op.deferredConsumables).toBe(0);

        // T2a: 同一ラウンドで2回使用すると合算+8枚になる
        p.deferredConsumables = 0;
        const br2 = addBuilding(pid, 'mc_brewery');
        const br3 = addBuilding(pid, 'mc_brewery');
        p.availableWorkers = 2;
        setCurrentPlayer(pid);
        expect(callMove('placeWorkerOnBuilding', br2.uid)).not.toBe(INVALID_MOVE);
        setCurrentPlayer(pid);
        expect(callMove('placeWorkerOnBuilding', br3.uid)).not.toBe(INVALID_MOVE);
        expect(p.deferredConsumables).toBe(8);

        // T2b: 第9ラウンド終了時に予約があっても手札には加わらず墓地(+8)が成立する
        G.round = 9;
        p.hand = [];
        op.hand = [];
        p.money = 100;
        op.money = 100;
        addBuilding(pid, 'mc_cemetery');
        p.deferredConsumables = 4;
        p.availableWorkers = 0;
        op.availableWorkers = 1;
        setCurrentPlayer(otherPid);
        callMove('placeWorker', 'mine');
        expect(G.phase).toBe('gameEnd');
        expect(p.hand.length).toBe(0);
        const pScore = G.finalScores!.find(s => s.playerIndex === parseInt(pid, 10))!;
        expect(pScore.breakdown.buildingDetails.some(d => d.name === '墓地ボーナス' && d.bonusVP === 8)).toBe(true);
    });
});

describe('メセナ 終了時スコア・会計事務所・同点裁定', () => {
    it('会計事務所（VPカード2倍）・墓地(複数)・鉄道駅(複数)・植物園・輸出港・投資銀行・旧市街3アイコン', () => {
        const { G, mkCons, addBuilding } = makeMecenatEnv(2);
        const p0 = G.players['0'];
        p0.money = 10;
        p0.unpaidDebts = 1; // -3
        p0.vpTokens = 4; // 基本 11点 + 会計事務所でさらに +11点 = 22点
        p0.hand = []; // 墓地条件満たす

        addBuilding('0', 'mc_accounting_office'); // VP 12, 🔴
        addBuilding('0', 'mc_cemetery');          // VP 8, 🔴 (+8)
        addBuilding('0', 'mc_cemetery');          // VP 8, 🔴 (+8)
        addBuilding('0', 'mc_old_town');          // VP 10, 🔴🟢🔵
        addBuilding('0', 'mc_potato_field');      // VP 6, 🟢
        addBuilding('0', 'mc_vegetable_garden');  // VP 10, 🟢 (🟢計3)
        addBuilding('0', 'mc_ironworks');         // VP 8, 🔵 (🔵計2)
        addBuilding('0', 'mc_train_station');     // VP 18, 🔴 (+18)
        addBuilding('0', 'mc_train_station');     // VP 18, 🔴 (+18)
        addBuilding('0', 'mc_botanical_garden');  // VP 22, 🔴 (+22)
        addBuilding('0', 'mc_export_port');       // VP 24, 🔴 (+24)
        addBuilding('0', 'mc_investment_bank');   // VP 30, 🔴 (+30, 🔴計9 >= 4)

        const scores = calculateScores(G);
        const s0 = scores.find(s => s.playerIndex === 0)!;
        const expectedBuildingVP = 12 + 8 + 8 + 10 + 6 + 10 + 8 + 18 + 18 + 22 + 24 + 30;
        const expectedBonusVP = 11 + 11 + 8 + 8 + 18 + 18 + 22 + 24 + 30;
        expect(s0.breakdown.buildingVP).toBe(expectedBuildingVP);
        expect(s0.breakdown.bonusVP).toBe(expectedBonusVP);
        expect(s0.breakdown.moneyVP).toBe(10);
        expect(s0.breakdown.debtVP).toBe(-3);
        expect(s0.score).toBe(expectedBuildingVP + expectedBonusVP + 10 - 3);

        // 手札が1枚あると墓地ボーナスは0
        p0.hand = [mkCons()];
        const s0After = calculateScores(G).find(s => s.playerIndex === 0)!;
        expect(s0After.breakdown.bonusVP).toBe(expectedBonusVP - 16);
    });

    it('同点裁定：スタートプレイヤー優先、次にスタートプレイヤーに近い手番順', () => {
        const { G } = makeMecenatEnv(3);
        G.startPlayer = 1;
        for (const pid of ['0', '1', '2']) {
            G.players[pid].money = 50;
            G.players[pid].buildings = [];
            G.players[pid].vpTokens = 0;
            G.players[pid].unpaidDebts = 0;
        }
        const s1 = calculateScores(G);
        expect(s1.map(x => x.playerIndex)).toEqual([1, 2, 0]);

        // スタートプレイヤー以外(0と2)が同点トップ -> スタートプレイヤー(1)に近い2が勝者
        G.players['1'].money = 10;
        const s2 = calculateScores(G);
        expect(s2[0].playerIndex).toBe(2);
        expect(s2[1].playerIndex).toBe(0);
    });
});

describe('メセナ キャンセル復元・入力検証・醸造所合算・playerView', () => {
    it('食品工場使用済み→造船所キャンセル時、造船所のみ未使用に戻り食品工場は使用済みのまま', () => {
        const { G, mkCons, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const food = addBuilding(pid, 'mc_food_factory');
        const ship = addBuilding(pid, 'mc_shipyard');
        p.availableWorkers = 3;
        p.hand = [mkCons(), mkCons(), mkCons(), mkCons()];

        // 1) 食品工場を使用して確定
        expect(callMove('placeWorkerOnBuilding', food.uid)).not.toBe(INVALID_MOVE);
        callMove('toggleDiscard', 0);
        callMove('toggleDiscard', 1);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.buildings.find(b => b.card.uid === food.uid)!.workerPlaced).toBe(true);

        // 2) 同ラウンドで造船所に配置→キャンセル
        setCurrentPlayer(pid);
        const workersBeforeShip = p.availableWorkers;
        expect(callMove('placeWorkerOnBuilding', ship.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('cancelAction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('work');
        expect(p.availableWorkers).toBe(workersBeforeShip);
        expect(p.buildings.find(b => b.card.uid === food.uid)!.workerPlaced).toBe(true);
        expect(p.buildings.find(b => b.card.uid === ship.uid)!.workerPlaced).toBe(false);
    });

    it('私有・公共の同名建物（宮大工）共存時、公共側の支払い途中キャンセルで公共側のみ戻る', () => {
        const { G, mkCard, mkCons, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const ownSc = addBuilding(pid, 'mc_shrine_carpenter');
        G.publicWorkplaces.push({
            id: 'sold_sc_pub',
            name: '宮大工',
            effectText: '',
            multipleAllowed: false,
            workers: [],
            specialEffect: '',
            addedAtRound: 1,
            fromBuilding: true,
            fromBuildingDefId: 'mc_shrine_carpenter',
        });
        p.availableWorkers = 3;
        p.hand = [mkCard('mc_potato_field'), mkCons(), mkCard('mc_potato_field'), mkCons()];

        // 1) 私有宮大工を使用確定
        expect(callMove('placeWorkerOnBuilding', ownSc.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('selectBuildCard', 0)).not.toBe(INVALID_MOVE);
        callMove('toggleDiscard', 1);
        expect(callMove('confirmDiscard')).not.toBe(INVALID_MOVE);
        expect(p.buildings.find(b => b.card.uid === ownSc.uid)!.workerPlaced).toBe(true);

        // 2) 公共宮大工で建設コスト選択中→キャンセル
        setCurrentPlayer(pid);
        const wBefore = p.availableWorkers;
        expect(callMove('placeWorker', 'sold_sc_pub')).not.toBe(INVALID_MOVE);
        expect(callMove('selectBuildCard', 0)).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('discard');
        expect(callMove('cancelAction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('work');
        expect(p.availableWorkers).toBe(wBefore);
        expect(p.buildings.find(b => b.card.uid === ownSc.uid)!.workerPlaced).toBe(true);
        expect(G.publicWorkplaces.find(w => w.id === 'sold_sc_pub')!.workers).toEqual([]);
    });

    it('地球建設：選択途中・支払い途中キャンセル、同一インデックス再選択、1枚目除外、負数/範囲外/非整数入力拒否', () => {
        const { G, mkCard, mkCons, addBuilding, callMove, getCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const ec = addBuilding(pid, 'mc_earth_construction');
        p.availableWorkers = 3;
        p.hand = [mkCard('mc_potato_field'), mkCard('mc_cafeteria'), mkCons(), mkCons()];

        // 選択途中で同一インデックス再選択（トグル解除）＆範囲外/非整数拒否＆キャンセル
        expect(callMove('placeWorkerOnBuilding', ec.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('toggleDualCard', -1)).toBe(INVALID_MOVE);
        expect(callMove('toggleDualCard', 99)).toBe(INVALID_MOVE);
        expect(callMove('toggleDualCard', 0.5)).toBe(INVALID_MOVE);
        expect(callMove('toggleDualCard', 0)).not.toBe(INVALID_MOVE);
        expect(callMove('toggleDualCard', 0)).not.toBe(INVALID_MOVE); // トグル解除
        expect(G.dualConstructionState!.selectedCardIndices).toEqual([]);
        expect(callMove('cancelAction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('work');
        expect(p.availableWorkers).toBe(3);

        // 支払い途中の負数/範囲外/非整数拒否、対象1枚目除外、キャンセル
        expect(callMove('placeWorkerOnBuilding', ec.uid)).not.toBe(INVALID_MOVE);
        callMove('toggleDualCard', 0);
        callMove('toggleDualCard', 1);
        expect(callMove('confirmDualConstruction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('discard');
        expect(callMove('toggleDiscard', -1)).toBe(INVALID_MOVE);
        expect(callMove('toggleDiscard', 10)).toBe(INVALID_MOVE);
        expect(callMove('toggleDiscard', 1.2)).toBe(INVALID_MOVE);
        // 対象1枚目(index 0)を捨て札に入れるとINVALID_MOVE
        callMove('toggleDiscard', 0);
        callMove('toggleDiscard', 2);
        expect(callMove('confirmDiscard')).toBe(INVALID_MOVE);
        // 支払い途中キャンセルでワーカー復元
        expect(callMove('cancelAction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('work');
        expect(G.discardState).toBeNull();
        expect(G.dualConstructionState).toBeNull();
        expect(G.buildState).toBeNull();
        expect(p.availableWorkers).toBe(3);
    });

    it('醸造所：同一プレイヤーが2回使用（予約8枚）→次ラウンド開始時に実際に8枚受け取る', () => {
        const { G, addBuilding, callMove, getCurrentPlayer, setCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const otherPid = pid === '0' ? '1' : '0';
        const p = G.players[pid];
        const op = G.players[otherPid];
        const b1 = addBuilding(pid, 'mc_brewery');
        const b2 = addBuilding(pid, 'mc_brewery');
        p.money = 50;
        op.money = 50;
        p.hand = [];
        op.hand = [];

        expect(callMove('placeWorkerOnBuilding', b1.uid)).not.toBe(INVALID_MOVE);
        setCurrentPlayer(otherPid);
        callMove('placeWorker', 'mine');
        setCurrentPlayer(pid);
        expect(callMove('placeWorkerOnBuilding', b2.uid)).not.toBe(INVALID_MOVE);
        setCurrentPlayer(otherPid);
        callMove('placeWorker', 'mine');

        expect(G.round).toBe(2);
        expect(p.deferredConsumables).toBe(0);
        expect(p.hand.length).toBe(8);
        expect(p.hand.every(c => c.defId === CONSUMABLE_DEF_ID)).toBe(true);
    });

    it('不正状態の直接注入（重複インデックス・対象2枚目混入・UID消失/同一UID・非整数selectBuildCard）を状態不変で拒否する', () => {
        const { G, mkCard, mkCons, addBuilding, callMove, getCurrentPlayer } = makeMecenatEnv(2);
        const pid = getCurrentPlayer();
        const p = G.players[pid];
        const ec = addBuilding(pid, 'mc_earth_construction');
        const sc = addBuilding(pid, 'mc_shrine_carpenter');
        p.availableWorkers = 4;
        p.hand = [mkCard('mc_potato_field'), mkCard('mc_cafeteria'), mkCons(), mkCons()];

        // 1) selectBuildCard の非整数インデックス拒否（例外ではなくINVALID_MOVE、状態不変）
        expect(callMove('placeWorkerOnBuilding', sc.uid)).not.toBe(INVALID_MOVE);
        expect(callMove('selectBuildCard', 0.5)).toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(4);
        expect(p.buildings.length).toBe(2);
        callMove('cancelAction');

        // 2) 地球建設の選択インデックス重複 [0, 0] を直接注入して拒否＆状態不変
        expect(callMove('placeWorkerOnBuilding', ec.uid)).not.toBe(INVALID_MOVE);
        G.dualConstructionState!.selectedCardIndices = [0, 0];
        expect(callMove('confirmDualConstruction')).toBe(INVALID_MOVE);
        expect(p.hand.length).toBe(4);
        expect(p.buildings.length).toBe(2);

        // 3) 正常に捨て札選択フェーズへ遷移させた後、各種異常状態を拒否＆状態不変確認
        G.dualConstructionState!.selectedCardIndices = [0, 1];
        expect(callMove('confirmDualConstruction')).not.toBe(INVALID_MOVE);
        expect(G.phase).toBe('discard');
        const handSnap = p.hand.map(c => c.uid);
        const bldgSnap = p.buildings.map(b => b.card.uid);
        const workersSnap = p.availableWorkers;

        // 3a) 捨て札の選択インデックス重複 [2, 2]
        G.discardState!.selectedIndices = [2, 2];
        expect(callMove('confirmDiscard')).toBe(INVALID_MOVE);
        expect(p.hand.map(c => c.uid)).toEqual(handSnap);
        expect(p.buildings.map(b => b.card.uid)).toEqual(bldgSnap);
        expect(p.availableWorkers).toBe(workersSnap);

        // 3b) 建設対象2枚目(index 1)の捨て札混入
        G.discardState!.selectedIndices = [1, 2];
        expect(callMove('confirmDiscard')).toBe(INVALID_MOVE);
        expect(p.hand.map(c => c.uid)).toEqual(handSnap);

        // 3c) 同一UID（buildCardUid1 === buildCardUid2）
        const origUid2 = G.discardState!.callbackData.buildCardUid2;
        G.discardState!.selectedIndices = [2, 3];
        G.discardState!.callbackData.buildCardUid2 = G.discardState!.callbackData.buildCardUid1;
        expect(callMove('confirmDiscard')).toBe(INVALID_MOVE);
        expect(p.hand.map(c => c.uid)).toEqual(handSnap);
        expect(p.buildings.map(b => b.card.uid)).toEqual(bldgSnap);

        // 3d) 建設対象UIDの消失
        G.discardState!.callbackData.buildCardUid2 = 'missing_uid';
        expect(callMove('confirmDiscard')).toBe(INVALID_MOVE);
        expect(p.hand.map(c => c.uid)).toEqual(handSnap);
        expect(p.buildings.map(b => b.card.uid)).toEqual(bldgSnap);
        G.discardState!.callbackData.buildCardUid2 = origUid2;
    });

    it('playerView：他プレイヤーの手札建物種別・山札・dealRuntimeが隠蔽される', () => {
        const { G, ctx } = makeMecenatEnv(2, 999);
        const view0 = (NationalEconomy.playerView as any)({ G, ctx, playerID: '0' }) as GameState;
        expect(view0.dealRuntime).toBeUndefined();
        expect(view0.deck.every(c => c.defId === 'HIDDEN')).toBe(true);
        expect(view0.players['1'].hand.every(c => c.defId === 'HIDDEN' || c.defId === CONSUMABLE_DEF_ID)).toBe(true);
        expect(view0.players['0'].hand.every(c => c.defId !== 'HIDDEN')).toBe(true);
    });
});

describe('メセナ CPU 対戦バッチテスト（全難易度・全人数でフリーズゼロ）', () => {
    function runMecenatCpuGame(numPlayers: number, difficulty: AIDifficulty, seed: number) {
        let currentPlayer = '0';
        const ctx: any = {
            numPlayers,
            get currentPlayer() { return currentPlayer; },
            playOrder: Array.from({ length: numPlayers }, (_, i) => String(i)),
            playOrderPos: 0,
        };
        const events: any = {
            endTurn: (arg?: { next?: string }) => {
                currentPlayer = arg?.next !== undefined
                    ? String(arg.next)
                    : String((parseInt(currentPlayer, 10) + 1) % numPlayers);
                ctx.playOrderPos = parseInt(currentPlayer, 10);
            },
            setActivePlayers: () => {},
        };
        const G = (NationalEconomy.setup as any)({ ctx }, { version: 'mecenat', dealSeed: seed }) as GameState;
        currentPlayer = String(G.startPlayer);
        ctx.playOrderPos = G.startPlayer;

        let steps = 0;
        while (G.phase !== 'gameEnd' && steps < 2500) {
            steps++;
            let actingPid = currentPlayer;
            if (G.phase === 'payday' && G.paydayState) {
                const pending = Object.entries(G.paydayState.playerStates).find(([, ps]) => !ps.confirmed && ps.step !== 'done');
                if (pending) actingPid = pending[0];
            } else if (G.phase === 'cleanup' && G.cleanupState) {
                const pending = Object.entries(G.cleanupState.playerStates).find(([, ps]) => !ps.confirmed);
                if (pending) actingPid = pending[0];
            }
            const action = decideCPUMove(G, actingPid, difficulty);
            if (!action) return { ok: false, reason: `no action at phase=${G.phase} round=${G.round}` };
            const res = (NationalEconomy.moves as any)[action.moveName]({ G, ctx, events, playerID: actingPid }, ...action.args);
            if (res === INVALID_MOVE) {
                return { ok: false, reason: `INVALID_MOVE (${action.moveName}, args=${JSON.stringify(action.args)}) at phase=${G.phase} round=${G.round}` };
            }
        }
        return { ok: G.phase === 'gameEnd', reason: `phase=${G.phase} round=${G.round} steps=${steps}` };
    }

    it.each([
        [2, 'random' as AIDifficulty, 30],
        [2, 'heuristic' as AIDifficulty, 30],
        [3, 'heuristic' as AIDifficulty, 30],
        [4, 'heuristic' as AIDifficulty, 30],
        [4, 'strategic' as AIDifficulty, 30],
    ])('%d人プレイ / %s × %d試合が全完走する', (numPlayers, diff, games) => {
        for (let i = 0; i < games; i++) {
            const r = runMecenatCpuGame(numPlayers, diff, 5000 + numPlayers * 100 + i);
            expect(r.ok, r.reason).toBe(true);
        }
    });
});

