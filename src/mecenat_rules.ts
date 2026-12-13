// ============================================================
// mecenat_rules.ts  –  ナショナルエコノミー・メセナ 固有ルールモジュール
// 仕様出典: docs/mecenat-card-spec.md / docs/mecenat-card-spec.json
// 無印・グローリーの処理と分離し、グローリーの挙動に一切干渉しない。
// ============================================================
import type { BuildingVPDetail, Card, GameState, PlayerState } from './types';
import { CONSUMABLE_DEF_ID, getCardDef } from './cards';

export const MECENAT_BUILD_ACTIONS = [
    'mc_shrine_carpenter',
    'mc_architecture_firm',
    'mc_prefab_builder',
] as const;

export const MECENAT_DRAW_FACTORY_IDS = [
    'mc_food_factory',
    'mc_shipyard',
] as const;

export const MECENAT_DISCARD_MONEY_IDS = [
    'mc_cafeteria',
    'mc_amusement_park',
] as const;

export function isMecenatCard(defId: string): boolean {
    return defId.startsWith('mc_');
}

function isConsumableCard(c: Card): boolean {
    return c.defId === CONSUMABLE_DEF_ID;
}

/** メセナの変動建設コスト計算 */
export function getMecenatConstructionCost(p: PlayerState, defId: string, costReduction: number): number {
    const def = getCardDef(defId);
    let base = def.cost;

    if (def.id === 'mc_food_factory') {
        const hasFarm = p.buildings.some(b => getCardDef(b.card.defId).tags.includes('farm'));
        if (hasFarm) base -= 1;
    } else if (def.id === 'mc_industrial_park') {
        const factoryCount = p.buildings.filter(b => getCardDef(b.card.defId).tags.includes('factory')).length;
        base = Math.max(0, base - factoryCount);
    } else if (def.id === 'mc_cathedral') {
        if (p.vpTokens >= 5) base -= 4;
    }

    return Math.max(0, base - costReduction);
}

/** 建築会社: 🔴(unsellable===true)の建物を通常コスト支払いで1つ建設できるか */
export function canMecenatBuildArchitectureFirm(p: PlayerState): boolean {
    for (const card of p.hand) {
        if (isConsumableCard(card)) continue;
        const def = getCardDef(card.defId);
        if (!def.unsellable) continue;
        const cost = getMecenatConstructionCost(p, card.defId, 0);
        if (p.hand.length - 1 >= cost) return true;
    }
    return false;
}

/** プレハブ工務店: 基本資産価値10以下の建物を無料建設できるか（T4） */
export function canMecenatBuildPrefab(p: PlayerState): boolean {
    return p.hand.some(c => !isConsumableCard(c) && getCardDef(c.defId).vp <= 10);
}

/** 地球建設: 2枚同時建設時の合計コスト（建設前状態に基づき個別計算し合算。相互軽減なし） */
export function getMecenatEarthConstructionTotalCost(p: PlayerState, idx1: number, idx2: number): number {
    const c1 = p.hand[idx1];
    const c2 = p.hand[idx2];
    if (!c1 || !c2 || isConsumableCard(c1) || isConsumableCard(c2)) return Infinity;
    return getMecenatConstructionCost(p, c1.defId, 0) + getMecenatConstructionCost(p, c2.defId, 0);
}

/** 地球建設: 任意の2枚の建物カードを同時建設できるか（T3） */
export function canMecenatEarthConstruct(p: PlayerState): boolean {
    const buildingIndices: number[] = [];
    for (let i = 0; i < p.hand.length; i++) {
        if (!isConsumableCard(p.hand[i])) buildingIndices.push(i);
    }
    if (buildingIndices.length < 2) return false;
    const remaining = p.hand.length - 2;
    for (let a = 0; a < buildingIndices.length; a++) {
        for (let b = a + 1; b < buildingIndices.length; b++) {
            const totalCost = getMecenatEarthConstructionTotalCost(p, buildingIndices[a], buildingIndices[b]);
            if (remaining >= totalCost) return true;
        }
    }
    return false;
}

/** 観光牧場の獲得金額（手札の消費財枚数 × $4） */
export function getMecenatTouristRanchIncome(p: PlayerState): number {
    const consumables = p.hand.filter(isConsumableCard).length;
    return consumables * 4;
}

/** 現在ラウンドで配置本人の労働者が鉱山に配置されているか（鉄工所） */
export function hasOwnWorkerInMine(G: GameState, p: PlayerState): boolean {
    const mine = G.publicWorkplaces.find(w => w.id === 'mine');
    if (!mine) return false;
    const entry = Object.entries(G.players).find(([, pl]) => pl === p);
    if (!entry) return false;
    const playerIndex = parseInt(entry[0], 10);
    return mine.workers.includes(playerIndex);
}

/** メセナ建物の配置可否チェック */
export function canPlaceOnMecenatBuilding(
    G: GameState,
    p: PlayerState,
    defId: string,
    canBuildAny: (p: PlayerState, reduction: number) => boolean,
): boolean {
    switch (defId) {
        case 'mc_potato_field':
            return p.hand.length < 3;
        case 'mc_cafeteria':
            return p.hand.length >= 1 && G.household >= 8;
        case 'mc_ironworks':
            return hasOwnWorkerInMine(G, p);
        case 'mc_shrine_carpenter':
            return canBuildAny(p, 0);
        case 'mc_architecture_firm':
            return canMecenatBuildArchitectureFirm(p);
        case 'mc_vegetable_garden':
            return true;
        case 'mc_food_factory':
            return p.hand.length >= 2;
        case 'mc_lottery':
            return G.household >= 20;
        case 'mc_fish_farm':
            return true;
        case 'mc_tourist_ranch':
            // T1: 消費財0枚時は必要額$0 <= 家計 として配置可
            return G.household >= getMecenatTouristRanchIncome(p);
        case 'mc_research_lab':
            return true;
        case 'mc_prefab_builder':
            return canMecenatBuildPrefab(p);
        case 'mc_earth_construction':
            return canMecenatEarthConstruct(p);
        case 'mc_brewery':
            // T2b: 第9ラウンドでも配置可（次ラウンド不在のため手札に加わらず終了）
            return true;
        case 'mc_shipyard':
            return p.hand.length >= 3;
        case 'mc_industrial_park':
            return true;
        case 'mc_amusement_park':
            return p.hand.length >= 2 && G.household >= 25;
        case 'mc_petrochemical_complex':
            return true;
        default:
            // 🔴施設（売却不可9種）はすべて配置不可
            return !getCardDef(defId).unsellable;
    }
}

export interface MecenatEffectIO {
    drawCards: (G: GameState, count: number) => Card[];
    drawConsumables: (G: GameState, pid: string, count: number) => void;
    pushLog: (G: GameState, text: string) => void;
}

/** メセナの即時適用建物効果（true = 即時完了、false = 選択フェーズ遷移） */
export function applyMecenatBuildingEffect(
    G: GameState,
    pid: string,
    defId: string,
    io: MecenatEffectIO,
): boolean {
    const p = G.players[pid];
    const pNum = parseInt(pid, 10) + 1;

    switch (defId) {
        case 'mc_potato_field': {
            const need = Math.max(0, 3 - p.hand.length);
            io.drawConsumables(G, pid, need);
            return true;
        }
        case 'mc_ironworks': {
            p.hand.push(...io.drawCards(G, 2));
            return true;
        }
        case 'mc_vegetable_garden': {
            io.drawConsumables(G, pid, 2);
            p.vpTokens += 1;
            return true;
        }
        case 'mc_lottery': {
            // 家計から$20を得て$10返す（正味+$10、家計-$10）
            G.household -= 10;
            p.money += 10;
            return true;
        }
        case 'mc_fish_farm': {
            const hasConsumable = p.hand.some(isConsumableCard);
            io.drawConsumables(G, pid, hasConsumable ? 3 : 2);
            return true;
        }
        case 'mc_tourist_ranch': {
            const income = getMecenatTouristRanchIncome(p);
            G.household -= income;
            p.money += income;
            return true;
        }
        case 'mc_research_lab': {
            p.hand.push(...io.drawCards(G, 2));
            p.vpTokens += 1;
            return true;
        }
        case 'mc_brewery': {
            // T2a: 配置本人の予約消費財に+4（複数使用時は合算、売却後も保持、次ラウンド開始時に手札へ）
            p.deferredConsumables = (p.deferredConsumables ?? 0) + 4;
            io.pushLog(G, `P${pNum}は[醸造所]で消費財4枚を予約（次ラウンド開始時に手札へ）`);
            return true;
        }
        case 'mc_industrial_park': {
            p.hand.push(...io.drawCards(G, 3));
            return true;
        }
        case 'mc_petrochemical_complex': {
            p.hand.push(...io.drawCards(G, 4));
            return true;
        }

        // 捨て札選択が必要な建物
        case 'mc_cafeteria':
            G.phase = 'discard';
            G.discardState = {
                count: 1,
                reason: '食堂（1枚捨て→家計$8）',
                selectedIndices: [],
                callbackAction: 'mc_discard_money',
                callbackData: { amount: 8, defId: 'mc_cafeteria', name: '食堂' },
            };
            return false;
        case 'mc_food_factory':
            G.phase = 'discard';
            G.discardState = {
                count: 2,
                reason: '食品工場（2枚捨て→4枚引く）',
                selectedIndices: [],
                callbackAction: 'draw',
                callbackData: { count: 4 },
            };
            return false;
        case 'mc_shipyard':
            G.phase = 'discard';
            G.discardState = {
                count: 3,
                reason: '造船所（3枚捨て→6枚引く）',
                selectedIndices: [],
                callbackAction: 'draw',
                callbackData: { count: 6 },
            };
            return false;
        case 'mc_amusement_park':
            G.phase = 'discard';
            G.discardState = {
                count: 2,
                reason: '遊園地（2枚捨て→家計$25）',
                selectedIndices: [],
                callbackAction: 'mc_discard_money',
                callbackData: { amount: 25, defId: 'mc_amusement_park', name: '遊園地' },
            };
            return false;

        // 建設選択が必要な建物
        case 'mc_shrine_carpenter':
            G.phase = 'build';
            G.buildState = { costReduction: 0, drawAfterBuild: 0, action: 'mc_shrine_carpenter', selectedCardIndex: null };
            return false;
        case 'mc_architecture_firm':
            G.phase = 'build';
            G.buildState = { costReduction: 0, drawAfterBuild: 2, action: 'mc_architecture_firm', selectedCardIndex: null };
            return false;
        case 'mc_prefab_builder':
            G.phase = 'build';
            G.buildState = { costReduction: 99, drawAfterBuild: 0, action: 'mc_prefab_builder', selectedCardIndex: null };
            return false;
        case 'mc_earth_construction':
            G.phase = 'dualConstruction';
            G.dualConstructionState = { selectedCardIndices: [] };
            G.buildState = { costReduction: 0, drawAfterBuild: 0, action: 'mc_earth_construction', selectedCardIndex: null };
            return false;

        default:
            return true;
    }
}

/** メセナ専用: cancelAction 時に lastPlacementEvent から直前の配置先1箇所だけを正確に復元する */
export function restoreLastMecenatPlacement(G: GameState, pid: string): boolean {
    const ev = G.lastPlacementEvent;
    if (!ev || ev.playerId !== pid) return false;
    const p = G.players[pid];
    const pIdx = parseInt(pid, 10);

    if (ev.moveName === 'placeWorkerOnBuilding') {
        const slot = p.buildings.find(b => b.card.uid === ev.targetId && b.workerPlaced);
        if (!slot) return false;
        slot.workerPlaced = false;
        const def = getCardDef(slot.card.defId);
        p.availableWorkers += def.workerReq ?? 1;
        return true;
    }

    if (ev.moveName === 'placeWorker') {
        const wp = G.publicWorkplaces.find(w => w.id === ev.targetId);
        if (!wp) return false;
        const workerPos = wp.workers.lastIndexOf(pIdx);
        if (workerPos < 0) return false;
        wp.workers.splice(workerPos, 1);
        const workerCost = wp.fromBuildingDefId ? (getCardDef(wp.fromBuildingDefId).workerReq ?? 1) : 1;
        p.availableWorkers += workerCost;
        return true;
    }

    return false;
}

/** 次ラウンド開始時に醸造所の予約消費財を手札へ配布（給料日・手札上限チェック後） */
export function deliverMecenatDeferredConsumables(G: GameState, io: MecenatEffectIO): void {
    if (G.version !== 'mecenat') return;
    for (const pid of Object.keys(G.players)) {
        const p = G.players[pid];
        const count = p.deferredConsumables ?? 0;
        if (count > 0) {
            io.drawConsumables(G, pid, count);
            p.deferredConsumables = 0;
            io.pushLog(G, `P${parseInt(pid, 10) + 1}は[醸造所]の予約消費財${count}枚を手札に加えた (手札: ${p.hand.length}枚)`);
        }
    }
}

/** メセナの終了時ボーナス計算（会計事務所2倍＋条件ボーナス5種） */
export function calculateMecenatEndBonuses(
    p: PlayerState,
    baseTokenVP: number,
): { bonusVP: number; details: BuildingVPDetail[] } {
    let bonusVP = 0;
    const details: BuildingVPDetail[] = [];

    for (const slot of p.buildings) {
        const id = slot.card.defId;
        if (id === 'mc_accounting_office' && baseTokenVP > 0) {
            // 勝利点カードの得点を2倍（基本分は共通処理で加算済みのため、追加で +baseTokenVP）
            bonusVP += baseTokenVP;
            details.push({ name: '会計事務所ボーナス', baseVP: 0, bonusVP: baseTokenVP });
        } else if (id === 'mc_cemetery') {
            if (p.hand.length === 0) {
                bonusVP += 8;
                details.push({ name: '墓地ボーナス', baseVP: 0, bonusVP: 8 });
            }
        } else if (id === 'mc_train_station') {
            if (p.buildings.length >= 6) {
                bonusVP += 18;
                details.push({ name: '鉄道駅ボーナス', baseVP: 0, bonusVP: 18 });
            }
        } else if (id === 'mc_botanical_garden') {
            const farmCount = p.buildings.filter(b => getCardDef(b.card.defId).tags.includes('farm')).length;
            if (farmCount >= 3) {
                bonusVP += 22;
                details.push({ name: '植物園ボーナス', baseVP: 0, bonusVP: 22 });
            }
        } else if (id === 'mc_export_port') {
            const factoryCount = p.buildings.filter(b => getCardDef(b.card.defId).tags.includes('factory')).length;
            if (factoryCount >= 2) {
                bonusVP += 24;
                details.push({ name: '輸出港ボーナス', baseVP: 0, bonusVP: 24 });
            }
        } else if (id === 'mc_investment_bank') {
            const facilityCount = p.buildings.filter(b => getCardDef(b.card.defId).unsellable).length;
            if (facilityCount >= 4) {
                bonusVP += 30;
                details.push({ name: '投資銀行ボーナス', baseVP: 0, bonusVP: 30 });
            }
        }
    }

    return { bonusVP, details };
}
