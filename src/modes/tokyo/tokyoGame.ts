// ============================================================
// tokyoGame.ts — ナショナルエコノミー：TOKYO 完全独立ルールエンジン
// 既存コア8ファイル（src/game.ts 等）に一切触れずに動作する boardgame.io Game
// ============================================================
import type { Ctx, Game } from 'boardgame.io';
import { INVALID_MOVE } from 'boardgame.io/core';
import {
    KASUMIGASEKI_FORBIDDEN_IDS,
    TOKYO_CARD_DEFS,
    TOKYO_CONSUMABLE_DEF_ID,
    getRoppongiBuyoutPrice,
    getTokyoCardDef,
    getTokyoConstructionCost,
    getTsukijiIncome,
    isTokyoConsumable,
} from './tokyoCards';
import type {
    TokyoBuildingVPDetail,
    TokyoCard,
    TokyoGameState,
    TokyoKasumigasekiTarget,
    TokyoPaydayPlayerState,
    TokyoPlayerState,
    TokyoRoppongiOption,
    TokyoScoreBreakdown,
    TokyoStats,
    TokyoTelemetry,
    TokyoWorkplace,
} from './tokyoTypes';

// ============================================================
// RNG / UID / 基本ユーティリティ
// ============================================================
let _tokyoUid = 0;
type DealRuntime = NonNullable<TokyoGameState['dealRuntime']>;

function nextUid(runtime?: DealRuntime): string {
    return `tk${runtime ? runtime.uid++ : _tokyoUid++}`;
}

function dealRandom(runtime?: DealRuntime): number {
    if (!runtime) return Math.random();
    runtime.rng = (runtime.rng + 0x6d2b79f5) >>> 0;
    let x = Math.imul(runtime.rng ^ (runtime.rng >>> 15), 1 | runtime.rng);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

function shuffleInPlace<T>(arr: T[], runtime?: DealRuntime): void {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(dealRandom(runtime) * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
}

function buildTokyoDeck(runtime?: DealRuntime): TokyoCard[] {
    const cards: TokyoCard[] = [];
    for (const def of TOKYO_CARD_DEFS) {
        for (let i = 0; i < def.copies; i++) {
            cards.push({ uid: nextUid(runtime), defId: def.id });
        }
    }
    shuffleInPlace(cards, runtime);
    return cards;
}

function makeConsumable(runtime?: DealRuntime): TokyoCard {
    return { uid: nextUid(runtime), defId: TOKYO_CONSUMABLE_DEF_ID };
}

function drawConsumables(G: TokyoGameState, pid: string, count: number): void {
    const p = G.players[pid];
    for (let i = 0; i < count; i++) {
        G.consumableCounter++;
        p.hand.push(makeConsumable(G.dealRuntime));
    }
}

function drawBuildingCards(G: TokyoGameState, count: number): TokyoCard[] {
    const drawn: TokyoCard[] = [];
    for (let i = 0; i < count; i++) {
        if (G.deck.length === 0 && G.discard.length > 0) {
            G.deck = G.discard;
            G.discard = [];
            shuffleInPlace(G.deck, G.dealRuntime);
        }
        const popped = G.deck.pop();
        if (popped) {
            drawn.push(popped);
        } else {
            G.consumableCounter++;
            drawn.push(makeConsumable(G.dealRuntime));
        }
    }
    return drawn;
}

/** 新宿駅専用: 公開中カードを再シャッフルに混ぜずに最大3枚めくる */
function revealForShinjuku(G: TokyoGameState, count: number): TokyoCard[] {
    const revealed: TokyoCard[] = [];
    for (let i = 0; i < count; i++) {
        if (G.deck.length === 0 && G.discard.length > 0) {
            G.deck = G.discard;
            G.discard = [];
            shuffleInPlace(G.deck, G.dealRuntime);
        }
        const popped = G.deck.pop();
        if (!popped) break;
        revealed.push(popped);
    }
    return revealed;
}

function describeDrawnCards(cards: TokyoCard[]): string {
    const buildings = cards.filter(c => !isTokyoConsumable(c)).length;
    const consumables = cards.length - buildings;
    if (buildings > 0 && consumables > 0) return `建物カード${buildings}枚と消費財${consumables}枚`;
    if (consumables > 0) return `消費財${consumables}枚`;
    return `建物カード${buildings}枚`;
}

function discardCard(G: TokyoGameState, card: TokyoCard): void {
    if (!isTokyoConsumable(card)) {
        G.discard.push(card);
    }
}

function pruneRevealedUids(p: TokyoPlayerState): void {
    if (p.revealedHandUids.length === 0) return;
    const handSet = new Set(p.hand.map(c => c.uid));
    p.revealedHandUids = p.revealedHandUids.filter(u => handSet.has(u));
}

function pushLog(G: TokyoGameState, text: string): void {
    G.log.push({ text, round: G.round });
}

function recordPlacement(
    G: TokyoGameState,
    playerId: string,
    moveName: 'placeWorker' | 'placeWorkerOnBuilding',
    targetId: string,
    label: string,
): void {
    const seq = (G.lastPlacementEvent?.seq ?? 0) + 1;
    G.lastPlacementEvent = { seq, playerId, moveName, targetId, label };
    G.telemetry.totalActions += 1;
}

function isValidIndex(value: unknown, length: number): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < length;
}

function hasUniqueValidIndices(indices: number[], length: number): boolean {
    const seen = new Set<number>();
    for (const idx of indices) {
        if (!isValidIndex(idx, length) || seen.has(idx)) return false;
        seen.add(idx);
    }
    return true;
}

function getAuthorizedSequentialPlayerId(ctx: Ctx, playerID: string | null | undefined): string | null {
    const pid = playerID !== undefined && playerID !== null ? String(playerID) : String(ctx.currentPlayer);
    return pid === String(ctx.currentPlayer) ? pid : null;
}

export function getTokyoWagePerWorker(round: number): number {
    if (round <= 2) return 2;
    if (round <= 5) return 3;
    if (round <= 7) return 4;
    return 5;
}

function totalAvailableWorkers(G: TokyoGameState): number {
    return Object.values(G.players).reduce((sum, p) => sum + p.availableWorkers, 0);
}

function findNextPlayer(G: TokyoGameState, ctx: Ctx): string | null {
    const n = ctx.numPlayers;
    for (let off = 1; off <= n; off++) {
        const idx = (parseInt(ctx.currentPlayer, 10) + off) % n;
        if (G.players[String(idx)].availableWorkers > 0) return String(idx);
    }
    return null;
}

// ============================================================
// 初期職場 & ラウンド追加職場
// ============================================================
function createInitialWorkplaces(numPlayers: number): TokyoWorkplace[] {
    const wps: TokyoWorkplace[] = [
        { id: 'quarry', name: '採石場', effectText: 'カード1枚引く＋スタートプレイヤー', multipleAllowed: false, workers: [], specialEffect: 'start_player_draw', addedAtRound: 0, fromBuilding: false },
        { id: 'mine', name: '鉱山', effectText: 'カード1枚引く（複数配置可）', multipleAllowed: true, workers: [], specialEffect: 'draw1', addedAtRound: 0, fromBuilding: false },
        { id: 'school', name: '学校', effectText: '労働者+1（次ラウンドから）', multipleAllowed: false, workers: [], specialEffect: 'hire_worker', addedAtRound: 0, fromBuilding: false },
        { id: 'carpenter', name: '大工', effectText: '建物を1つ建てる', multipleAllowed: false, workers: [], specialEffect: 'build', addedAtRound: 0, fromBuilding: false },
        { id: 'shinjuku', name: '新宿駅', effectText: '山札から3枚公開し、1枚を手札に加え残りを捨てる', multipleAllowed: false, workers: [], specialEffect: 'shinjuku', addedAtRound: 0, fromBuilding: false },
    ];
    const carpCount = numPlayers <= 2 ? 1 : numPlayers <= 3 ? 2 : 3;
    for (let i = 1; i < carpCount; i++) {
        wps.push({ ...wps[3], id: `carpenter_${i + 1}`, workers: [] });
    }
    return wps;
}

function getRoundWorkplace(round: number, numPlayers: number): TokyoWorkplace | null {
    const map: Record<number, { id: string; name: string; et: string; se: string; ma3p: boolean }> = {
        2: { id: 'stall', name: '露店', et: '手札1枚捨て→家計$6', se: 'sell_1_6', ma3p: true },
        3: { id: 'market', name: '市場', et: '手札2枚捨て→家計$12', se: 'sell_2_12', ma3p: true },
        4: { id: 'high_school', name: '高等学校', et: '労働者を4人に', se: 'expand4', ma3p: false },
        5: { id: 'supermarket', name: 'スーパーマーケット', et: '手札3枚捨て→家計$18', se: 'sell_3_18', ma3p: true },
        6: { id: 'university', name: '大学', et: '労働者を5人に', se: 'expand5', ma3p: false },
        7: { id: 'dept_store', name: '百貨店', et: '手札4枚捨て→家計$24', se: 'sell_4_24', ma3p: true },
        8: { id: 'vocational', name: '専門学校', et: '労働者+1（即使用可）', se: 'hire_immediate', ma3p: false },
        9: { id: 'expo', name: '万博', et: '手札5枚捨て→家計$30', se: 'sell_5_30', ma3p: true },
    };
    const d = map[round];
    if (!d) return null;
    const ma = numPlayers <= 2 ? false : d.ma3p;
    return {
        id: d.id,
        name: d.name,
        effectText: d.et,
        multipleAllowed: ma,
        workers: [],
        specialEffect: d.se,
        addedAtRound: round,
        fromBuilding: false,
    };
}

function parseSellEffect(se: string): { count: number; amount: number } | null {
    const m = se.match(/^sell_(\d+)_(\d+)$/);
    if (!m) return null;
    return { count: parseInt(m[1], 10), amount: parseInt(m[2], 10) };
}

// ============================================================
// 合法性判定ヘルパー（UI・CPU・ルールで共有）
// ============================================================

export function canTokyoBuildAny(p: TokyoPlayerState, costReduction = 0): boolean {
    for (const card of p.hand) {
        if (isTokyoConsumable(card)) continue;
        const cost = getTokyoConstructionCost(p, card.defId, costReduction);
        if (p.hand.length - 1 >= cost) return true;
    }
    return false;
}

/** 丸の内オフィス: 建設前状態で個別コスト計算し合算支払いできる2枚があるか */
export function getMarunouchiPairCost(p: TokyoPlayerState, idx1: number, idx2: number): number {
    const c1 = p.hand[idx1];
    const c2 = p.hand[idx2];
    if (!c1 || !c2 || isTokyoConsumable(c1) || isTokyoConsumable(c2)) return Infinity;
    return getTokyoConstructionCost(p, c1.defId, 0) + getTokyoConstructionCost(p, c2.defId, 0);
}

export function canMarunouchiBuild(p: TokyoPlayerState): boolean {
    const bIdx: number[] = [];
    for (let i = 0; i < p.hand.length; i++) {
        if (!isTokyoConsumable(p.hand[i])) bIdx.push(i);
    }
    if (bIdx.length < 2) return false;
    const remaining = p.hand.length - 2;
    for (let a = 0; a < bIdx.length; a++) {
        for (let b = a + 1; b < bIdx.length; b++) {
            if (remaining >= getMarunouchiPairCost(p, bIdx[a], bIdx[b])) return true;
        }
    }
    return false;
}

/** 山手線: 労働者を戻せる自分の他職場インデックス一覧 */
export function getYamanoteEligibleIndices(
    p: TokyoPlayerState,
    excludeBuildingIndex: number | null = null,
): number[] {
    if (p.yamanoteUsedThisRound) return [];
    const indices: number[] = [];
    p.buildings.forEach((slot, i) => {
        if (i === excludeBuildingIndex) return;
        if (slot.workerPlaced) indices.push(i);
    });
    return indices;
}

/** 六本木ヒルズ: 未使用の売却済み公共職場一覧（同名不可） */
export function getRoppongiSoldWorkplaces(G: TokyoGameState): TokyoWorkplace[] {
    return G.publicWorkplaces.filter(
        wp => wp.fromBuilding && wp.workers.length === 0 && wp.fromBuildingDefId && wp.fromBuildingDefId !== 'tk_roppongi',
    );
}

/** 六本木ヒルズ: 実際に支払い可能な買収候補一覧 */
export function getRoppongiAffordableOptions(G: TokyoGameState, p: TokyoPlayerState): TokyoRoppongiOption[] {
    const sold = getRoppongiSoldWorkplaces(G);
    const out: TokyoRoppongiOption[] = [];
    for (const wp of sold) {
        const defId = wp.fromBuildingDefId!;
        const def = getTokyoCardDef(defId);
        const price = getRoppongiBuyoutPrice(defId);
        if (p.money >= price) {
            out.push({ workplaceId: wp.id, defId, name: def.name, vp: def.vp, price });
        }
    }
    return out;
}

/** タワマン再開発: 指定の建物を解体したとき手札から無料建設できるカードインデックス一覧 */
export function getTowamanBuildCandidates(p: TokyoPlayerState, demolishBuildingIndex: number): number[] {
    const slot = p.buildings[demolishBuildingIndex];
    if (!slot || slot.workerPlaced || slot.boughtThisRound) return [];
    const demoDef = getTokyoCardDef(slot.card.defId);
    if (demoDef.unsellable) return [];
    const maxCost = demoDef.cost + 3;
    const indices: number[] = [];
    p.hand.forEach((card, hi) => {
        if (isTokyoConsumable(card)) return;
        const targetDef = getTokyoCardDef(card.defId);
        if (targetDef.noFreeBuild) return;
        if (targetDef.cost <= maxCost) indices.push(hi);
    });
    return indices;
}

/** タワマン再開発: 解体可能な自分の建物インデックス一覧 */
export function getTowamanEligibleDemolishIndices(
    p: TokyoPlayerState,
    excludeBuildingIndex: number | null = null,
): number[] {
    const indices: number[] = [];
    p.buildings.forEach((_, bi) => {
        if (bi === excludeBuildingIndex) return;
        if (getTowamanBuildCandidates(p, bi).length > 0) {
            indices.push(bi);
        }
    });
    return indices;
}

/** 霞が関: コピー可能な他プレイヤー所有職場一覧 */
export function getKasumigasekiTargets(G: TokyoGameState, pid: string): TokyoKasumigasekiTarget[] {
    const targets: TokyoKasumigasekiTarget[] = [];
    for (const otherPid of Object.keys(G.players)) {
        if (otherPid === pid) continue;
        const other = G.players[otherPid];
        other.buildings.forEach((slot, bi) => {
            const def = getTokyoCardDef(slot.card.defId);
            if (def.unsellable) return;
            if (def.cost > 4) return;
            if (KASUMIGASEKI_FORBIDDEN_IDS.has(def.id)) return;
            if (!canExecuteTokyoBuildingEffect(G, pid, def.id, null)) return;
            targets.push({
                ownerPid: otherPid,
                buildingIndex: bi,
                defId: def.id,
                cardName: def.name,
            });
        });
    }
    return targets;
}

/** 建物効果単体の実行可否判定（自社職場・売却公共職場・霞が関コピー共通） */
export function canExecuteTokyoBuildingEffect(
    G: TokyoGameState,
    pid: string,
    defId: string,
    sourceBuildingIndex: number | null,
): boolean {
    const p = G.players[pid];
    const def = getTokyoCardDef(defId);
    if (def.unsellable) return false;

    switch (defId) {
        case 'tk_nerima_farm':
        case 'tk_jiro':
        case 'tk_toyosu':
        case 'tk_akihabara':
        case 'tk_shibuya_startup':
        case 'tk_haneda':
            return true;
        case 'tk_info_leak':
            return true;
        case 'tk_soba':
            return p.hand.length >= 1 && G.household >= 8;
        case 'tk_shimokitazawa':
            return canTokyoBuildAny(p, 0);
        case 'tk_ota_factory':
            return p.hand.length >= 2;
        case 'tk_shibuya_scramble':
            return p.hand.length >= 1 && G.household >= 16;
        case 'tk_kasumigaseki':
            return getKasumigasekiTargets(G, pid).length > 0;
        case 'tk_yamanote':
            return getYamanoteEligibleIndices(p, sourceBuildingIndex).length > 0;
        case 'tk_roppongi': {
            const sold = getRoppongiSoldWorkplaces(G);
            if (sold.length === 0) {
                return G.household >= 8;
            }
            return getRoppongiAffordableOptions(G, p).length > 0;
        }
        case 'tk_towaman':
            return getTowamanEligibleDemolishIndices(p, sourceBuildingIndex).length > 0;
        case 'tk_yoyogi':
            return p.hand.length < 5;
        case 'tk_tsukiji': {
            const inc = getTsukijiIncome(p);
            return inc > 0 && G.household >= inc;
        }
        case 'tk_keihin':
            return p.hand.length >= 3;
        case 'tk_marunouchi':
            return canMarunouchiBuild(p);
        case 'tk_kabukicho':
            return p.hand.length >= 2 && G.household >= 22;
        case 'tk_ginza':
            return p.hand.length >= 2 && G.household >= 26;
        default:
            return false;
    }
}

export function canPlaceTokyoPublicWorkplace(G: TokyoGameState, pid: string, wp: TokyoWorkplace): boolean {
    const p = G.players[pid];
    if (p.availableWorkers < 1) return false;
    if (!wp.multipleAllowed && wp.workers.length > 0) return false;

    switch (wp.specialEffect) {
        case 'hire_worker':
        case 'hire_immediate':
            return p.workers < p.maxWorkers;
        case 'expand4':
            return p.workers < 4;
        case 'expand5':
            return p.workers < 5;
        case 'build':
            return canTokyoBuildAny(p, 0);
        case 'shinjuku':
            return G.deck.length + G.discard.length > 0;
        case 'start_player_draw':
        case 'draw1':
            return true;
    }

    const sale = parseSellEffect(wp.specialEffect);
    if (sale) {
        return p.hand.length >= sale.count && G.household >= sale.amount;
    }
    if (wp.fromBuildingDefId) {
        return canExecuteTokyoBuildingEffect(G, pid, wp.fromBuildingDefId, null);
    }
    return false;
}

export function canPlaceTokyoOwnBuilding(G: TokyoGameState, pid: string, buildingIndex: number): boolean {
    const p = G.players[pid];
    if (p.availableWorkers < 1) return false;
    const slot = p.buildings[buildingIndex];
    if (!slot || slot.workerPlaced || slot.boughtThisRound) return false;
    return canExecuteTokyoBuildingEffect(G, pid, slot.card.defId, buildingIndex);
}

// ============================================================
// 給料日売却の過不足チェック（本家と同等）
// ============================================================
export function getTokyoPaydaySale(player: TokyoPlayerState, payday: TokyoPaydayPlayerState) {
    const selectedVPs = payday.selectedBuildingIndices.map(i => getTokyoCardDef(player.buildings[i].card.defId).vp);
    const sellTotal = selectedVPs.reduce((sum, vp) => sum + vp, 0);
    const totalFunds = player.money + sellTotal;
    const shortfall = Math.max(0, payday.totalWage - totalFunds);
    const excessive = selectedVPs.length > 0 && totalFunds - Math.min(...selectedVPs) >= payday.totalWage;
    const sellableCount = player.buildings.filter(b => !getTokyoCardDef(b.card.defId).unsellable).length;
    const allSelected = selectedVPs.length === sellableCount;
    const canConfirm = !excessive && (shortfall === 0 || (selectedVPs.length > 0 && allSelected));
    return { sellTotal, shortfall, excessive, canConfirm };
}

// ============================================================
// スコア計算
// ============================================================
export function calculateTokyoScores(
    G: TokyoGameState,
): { playerIndex: number; score: number; breakdown: TokyoScoreBreakdown }[] {
    const results: { playerIndex: number; score: number; breakdown: TokyoScoreBreakdown }[] = [];

    for (const pid of Object.keys(G.players)) {
        const p = G.players[pid];
        let buildingVP = 0;
        let bonusVP = 0;
        const buildingDetails: TokyoBuildingVPDetail[] = [];

        let farmCount = 0;
        let factoryCount = 0;
        let hasNagatacho = false;

        for (const slot of p.buildings) {
            const def = getTokyoCardDef(slot.card.defId);
            buildingVP += def.vp;
            if (def.tags.includes('farm')) farmCount++;
            if (def.tags.includes('factory')) factoryCount++;
            if (def.id === 'tk_nagatacho') hasNagatacho = true;
            buildingDetails.push({ name: def.name, baseVP: def.vp, bonusVP: 0 });
        }

        const consumablesInHand = p.hand.filter(isTokyoConsumable).length;

        // 終了時ボーナス（複数所有時は各カード独立に加点。永田町のみ免除上限5枚を共有）
        for (const slot of p.buildings) {
            const defId = slot.card.defId;
            if (defId === 'tk_bigsight' && consumablesInHand >= 4) {
                bonusVP += 22;
                buildingDetails.push({ name: 'ビッグサイトボーナス', baseVP: 0, bonusVP: 22 });
            } else if (defId === 'tk_ueno_zoo' && farmCount >= 3) {
                bonusVP += 24;
                buildingDetails.push({ name: '上野動物園ボーナス', baseVP: 0, bonusVP: 24 });
            } else if (defId === 'tk_shutoko' && factoryCount >= 3) {
                bonusVP += 24;
                buildingDetails.push({ name: '首都高ボーナス', baseVP: 0, bonusVP: 24 });
            } else if (defId === 'tk_azabudai' && p.workers >= 5) {
                const add = p.hadFiveWorkersAtR6End ? 28 : 18;
                bonusVP += add;
                buildingDetails.push({
                    name: p.hadFiveWorkersAtR6End ? '麻布台ヒルズボーナス（R6達成）' : '麻布台ヒルズボーナス',
                    baseVP: 0,
                    bonusVP: add,
                });
            }
        }

        const moneyVP = p.money;
        const rawDebts = p.unpaidDebts;
        const exemptedDebts = hasNagatacho ? Math.min(5, rawDebts) : 0;
        const effectiveDebts = Math.max(0, rawDebts - exemptedDebts);
        const debtVP = effectiveDebts * -3;
        const total = buildingVP + moneyVP + debtVP + bonusVP;

        results.push({
            playerIndex: parseInt(pid, 10),
            score: total,
            breakdown: {
                buildingVP,
                moneyVP,
                debtVP,
                bonusVP,
                total,
                buildingDetails,
                rawDebts,
                exemptedDebts,
                hasNagatacho,
            },
        });
    }

    const dist = (seat: number) => (seat - G.startPlayer + G.numPlayers) % G.numPlayers;
    return results.sort((a, b) => b.score - a.score || dist(a.playerIndex) - dist(b.playerIndex));
}

function recordRoundStats(G: TokyoGameState): void {
    const scores = calculateTokyoScores(G);
    const vpMap = new Map(scores.map(s => [String(s.playerIndex), s.score]));
    for (const pid of Object.keys(G.players)) {
        const p = G.players[pid];
        const currentVP = vpMap.get(pid) ?? 0;
        G.stats.players[pid].push({
            round: G.round,
            money: p.money,
            currentVP,
            vp: currentVP,
            buildingsCount: p.buildings.length,
            workers: p.workers,
            debts: p.unpaidDebts,
            handCount: p.hand.length,
        });
    }
}

// ============================================================
// ターン進行・給料日・ラウンド遷移
// ============================================================
function advanceTurnOrPhase(G: TokyoGameState, ctx: Ctx, events: any): void {
    G.pendingPlacement = null;
    G.telemetry.minHouseholdSeen = Math.min(G.telemetry.minHouseholdSeen, G.household);
    if (totalAvailableWorkers(G) === 0) {
        startPayday(G, ctx, events);
    } else {
        const next = findNextPlayer(G, ctx);
        if (next !== null) {
            G.activePlayer = parseInt(next, 10);
            events.endTurn({ next });
        }
    }
}

function resolvePaydayPayment(G: TokyoGameState, pid: string, pps: TokyoPaydayPlayerState): void {
    const p = G.players[pid];
    if (p.money >= pps.totalWage) {
        p.money -= pps.totalWage;
        G.household += pps.totalWage;
        pushLog(G, `P${parseInt(pid, 10) + 1}: 給料$${pps.totalWage}を支払い（残金$${p.money}）`);
        return;
    }
    const paid = p.money;
    G.household += paid;
    p.money = 0;
    const debt = pps.totalWage - paid;
    p.unpaidDebts += debt;
    pushLog(G, `P${parseInt(pid, 10) + 1}: 給料$${pps.totalWage}不足（$${paid}支払い、未払い$${debt}）`);
}

function advancePaydayPlayerStep(G: TokyoGameState, pid: string, pps: TokyoPaydayPlayerState): void {
    const p = G.players[pid];
    const excessCount = Math.max(0, p.hand.length - p.maxHandSize);
    pps.needsSelling = false;
    pps.selectedBuildingIndices = [];
    pps.excessCount = excessCount;
    pps.selectedIndices = [];
    if (excessCount > 0) {
        pps.step = 'cleanup';
        pps.confirmed = false;
    } else {
        pps.step = 'done';
        pps.confirmed = true;
    }
}

function syncPaydayTurnState(G: TokyoGameState): string | null {
    if (!G.paydayState) return null;
    const nextPending = Object.entries(G.paydayState.playerStates)
        .find(([, ps]) => !ps.confirmed && ps.step !== 'done');
    if (!nextPending) return null;
    const [nextPid, nextState] = nextPending;
    G.paydayState.currentPlayerIndex = parseInt(nextPid, 10);
    G.paydayState.totalWage = nextState.totalWage;
    G.paydayState.selectedBuildingIndices = [...nextState.selectedBuildingIndices];
    G.activePlayer = parseInt(nextPid, 10);
    return nextPid;
}

function startPayday(G: TokyoGameState, ctx: Ctx, events: any): void {
    G.phase = 'payday';
    const wage = getTokyoWagePerWorker(G.round);
    pushLog(G, `--- 給料日（賃金$${wage}/人） ---`);

    const playerStates: { [pid: string]: TokyoPaydayPlayerState } = {};
    for (let i = 0; i < G.numPlayers; i++) {
        const pid = String(i);
        const p = G.players[pid];
        const rawTotal = wage * p.workers;
        const discount = Math.min(rawTotal, Math.min(6, p.wageDiscountThisRound));
        const total = Math.max(0, rawTotal - discount);
        const ps: TokyoPaydayPlayerState = {
            step: 'payday',
            totalWage: total,
            wageDiscountApplied: discount,
            needsSelling: false,
            selectedBuildingIndices: [],
            excessCount: 0,
            selectedIndices: [],
            confirmed: false,
        };
        if (discount > 0) {
            pushLog(G, `P${i + 1}: [渋谷スタートアップ] 賃金総額-$${discount}（$${rawTotal}→$${total}）`);
        }

        if (p.money >= total) {
            resolvePaydayPayment(G, pid, ps);
            advancePaydayPlayerStep(G, pid, ps);
        } else {
            const hasSellable = p.buildings.some(b => !getTokyoCardDef(b.card.defId).unsellable);
            if (hasSellable) {
                ps.step = 'payday';
                ps.needsSelling = true;
            } else {
                resolvePaydayPayment(G, pid, ps);
                advancePaydayPlayerStep(G, pid, ps);
            }
        }
        playerStates[pid] = ps;
    }

    const firstPendingPid = Object.entries(playerStates).find(([, ps]) => !ps.confirmed && ps.step !== 'done')?.[0] ?? '0';
    G.paydayState = {
        wagePerWorker: wage,
        playerStates,
        currentPlayerIndex: parseInt(firstPendingPid, 10),
        totalWage: playerStates[firstPendingPid]?.totalWage ?? 0,
        selectedBuildingIndices: [],
    };
    G.activePlayer = parseInt(firstPendingPid, 10);

    const anyPending = Object.values(playerStates).some(ps => !ps.confirmed);
    if (!anyPending) {
        finishRound(G, ctx, events);
    } else {
        events.endTurn({ next: firstPendingPid });
    }
}

function finishRound(G: TokyoGameState, _ctx: Ctx, events: any): void {
    G.paydayState = null;

    // R6終了時点の5人達成フラグを記録（麻布台ヒルズ用）
    if (G.round === 6) {
        for (const pid of Object.keys(G.players)) {
            if (G.players[pid].workers >= 5) {
                G.players[pid].hadFiveWorkersAtR6End = true;
            }
        }
    }

    recordRoundStats(G);

    if (G.round >= 9) {
        G.finalScores = calculateTokyoScores(G);
        G.phase = 'gameEnd';
        pushLog(G, '=== ゲーム終了！ ===');
        return;
    }

    G.round += 1;
    const newWp = getRoundWorkplace(G.round, G.numPlayers);
    if (newWp) {
        G.publicWorkplaces.push(newWp);
    }

    for (const wp of G.publicWorkplaces) {
        wp.workers = [];
    }
    for (const pid of Object.keys(G.players)) {
        const p = G.players[pid];
        p.availableWorkers = p.workers;
        p.yamanoteUsedThisRound = false;
        p.wageDiscountThisRound = 0;
        p.revealedHandUids = [];
        for (const b of p.buildings) {
            b.workerPlaced = false;
            b.boughtThisRound = false;
        }
    }
    G.lastInfoLeak = null;
    G.phase = 'work';
    G.activePlayer = G.startPlayer;
    pushLog(G, `=== ラウンド ${G.round} 開始（賃金: $${getTokyoWagePerWorker(G.round)}, 家計: $${G.household}） ===`);
    if (newWp) {
        pushLog(G, `新職場[${newWp.name}]が追加された`);
    }
    events.endTurn({ next: String(G.startPlayer) });
}

// ============================================================
// 建物配置効果の実行（自社職場・売却公共職場・霞が関コピー共通）
// ============================================================
function executeTokyoBuildingEffect(
    G: TokyoGameState,
    ctx: Ctx,
    events: any,
    pid: string,
    defId: string,
    sourceBuildingIndex: number | null,
): void {
    const p = G.players[pid];
    const pNum = parseInt(pid, 10) + 1;

    switch (defId) {
        case 'tk_nerima_farm':
            drawConsumables(G, pid, 2);
            pushLog(G, `P${pNum}: [練馬の畑] 消費財を2枚引いた`);
            G.phase = 'work';
            advanceTurnOrPhase(G, ctx, events);
            return;

        case 'tk_jiro': {
            const count = p.hand.length === 0 ? 4 : 2;
            drawConsumables(G, pid, count);
            pushLog(G, `P${pNum}: [ラーメン二郎] 消費財を${count}枚引いた`);
            G.phase = 'work';
            advanceTurnOrPhase(G, ctx, events);
            return;
        }

        case 'tk_soba':
            G.phase = 'discard';
            G.discardState = {
                count: 1,
                reason: '立ち食いそば（手札1枚捨て→$8）',
                selectedIndices: [],
                callbackAction: 'cash_gain',
                callbackData: { amount: 8, label: '立ち食いそば' },
            };
            return;

        case 'tk_shimokitazawa':
            G.phase = 'build';
            G.buildState = {
                costReduction: 0,
                action: 'tk_shimokitazawa',
                selectedCardIndex: null,
            };
            return;

        case 'tk_info_leak': {
            const drawn = drawBuildingCards(G, 3);
            p.hand.push(...drawn);
            p.revealedHandUids = p.hand.map(c => c.uid);
            G.lastInfoLeak = {
                round: G.round,
                playerId: pid,
                cardDefIds: p.hand.map(c => c.defId),
            };
            G.telemetry.infoLeakUses += 1;
            const names = p.hand.map(c => getTokyoCardDef(c.defId).name).join('・');
            pushLog(G, `P${pNum}: [情報流出] ${describeDrawnCards(drawn)}を引き、手札を公開した（${names}）`);
            G.phase = 'discard';
            G.discardState = {
                count: 1,
                reason: '情報流出（1枚捨てる）',
                selectedIndices: [],
                callbackAction: 'info_leak_finish',
                callbackData: {},
            };
            return;
        }

        case 'tk_ota_factory':
            G.phase = 'discard';
            G.discardState = {
                count: 2,
                reason: '大田区の町工場（手札2枚捨て→4枚引く）',
                selectedIndices: [],
                callbackAction: 'draw_buildings',
                callbackData: { drawCount: 4, label: '大田区の町工場' },
            };
            return;

        case 'tk_toyosu': {
            const hasConsumable = p.hand.some(isTokyoConsumable);
            const count = hasConsumable ? 3 : 2;
            drawConsumables(G, pid, count);
            pushLog(G, `P${pNum}: [豊洲市場] 消費財を${count}枚引いた`);
            G.phase = 'work';
            advanceTurnOrPhase(G, ctx, events);
            return;
        }

        case 'tk_shibuya_scramble':
            G.telemetry.shibuyaScrambleUses += 1;
            G.phase = 'discard';
            G.discardState = {
                count: 1,
                reason: '渋谷スクランブル（手札1枚捨て→$16・未払い1枚）',
                selectedIndices: [],
                callbackAction: 'shibuya_scramble',
                callbackData: {},
            };
            return;

        case 'tk_akihabara': {
            const emptyBefore = p.hand.length === 0;
            const drawn = drawBuildingCards(G, 1);
            p.hand.push(...drawn);
            const consCount = emptyBefore ? 2 : 1;
            drawConsumables(G, pid, consCount);
            pushLog(G, `P${pNum}: [秋葉原電気街] ${describeDrawnCards(drawn)}と消費財${consCount}枚を引いた`);
            G.phase = 'work';
            advanceTurnOrPhase(G, ctx, events);
            return;
        }

        case 'tk_kasumigaseki': {
            const targets = getKasumigasekiTargets(G, pid);
            G.telemetry.kasumigasekiUses += 1;
            G.phase = 'kasumigaseki';
            G.kasumigasekiState = { targets };
            return;
        }

        case 'tk_yamanote': {
            const eligible = getYamanoteEligibleIndices(p, sourceBuildingIndex);
            p.yamanoteUsedThisRound = true;
            if (G.pendingPlacement) G.pendingPlacement.yamanoteMarked = true;
            G.telemetry.yamanoteUses += 1;
            if (eligible.length === 1) {
                const idx = eligible[0];
                const slot = p.buildings[idx];
                slot.workerPlaced = false;
                p.availableWorkers += 1;
                const drawn = drawBuildingCards(G, 1);
                p.hand.push(...drawn);
                pushLog(G, `P${pNum}: [山手線] [${getTokyoCardDef(slot.card.defId).name}]から労働者を手元に戻し、${describeDrawnCards(drawn)}を引いた`);
                G.phase = 'work';
                advanceTurnOrPhase(G, ctx, events);
            } else {
                G.phase = 'yamanote';
                G.yamanoteState = { eligibleBuildingIndices: eligible };
            }
            return;
        }

        case 'tk_roppongi': {
            const sold = getRoppongiSoldWorkplaces(G);
            if (sold.length === 0) {
                G.household -= 8;
                p.money += 8;
                G.telemetry.roppongiFallbacks += 1;
                pushLog(G, `P${pNum}: [六本木ヒルズ] 対象の職場がなく、家計から$8を得た`);
                G.phase = 'work';
                advanceTurnOrPhase(G, ctx, events);
                return;
            }
            const options = getRoppongiAffordableOptions(G, p);
            G.phase = 'roppongi';
            G.roppongiState = { options };
            return;
        }

        case 'tk_towaman': {
            const eligible = getTowamanEligibleDemolishIndices(p, sourceBuildingIndex);
            G.phase = 'towaman';
            G.towamanState = {
                eligibleDemolishIndices: eligible,
                selectedDemolishIndex: eligible.length === 1 ? eligible[0] : null,
            };
            return;
        }

        case 'tk_yoyogi': {
            const need = Math.max(0, 5 - p.hand.length);
            drawConsumables(G, pid, need);
            pushLog(G, `P${pNum}: [代々木公園] 消費財を${need}枚引いた（手札${p.hand.length}枚）`);
            G.phase = 'work';
            advanceTurnOrPhase(G, ctx, events);
            return;
        }

        case 'tk_tsukiji': {
            const inc = getTsukijiIncome(p);
            G.household -= inc;
            p.money += inc;
            pushLog(G, `P${pNum}: [築地場外] 家計から$${inc}を得た`);
            G.phase = 'work';
            advanceTurnOrPhase(G, ctx, events);
            return;
        }

        case 'tk_keihin':
            G.phase = 'discard';
            G.discardState = {
                count: 3,
                reason: '京浜工業地帯（手札3枚捨て→6枚引く）',
                selectedIndices: [],
                callbackAction: 'draw_buildings',
                callbackData: { drawCount: 6, label: '京浜工業地帯' },
            };
            return;

        case 'tk_marunouchi':
            G.phase = 'dualConstruction';
            G.buildState = { costReduction: 0, action: 'tk_marunouchi', selectedCardIndex: null };
            G.dualConstructionState = { selectedCardIndices: [] };
            return;

        case 'tk_kabukicho':
            G.phase = 'discard';
            G.discardState = {
                count: 2,
                reason: '歌舞伎町（手札2枚捨て→$22）',
                selectedIndices: [],
                callbackAction: 'kabukicho',
                callbackData: {},
            };
            return;

        case 'tk_shibuya_startup': {
            const drawn = drawBuildingCards(G, 2);
            p.hand.push(...drawn);
            const prev = p.wageDiscountThisRound;
            p.wageDiscountThisRound = Math.min(6, prev + 6);
            pushLog(G, `P${pNum}: [渋谷スタートアップ] ${describeDrawnCards(drawn)}を引き、このラウンドの賃金総額を$${p.wageDiscountThisRound}減らす`);
            G.phase = 'work';
            advanceTurnOrPhase(G, ctx, events);
            return;
        }

        case 'tk_ginza':
            G.phase = 'discard';
            G.discardState = {
                count: 2,
                reason: '銀座（手札2枚捨て→$26）',
                selectedIndices: [],
                callbackAction: 'cash_gain',
                callbackData: { amount: 26, label: '銀座' },
            };
            return;

        case 'tk_haneda': {
            const drawn = drawBuildingCards(G, 4);
            p.hand.push(...drawn);
            pushLog(G, `P${pNum}: [羽田空港] ${describeDrawnCards(drawn)}を引いた`);
            G.phase = 'work';
            advanceTurnOrPhase(G, ctx, events);
            return;
        }
    }
}

// ============================================================
// Boardgame.io Game 定義
// ============================================================
/** 席ごとの見え方（オンライン対戦用）。他の人の非公開の手札・山札の中身・配りの乱数を隠す */
export function tokyoPlayerView(G: TokyoGameState, ctx: Pick<Ctx, 'currentPlayer'>, playerID: string | null | undefined): TokyoGameState {
    // 席の指定がない（ローカル対戦・ホスト内部）ときはそのまま。無印などの playerView と同じ扱い
    if (!playerID) return G;
    const me = String(playerID);
    const filtered = JSON.parse(JSON.stringify(G)) as TokyoGameState;
    for (const pid of Object.keys(filtered.players)) {
        if (pid === me) continue;
        const p = filtered.players[pid];
        // 情報流出で公開中のカードと、消費財か建物かの区別（裏面で分かる）だけを残す
        const revealed = new Set(p.revealedHandUids ?? []);
        p.hand = p.hand.map(c => (revealed.has(c.uid) || c.defId === TOKYO_CONSUMABLE_DEF_ID)
            ? c
            : { uid: c.uid, defId: 'HIDDEN' });
    }
    filtered.deck = filtered.deck.map(() => ({ uid: 'x', defId: 'HIDDEN' }));
    // 乱数の種があれば山札の並びを計算できるため、どの席にも渡さない
    delete filtered.dealRuntime;
    delete filtered.seed;
    if (me !== String(ctx.currentPlayer)) {
        // 手番の人の選択途中の状態（手札の何枚目を選んだか等）は、本人にだけ見せる
        filtered.discardState = null;
        filtered.buildState = null;
        filtered.dualConstructionState = null;
        filtered.kasumigasekiState = null;
        filtered.yamanoteState = null;
        filtered.roppongiState = null;
        filtered.towamanState = null;
    }
    return filtered;
}

export function createTokyoGame(seed?: number, playerNamesInput?: Record<string, string>, options?: { isOnline?: boolean }): Game<TokyoGameState> {
    const game = createTokyoGameDefinition(seed, playerNamesInput, options);
    if (!options?.isOnline || !game.moves) return game;
    // オンライン：各席の見え方では山札・他人の手札が隠れているため、手は席の側で先回り実行せず、ホストだけで実行する
    const hostOnlyMoves: Record<string, any> = {};
    for (const [name, fn] of Object.entries(game.moves)) {
        hostOnlyMoves[name] = (typeof fn === 'function' ? { move: fn, client: false } : { ...(fn as object), client: false }) as any;
    }
    return { ...game, moves: hostOnlyMoves };
}

function createTokyoGameDefinition(seed?: number, playerNamesInput?: Record<string, string>, options?: { isOnline?: boolean }): Game<TokyoGameState> {
    return {
        name: 'national-economy-tokyo',
        turn: {
            order: {
                first: ({ G }: { G: TokyoGameState }) => G.startPlayer,
                next: ({ ctx }: { ctx: Ctx }) => (ctx.playOrderPos + 1) % ctx.numPlayers,
            },
        },
        setup: ({ ctx }): TokyoGameState => {
            _tokyoUid = 0;
            const dealRuntime = Number.isInteger(seed) ? { rng: (seed as number) >>> 0, uid: 0 } : undefined;
            const deck = buildTokyoDeck(dealRuntime);
            const initialStartPlayer = Math.floor(dealRandom(dealRuntime) * ctx.numPlayers);

            const players: { [k: string]: TokyoPlayerState } = {};
            const playerNames: Record<string, string> = {};
            const stats: TokyoStats = { players: {} };

            for (let i = 0; i < ctx.numPlayers; i++) {
                const pid = String(i);
                const startMoney = 5 + ((i - initialStartPlayer + ctx.numPlayers) % ctx.numPlayers);
                players[pid] = {
                    hand: deck.splice(0, 3),
                    money: startMoney,
                    workers: 2,
                    availableWorkers: 2,
                    buildings: [],
                    unpaidDebts: 0,
                    maxHandSize: 5,
                    maxWorkers: 5,
                    vpTokens: 0,
                    robotWorkers: 0,
                    yamanoteUsedThisRound: false,
                    wageDiscountThisRound: 0,
                    hadFiveWorkersAtR6End: false,
                    revealedHandUids: [],
                };
                playerNames[pid] = playerNamesInput?.[pid]?.trim() || (i === 0 ? 'あなた' : `CPU ${i}`);
                stats.players[pid] = [];
            }

            const telemetry: TokyoTelemetry = {
                totalActions: 0,
                publicSoldUses: 0,
                universityUsesR6: 0,
                universityUsesR7Plus: 0,
                shinjukuUses: 0,
                kasumigasekiUses: 0,
                yamanoteUses: 0,
                roppongiBuyouts: 0,
                roppongiTotalVP: 0,
                roppongiTotalPaid: 0,
                roppongiFallbacks: 0,
                towamanUses: 0,
                towamanTotalBeforeVP: 0,
                towamanTotalAfterVP: 0,
                shibuyaScrambleUses: 0,
                infoLeakUses: 0,
                minHouseholdSeen: 0,
            };

            return {
                version: 'tokyo',
                ...(dealRuntime && { dealRuntime }),
                ...(seed !== undefined && { seed }),
                players,
                playerNames,
                publicWorkplaces: createInitialWorkplaces(ctx.numPlayers),
                household: 0,
                round: 1,
                phase: 'work',
                startPlayer: initialStartPlayer,
                initialStartPlayer,
                deck,
                discard: [],
                consumableCounter: 0,
                numPlayers: ctx.numPlayers,
                discardState: null,
                buildState: null,
                dualConstructionState: null,
                shinjukuState: null,
                designOfficeState: null,
                cleanupState: null,
                kasumigasekiState: null,
                yamanoteState: null,
                roppongiState: null,
                towamanState: null,
                paydayState: null,
                pendingPlacement: null,
                activePlayer: initialStartPlayer,
                log: [{ text: `=== ラウンド 1 開始（${ctx.numPlayers}人プレイ / トウキョウ） ===`, round: 1 }],
                lastPlacementEvent: null,
                lastInfoLeak: null,
                finalScores: null,
                isOnline: !!options?.isOnline,
                stats,
                telemetry,
            };
        },

        moves: {
            // ------------------------------------------------
            // 1. 公共職場に労働者を配置
            // ------------------------------------------------
            placeWorker: ({ G, ctx, events, playerID }, workplaceId: string) => {
                if (G.phase !== 'work') return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                const wp = G.publicWorkplaces.find(w => w.id === workplaceId);
                if (!wp || !canPlaceTokyoPublicWorkplace(G, pid, wp)) return INVALID_MOVE;

                const pNum = parseInt(pid, 10) + 1;
                wp.workers.push(parseInt(pid, 10));
                p.availableWorkers -= 1;
                G.pendingPlacement = { pid, kind: 'public', workplaceId };
                recordPlacement(G, pid, 'placeWorker', workplaceId, wp.name);

                if (wp.fromBuilding && wp.fromBuildingDefId) {
                    G.telemetry.publicSoldUses += 1;
                    pushLog(G, `P${pNum}が[${wp.name}]に配置`);
                    executeTokyoBuildingEffect(G, ctx, events, pid, wp.fromBuildingDefId, null);
                    return;
                }

                switch (wp.specialEffect) {
                    case 'start_player_draw': {
                        G.startPlayer = parseInt(pid, 10);
                        const drawn = drawBuildingCards(G, 1);
                        p.hand.push(...drawn);
                        pushLog(G, `P${pNum}が[採石場]に配置（${describeDrawnCards(drawn)}を引き、スタートプレイヤーになった）`);
                        advanceTurnOrPhase(G, ctx, events);
                        return;
                    }

                    case 'draw1': {
                        const drawn = drawBuildingCards(G, 1);
                        p.hand.push(...drawn);
                        pushLog(G, `P${pNum}が[鉱山]に配置（${describeDrawnCards(drawn)}を引いた）`);
                        advanceTurnOrPhase(G, ctx, events);
                        return;
                    }

                    case 'hire_worker':
                        p.workers = Math.min(p.maxWorkers, p.workers + 1);
                        pushLog(G, `P${pNum}が[学校]に配置（労働者${p.workers}人・次ラウンドから）`);
                        advanceTurnOrPhase(G, ctx, events);
                        return;

                    case 'expand4':
                        p.workers = Math.max(p.workers, 4);
                        pushLog(G, `P${pNum}が[高等学校]に配置（労働者を4人に・次ラウンドから）`);
                        advanceTurnOrPhase(G, ctx, events);
                        return;

                    case 'expand5':
                        p.workers = Math.max(p.workers, 5);
                        if (G.round === 6) G.telemetry.universityUsesR6 += 1;
                        else G.telemetry.universityUsesR7Plus += 1;
                        pushLog(G, `P${pNum}が[大学]に配置（労働者を5人に・次ラウンドから）`);
                        advanceTurnOrPhase(G, ctx, events);
                        return;

                    case 'hire_immediate':
                        p.workers = Math.min(p.maxWorkers, p.workers + 1);
                        p.availableWorkers += 1;
                        pushLog(G, `P${pNum}が[専門学校]に配置（労働者${p.workers}人・このラウンドから使用可）`);
                        advanceTurnOrPhase(G, ctx, events);
                        return;

                    case 'build':
                        pushLog(G, `P${pNum}が[${wp.name}]に配置`);
                        G.phase = 'build';
                        G.buildState = { costReduction: 0, action: 'build', selectedCardIndex: null };
                        return;

                    case 'shinjuku': {
                        G.telemetry.shinjukuUses += 1;
                        const revealed = revealForShinjuku(G, 3);
                        if (revealed.length === 0) {
                            pushLog(G, `P${pNum}が[新宿駅]に配置（山札・捨て札にカードなし）`);
                            advanceTurnOrPhase(G, ctx, events);
                            return;
                        }
                        if (revealed.length === 1) {
                            p.hand.push(revealed[0]);
                            pushLog(G, `P${pNum}が[新宿駅]に配置（1枚公開し[${getTokyoCardDef(revealed[0].defId).name}]を手札に加えた）`);
                            advanceTurnOrPhase(G, ctx, events);
                            return;
                        }
                        const names = revealed.map(c => getTokyoCardDef(c.defId).name).join('・');
                        pushLog(G, `P${pNum}が[新宿駅]に配置（${revealed.length}枚公開: ${names}）`);
                        G.phase = 'shinjuku';
                        G.shinjukuState = { revealedCards: revealed };
                        G.designOfficeState = { revealedCards: revealed };
                        return;
                    }
                }

                const sale = parseSellEffect(wp.specialEffect);
                if (sale) {
                    pushLog(G, `P${pNum}が[${wp.name}]に配置`);
                    G.phase = 'discard';
                    G.discardState = {
                        count: sale.count,
                        reason: `${wp.name}（${sale.count}枚捨て→$${sale.amount}）`,
                        selectedIndices: [],
                        callbackAction: 'cash_gain',
                        callbackData: { amount: sale.amount, label: wp.name },
                    };
                    return;
                }

                return INVALID_MOVE;
            },

            // ------------------------------------------------
            // 2. 自分の建物に労働者を配置（インデックスまたはcard.uid両対応）
            // ------------------------------------------------
            placeWorkerOnBuilding: ({ G, ctx, events, playerID }, target: number | string) => {
                if (G.phase !== 'work') return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                const buildingIndex = typeof target === 'string'
                    ? p.buildings.findIndex(b => b.card.uid === target)
                    : target;
                if (!isValidIndex(buildingIndex, p.buildings.length)) return INVALID_MOVE;
                if (!canPlaceTokyoOwnBuilding(G, pid, buildingIndex)) return INVALID_MOVE;

                const slot = p.buildings[buildingIndex];
                const def = getTokyoCardDef(slot.card.defId);

                slot.workerPlaced = true;
                p.availableWorkers -= 1;
                G.pendingPlacement = { pid, kind: 'building', buildingUid: slot.card.uid };
                recordPlacement(G, pid, 'placeWorkerOnBuilding', slot.card.uid, def.name);
                pushLog(G, `P${parseInt(pid, 10) + 1}が自分の[${def.name}]に配置`);
                executeTokyoBuildingEffect(G, ctx, events, pid, def.id, buildingIndex);
            },

            // ------------------------------------------------
            // 3. 新宿駅：公開3枚から1枚選択
            // ------------------------------------------------
            pickShinjukuCard: ({ G, ctx, events, playerID }, cardIndex: number) => {
                if (G.phase !== 'shinjuku' || !G.shinjukuState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const revealed = G.shinjukuState.revealedCards;
                if (!isValidIndex(cardIndex, revealed.length)) return INVALID_MOVE;

                const p = G.players[pid];
                const picked = revealed[cardIndex];
                p.hand.push(picked);
                revealed.forEach((c, i) => {
                    if (i !== cardIndex) discardCard(G, c);
                });
                pushLog(G, `P${parseInt(pid, 10) + 1}: [新宿駅] [${getTokyoCardDef(picked.defId).name}]を手札に加えた`);
                G.shinjukuState = null;
                G.designOfficeState = null;
                G.phase = 'work';
                advanceTurnOrPhase(G, ctx, events);
            },

            selectDesignOfficeCard: ({ G, ctx, events, playerID }, cardIndex: number) => {
                if (G.phase !== 'shinjuku' || !G.shinjukuState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const revealed = G.shinjukuState.revealedCards;
                if (!isValidIndex(cardIndex, revealed.length)) return INVALID_MOVE;

                const p = G.players[pid];
                const picked = revealed[cardIndex];
                p.hand.push(picked);
                revealed.forEach((c, i) => {
                    if (i !== cardIndex) discardCard(G, c);
                });
                pushLog(G, `P${parseInt(pid, 10) + 1}: [新宿駅] [${getTokyoCardDef(picked.defId).name}]を手札に加えた`);
                G.shinjukuState = null;
                G.designOfficeState = null;
                G.phase = 'work';
                advanceTurnOrPhase(G, ctx, events);
            },

            // ------------------------------------------------
            // 4. 霞が関：コピーする他プレイヤー職場を選択
            // ------------------------------------------------
            selectKasumigasekiTarget: ({ G, ctx, events, playerID }, targetIndex: number) => {
                if (G.phase !== 'kasumigaseki' || !G.kasumigasekiState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                if (!isValidIndex(targetIndex, G.kasumigasekiState.targets.length)) return INVALID_MOVE;
                const target = G.kasumigasekiState.targets[targetIndex];
                if (!target) return INVALID_MOVE;

                pushLog(
                    G,
                    `P${parseInt(pid, 10) + 1}: [霞が関] P${parseInt(target.ownerPid, 10) + 1}の[${target.cardName}]の効果を使った`,
                );
                G.kasumigasekiState = null;
                executeTokyoBuildingEffect(G, ctx, events, pid, target.defId, null);
            },

            // ------------------------------------------------
            // 5. 山手線：労働者を戻す自社建物を選択
            // ------------------------------------------------
            selectYamanoteBuilding: ({ G, ctx, events, playerID }, buildingIndex: number) => {
                if (G.phase !== 'yamanote' || !G.yamanoteState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(buildingIndex, p.buildings.length)) return INVALID_MOVE;
                if (!G.yamanoteState.eligibleBuildingIndices.includes(buildingIndex)) return INVALID_MOVE;

                const slot = p.buildings[buildingIndex];
                slot.workerPlaced = false;
                p.availableWorkers += 1;
                const drawn = drawBuildingCards(G, 1);
                p.hand.push(...drawn);
                pushLog(
                    G,
                    `P${parseInt(pid, 10) + 1}: [山手線] [${getTokyoCardDef(slot.card.defId).name}]から労働者を手元に戻し、${describeDrawnCards(drawn)}を引いた`,
                );
                G.yamanoteState = null;
                G.phase = 'work';
                advanceTurnOrPhase(G, ctx, events);
            },

            // ------------------------------------------------
            // 6. 六本木ヒルズ：買収する公共建物を選択
            // ------------------------------------------------
            selectRoppongiBuyout: ({ G, ctx, events, playerID }, workplaceId: string) => {
                if (G.phase !== 'roppongi' || !G.roppongiState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const option = G.roppongiState.options.find(o => o.workplaceId === workplaceId);
                if (!option) return INVALID_MOVE;

                const p = G.players[pid];
                const wpIdx = G.publicWorkplaces.findIndex(w => w.id === workplaceId);
                if (wpIdx < 0) return INVALID_MOVE;
                const wp = G.publicWorkplaces[wpIdx];

                p.money -= option.price; // 銀行へ支払い（家計には戻さない）
                G.publicWorkplaces.splice(wpIdx, 1);
                p.buildings.push({
                    card: { uid: wp.fromBuildingUid ?? nextUid(G.dealRuntime), defId: option.defId },
                    workerPlaced: false,
                    boughtThisRound: true, // 当ラウンド使用不可・山手線回収不可
                });

                G.telemetry.roppongiBuyouts += 1;
                G.telemetry.roppongiTotalVP += option.vp;
                G.telemetry.roppongiTotalPaid += option.price;
                pushLog(
                    G,
                    `P${parseInt(pid, 10) + 1}: [六本木ヒルズ] [${option.name}]（資産価値${option.vp}）を$${option.price}で買い取った`,
                );
                G.roppongiState = null;
                G.phase = 'work';
                advanceTurnOrPhase(G, ctx, events);
            },

            // ------------------------------------------------
            // 7. タワマン再開発：解体建物選択 → 手札無料建設
            // ------------------------------------------------
            selectTowamanDemolish: ({ G, ctx, playerID }, buildingIndex: number) => {
                if (G.phase !== 'towaman' || !G.towamanState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(buildingIndex, p.buildings.length)) return INVALID_MOVE;
                if (!G.towamanState.eligibleDemolishIndices.includes(buildingIndex)) return INVALID_MOVE;
                G.towamanState.selectedDemolishIndex = buildingIndex;
            },

            confirmTowamanBuild: ({ G, ctx, events, playerID }, demolishBuildingIndex: number, handCardIndex: number) => {
                if (G.phase !== 'towaman' || !G.towamanState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(demolishBuildingIndex, p.buildings.length)) return INVALID_MOVE;
                if (!isValidIndex(handCardIndex, p.hand.length)) return INVALID_MOVE;
                if (!G.towamanState.eligibleDemolishIndices.includes(demolishBuildingIndex)) return INVALID_MOVE;

                const validHands = getTowamanBuildCandidates(p, demolishBuildingIndex);
                if (!validHands.includes(handCardIndex)) return INVALID_MOVE;

                const [demolishedSlot] = p.buildings.splice(demolishBuildingIndex, 1);
                const demoDef = getTokyoCardDef(demolishedSlot.card.defId);
                discardCard(G, demolishedSlot.card);

                const [builtCard] = p.hand.splice(handCardIndex, 1);
                const builtDef = getTokyoCardDef(builtCard.defId);
                p.buildings.push({ card: builtCard, workerPlaced: false });
                pruneRevealedUids(p);

                G.telemetry.towamanUses += 1;
                G.telemetry.towamanTotalBeforeVP += demoDef.vp;
                G.telemetry.towamanTotalAfterVP += builtDef.vp;
                pushLog(
                    G,
                    `P${parseInt(pid, 10) + 1}: [タワマン再開発] [${demoDef.name}]を捨て、[${builtDef.name}]を無料で建てた`,
                );
                G.towamanState = null;
                G.phase = 'work';
                advanceTurnOrPhase(G, ctx, events);
            },

            // ------------------------------------------------
            // 8. 通常建設（大工・下北沢の古着屋）
            // ------------------------------------------------
            selectBuildCard: ({ G, ctx, events, playerID }, cardIndex: number) => {
                if (G.phase !== 'build' || !G.buildState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(cardIndex, p.hand.length)) return INVALID_MOVE;
                const card = p.hand[cardIndex];
                if (!card || isTokyoConsumable(card)) return INVALID_MOVE;

                const cost = getTokyoConstructionCost(p, card.defId, G.buildState.costReduction);
                if (p.hand.length - 1 < cost) return INVALID_MOVE;

                const action = G.buildState.action;
                if (cost === 0) {
                    const [built] = p.hand.splice(cardIndex, 1);
                    p.buildings.push({ card: built, workerPlaced: false });
                    pruneRevealedUids(p);
                    const def = getTokyoCardDef(built.defId);
                    pushLog(G, `P${parseInt(pid, 10) + 1}: [${def.name}]を建てた（コスト0）`);
                    if (action === 'tk_shimokitazawa') {
                        drawConsumables(G, pid, 1);
                        pushLog(G, `P${parseInt(pid, 10) + 1}: [下北沢の古着屋] 消費財を1枚引いた`);
                    }
                    G.buildState = null;
                    G.phase = 'work';
                    advanceTurnOrPhase(G, ctx, events);
                    return;
                }

                G.phase = 'discard';
                G.discardState = {
                    count: cost,
                    reason: `[${getTokyoCardDef(card.defId).name}]の建設コスト（${cost}枚捨てる）`,
                    selectedIndices: [],
                    callbackAction: 'build_cost',
                    callbackData: { cardUid: card.uid, buildAction: action },
                    excludeCardUid: card.uid,
                };
            },

            // ------------------------------------------------
            // 9. 丸の内オフィス：2枚同時建設
            // ------------------------------------------------
            toggleDualConstructionCard: ({ G, ctx, playerID }, cardIndex: number) => {
                if (G.phase !== 'dualConstruction' || !G.dualConstructionState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(cardIndex, p.hand.length)) return INVALID_MOVE;
                const card = p.hand[cardIndex];
                if (!card || isTokyoConsumable(card)) return INVALID_MOVE;

                const sel = G.dualConstructionState.selectedCardIndices;
                const pos = sel.indexOf(cardIndex);
                if (pos >= 0) {
                    sel.splice(pos, 1);
                } else if (sel.length < 2) {
                    sel.push(cardIndex);
                }
            },

            confirmDualConstruction: ({ G, ctx, events, playerID }) => {
                if (G.phase !== 'dualConstruction' || !G.dualConstructionState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const sel = G.dualConstructionState.selectedCardIndices;
                const p = G.players[pid];
                if (sel.length !== 2 || !hasUniqueValidIndices(sel, p.hand.length)) return INVALID_MOVE;

                const totalCost = getMarunouchiPairCost(p, sel[0], sel[1]);
                if (p.hand.length - 2 < totalCost) return INVALID_MOVE;

                const c1 = p.hand[sel[0]];
                const c2 = p.hand[sel[1]];
                if (totalCost === 0) {
                    const sorted = [...sel].sort((a, b) => b - a);
                    for (const idx of sorted) {
                        const [built] = p.hand.splice(idx, 1);
                        p.buildings.push({ card: built, workerPlaced: false });
                    }
                    pruneRevealedUids(p);
                    pushLog(
                        G,
                        `P${parseInt(pid, 10) + 1}: [丸の内オフィス] [${getTokyoCardDef(c1.defId).name}]と[${getTokyoCardDef(c2.defId).name}]を同時に建てた`,
                    );
                    if (p.hand.length === 0) {
                        const drawn = drawBuildingCards(G, 3);
                        p.hand.push(...drawn);
                        pushLog(G, `P${parseInt(pid, 10) + 1}: [丸の内オフィス] 手札が無くなり${describeDrawnCards(drawn)}を引いた`);
                    }
                    G.dualConstructionState = null;
                    G.buildState = null;
                    G.phase = 'work';
                    advanceTurnOrPhase(G, ctx, events);
                    return;
                }

                G.phase = 'discard';
                G.discardState = {
                    count: totalCost,
                    reason: `丸の内オフィスの建設コスト（${totalCost}枚捨てる）`,
                    selectedIndices: [],
                    callbackAction: 'dual_build_cost',
                    callbackData: { uid1: c1.uid, uid2: c2.uid },
                    excludeCardUids: [c1.uid, c2.uid],
                };
            },

            // ------------------------------------------------
            // 10. 捨て札選択（共通）
            // ------------------------------------------------
            toggleDiscardCard: ({ G, ctx, playerID }, cardIndex: number) => {
                if (G.phase !== 'discard' || !G.discardState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(cardIndex, p.hand.length)) return INVALID_MOVE;
                const card = p.hand[cardIndex];
                if (!card) return INVALID_MOVE;
                if (G.discardState.excludeCardUid === card.uid) return INVALID_MOVE;
                if (G.discardState.excludeCardUids?.includes(card.uid)) return INVALID_MOVE;

                const sel = G.discardState.selectedIndices;
                const pos = sel.indexOf(cardIndex);
                if (pos >= 0) {
                    sel.splice(pos, 1);
                } else if (sel.length < G.discardState.count) {
                    sel.push(cardIndex);
                }
            },

            backFromDiscard: ({ G, ctx, playerID }) => {
                if (G.phase !== 'discard' || !G.discardState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                if (G.discardState.callbackAction === 'build_cost' && G.buildState) {
                    G.discardState = null;
                    G.phase = 'build';
                    return;
                }
                if (G.discardState.callbackAction === 'dual_build_cost' && G.dualConstructionState) {
                    G.discardState = null;
                    G.phase = 'dualConstruction';
                    return;
                }
                return INVALID_MOVE;
            },

            confirmDiscard: ({ G, ctx, events, playerID }) => {
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];

                // Board.tsx 互換: 給料日後の手札整理ステップでも confirmDiscard を受ける
                if (G.phase === 'payday' && G.paydayState) {
                    const pps = G.paydayState.playerStates[pid];
                    if (!pps || pps.step !== 'cleanup' || pps.confirmed) return INVALID_MOVE;
                    if (pps.selectedIndices.length !== pps.excessCount || !hasUniqueValidIndices(pps.selectedIndices, p.hand.length)) {
                        return INVALID_MOVE;
                    }
                    const sorted = [...pps.selectedIndices].sort((a, b) => b - a);
                    for (const idx of sorted) {
                        const [removed] = p.hand.splice(idx, 1);
                        if (removed) discardCard(G, removed);
                    }
                    pruneRevealedUids(p);
                    pps.step = 'done';
                    pps.confirmed = true;
                    pps.selectedIndices = [];
                    const nextPid = syncPaydayTurnState(G);
                    if (!nextPid) finishRound(G, ctx, events);
                    else events.endTurn({ next: nextPid });
                    return;
                }

                if (G.phase !== 'discard' || !G.discardState) return INVALID_MOVE;
                const ds = G.discardState;
                if (ds.selectedIndices.length !== ds.count || !hasUniqueValidIndices(ds.selectedIndices, p.hand.length)) {
                    return INVALID_MOVE;
                }
                for (const idx of ds.selectedIndices) {
                    const c = p.hand[idx];
                    if (ds.excludeCardUid === c.uid || ds.excludeCardUids?.includes(c.uid)) return INVALID_MOVE;
                }
                const pNum = parseInt(pid, 10) + 1;
                const sorted = [...ds.selectedIndices].sort((a, b) => b - a);
                for (const idx of sorted) {
                    const [removed] = p.hand.splice(idx, 1);
                    if (removed) discardCard(G, removed);
                }
                pruneRevealedUids(p);

                const action = ds.callbackAction;
                const data = ds.callbackData;
                G.discardState = null;

                if (action === 'cash_gain') {
                    const amount = Number(data.amount);
                    G.household -= amount;
                    p.money += amount;
                    pushLog(G, `P${pNum}: [${data.label}] 家計から$${amount}を得た`);
                } else if (action === 'draw_buildings') {
                    const drawCount = Number(data.drawCount);
                    const drawn = drawBuildingCards(G, drawCount);
                    p.hand.push(...drawn);
                    pushLog(G, `P${pNum}: [${data.label}] ${describeDrawnCards(drawn)}を引いた`);
                } else if (action === 'shibuya_scramble') {
                    G.household -= 16;
                    p.money += 16;
                    p.unpaidDebts += 1;
                    pushLog(G, `P${pNum}: [渋谷スクランブル] 家計から$16を得て、未払い賃金カードを1枚受け取った（計${p.unpaidDebts}枚）`);
                } else if (action === 'kabukicho') {
                    G.household -= 22;
                    p.money += 22;
                    if (p.hand.length === 0) {
                        drawConsumables(G, pid, 2);
                        pushLog(G, `P${pNum}: [歌舞伎町] 家計から$22を得て、手札が無くなり消費財を2枚引いた`);
                    } else {
                        pushLog(G, `P${pNum}: [歌舞伎町] 家計から$22を得た`);
                    }
                } else if (action === 'info_leak_finish') {
                    pushLog(G, `P${pNum}: [情報流出] 手札を1枚捨てた`);
                } else if (action === 'build_cost') {
                    const cardUid = String(data.cardUid);
                    const buildIdx = p.hand.findIndex(c => c.uid === cardUid);
                    if (buildIdx >= 0) {
                        const [built] = p.hand.splice(buildIdx, 1);
                        p.buildings.push({ card: built, workerPlaced: false });
                        pruneRevealedUids(p);
                        const def = getTokyoCardDef(built.defId);
                        pushLog(G, `P${pNum}: [${def.name}]を建てた`);
                    }
                    if (data.buildAction === 'tk_shimokitazawa') {
                        drawConsumables(G, pid, 1);
                        pushLog(G, `P${pNum}: [下北沢の古着屋] 消費財を1枚引いた`);
                    }
                    G.buildState = null;
                } else if (action === 'dual_build_cost') {
                    const uid1 = String(data.uid1);
                    const uid2 = String(data.uid2);
                    const builtNames: string[] = [];
                    for (const u of [uid1, uid2]) {
                        const idx = p.hand.findIndex(c => c.uid === u);
                        if (idx >= 0) {
                            const [built] = p.hand.splice(idx, 1);
                            p.buildings.push({ card: built, workerPlaced: false });
                            builtNames.push(getTokyoCardDef(built.defId).name);
                        }
                    }
                    pruneRevealedUids(p);
                    pushLog(G, `P${pNum}: [丸の内オフィス] [${builtNames.join(']と[')}]を同時に建てた`);
                    if (p.hand.length === 0) {
                        const drawn = drawBuildingCards(G, 3);
                        p.hand.push(...drawn);
                        pushLog(G, `P${pNum}: [丸の内オフィス] 手札が無くなり${describeDrawnCards(drawn)}を引いた`);
                    }
                    G.dualConstructionState = null;
                    G.buildState = null;
                }

                G.phase = 'work';
                advanceTurnOrPhase(G, ctx, events);
            },

            // ------------------------------------------------
            // 11. 給料日：建物売却選択＆確定
            // ------------------------------------------------
            toggleSellBuilding: ({ G, ctx, playerID }, buildingIndex: number) => {
                if (G.phase !== 'payday' || !G.paydayState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const pps = G.paydayState.playerStates[pid];
                if (!pps || pps.step !== 'payday' || pps.confirmed) return INVALID_MOVE;

                const p = G.players[pid];
                if (!isValidIndex(buildingIndex, p.buildings.length)) return INVALID_MOVE;
                const slot = p.buildings[buildingIndex];
                if (!slot || getTokyoCardDef(slot.card.defId).unsellable) return INVALID_MOVE;

                const pos = pps.selectedBuildingIndices.indexOf(buildingIndex);
                if (pos >= 0) {
                    pps.selectedBuildingIndices.splice(pos, 1);
                } else {
                    pps.selectedBuildingIndices.push(buildingIndex);
                }
                G.paydayState.selectedBuildingIndices = [...pps.selectedBuildingIndices];
            },

            confirmPaydaySell: ({ G, ctx, events, playerID }) => {
                if (G.phase !== 'payday' || !G.paydayState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const pps = G.paydayState.playerStates[pid];
                if (!pps || pps.step !== 'payday' || pps.confirmed) return INVALID_MOVE;

                const p = G.players[pid];
                if (!hasUniqueValidIndices(pps.selectedBuildingIndices, p.buildings.length)) return INVALID_MOVE;
                for (const idx of pps.selectedBuildingIndices) {
                    if (getTokyoCardDef(p.buildings[idx].card.defId).unsellable) return INVALID_MOVE;
                }
                const sale = getTokyoPaydaySale(p, pps);
                if (!sale.canConfirm) return INVALID_MOVE;

                const sorted = [...pps.selectedBuildingIndices].sort((a, b) => b - a);
                for (const idx of sorted) {
                    const [soldSlot] = p.buildings.splice(idx, 1);
                    const def = getTokyoCardDef(soldSlot.card.defId);
                    p.money += def.vp; // 銀行から売却益
                    G.publicWorkplaces.push({
                        id: `sold_${soldSlot.card.uid}`,
                        name: def.name,
                        effectText: def.effectText,
                        multipleAllowed: false,
                        workers: [],
                        specialEffect: `building_${def.id}`,
                        addedAtRound: G.round,
                        fromBuilding: true,
                        fromBuildingDefId: def.id,
                        fromBuildingUid: soldSlot.card.uid,
                    });
                    pushLog(G, `P${parseInt(pid, 10) + 1}: [${def.name}]を$${def.vp}で売却した`);
                }

                resolvePaydayPayment(G, pid, pps);
                advancePaydayPlayerStep(G, pid, pps);

                const nextPid = syncPaydayTurnState(G);
                if (!nextPid) {
                    finishRound(G, ctx, events);
                } else if (nextPid !== pid) {
                    events.endTurn({ next: nextPid });
                }
            },

            // ------------------------------------------------
            // 12. 給料日後の手札整理（上限5枚超過時）
            // ------------------------------------------------
            toggleCleanupCard: ({ G, ctx, playerID }, cardIndex: number) => {
                if (G.phase !== 'payday' || !G.paydayState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const pps = G.paydayState.playerStates[pid];
                if (!pps || pps.step !== 'cleanup' || pps.confirmed) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(cardIndex, p.hand.length)) return INVALID_MOVE;

                const pos = pps.selectedIndices.indexOf(cardIndex);
                if (pos >= 0) {
                    pps.selectedIndices.splice(pos, 1);
                } else if (pps.selectedIndices.length < pps.excessCount) {
                    pps.selectedIndices.push(cardIndex);
                }
            },

            confirmCleanup: ({ G, ctx, events, playerID }) => {
                if (G.phase !== 'payday' || !G.paydayState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const pps = G.paydayState.playerStates[pid];
                if (!pps || pps.step !== 'cleanup' || pps.confirmed) return INVALID_MOVE;
                const p = G.players[pid];
                if (pps.selectedIndices.length !== pps.excessCount || !hasUniqueValidIndices(pps.selectedIndices, p.hand.length)) {
                    return INVALID_MOVE;
                }
                const sorted = [...pps.selectedIndices].sort((a, b) => b - a);
                for (const idx of sorted) {
                    const [removed] = p.hand.splice(idx, 1);
                    if (removed) discardCard(G, removed);
                }
                pruneRevealedUids(p);
                pps.step = 'done';
                pps.confirmed = true;
                pps.selectedIndices = [];

                const nextPid = syncPaydayTurnState(G);
                if (!nextPid) {
                    finishRound(G, ctx, events);
                } else {
                    events.endTurn({ next: nextPid });
                }
            },

            // ------------------------------------------------
            // 13. Board.tsx 共通UI互換エイリアス＆キャンセル
            // ------------------------------------------------
            toggleDualCard: ({ G, ctx, playerID }, cardIndex: number) => {
                if (G.phase !== 'dualConstruction' || !G.dualConstructionState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(cardIndex, p.hand.length)) return INVALID_MOVE;
                const card = p.hand[cardIndex];
                if (!card || isTokyoConsumable(card)) return INVALID_MOVE;

                const sel = G.dualConstructionState.selectedCardIndices;
                const pos = sel.indexOf(cardIndex);
                if (pos >= 0) sel.splice(pos, 1);
                else if (sel.length < 2) sel.push(cardIndex);
            },

            toggleDiscard: ({ G, ctx, playerID }, cardIndex: number) => {
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(cardIndex, p.hand.length)) return INVALID_MOVE;

                if (G.phase === 'payday' && G.paydayState) {
                    const pps = G.paydayState.playerStates[pid];
                    if (!pps || pps.step !== 'cleanup' || pps.confirmed) return INVALID_MOVE;
                    const pos = pps.selectedIndices.indexOf(cardIndex);
                    if (pos >= 0) pps.selectedIndices.splice(pos, 1);
                    else if (pps.selectedIndices.length < pps.excessCount) pps.selectedIndices.push(cardIndex);
                    return;
                }

                if (G.phase !== 'discard' || !G.discardState) return INVALID_MOVE;
                const card = p.hand[cardIndex];
                if (G.discardState.excludeCardUid === card.uid) return INVALID_MOVE;
                if (G.discardState.excludeCardUids?.includes(card.uid)) return INVALID_MOVE;
                const sel = G.discardState.selectedIndices;
                const pos = sel.indexOf(cardIndex);
                if (pos >= 0) sel.splice(pos, 1);
                else if (sel.length < G.discardState.count) sel.push(cardIndex);
            },

            togglePaydaySell: ({ G, ctx, playerID }, buildingIndex: number) => {
                if (G.phase !== 'payday' || !G.paydayState) return INVALID_MOVE;
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                const pps = G.paydayState.playerStates[pid];
                if (!pps || pps.step !== 'payday' || pps.confirmed) return INVALID_MOVE;
                const p = G.players[pid];
                if (!isValidIndex(buildingIndex, p.buildings.length)) return INVALID_MOVE;
                if (getTokyoCardDef(p.buildings[buildingIndex].card.defId).unsellable) return INVALID_MOVE;

                const pos = pps.selectedBuildingIndices.indexOf(buildingIndex);
                if (pos >= 0) pps.selectedBuildingIndices.splice(pos, 1);
                else pps.selectedBuildingIndices.push(buildingIndex);
                G.paydayState.selectedBuildingIndices = [...pps.selectedBuildingIndices];
            },

            cancelAction: ({ G, ctx, playerID }) => {
                const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
                if (!pid) return INVALID_MOVE;
                if (!G.pendingPlacement || G.pendingPlacement.pid !== pid) return INVALID_MOVE;
                // 情報公開が発生済み（新宿駅・情報流出）は巻き戻し不可
                if (G.phase === 'shinjuku') return INVALID_MOVE;
                if (G.phase === 'discard' && G.discardState?.callbackAction === 'info_leak_finish') return INVALID_MOVE;
                const cancelablePhases: TokyoGameState['phase'][] = [
                    'build', 'dualConstruction', 'discard', 'kasumigaseki', 'yamanote', 'roppongi', 'towaman',
                ];
                if (!cancelablePhases.includes(G.phase)) return INVALID_MOVE;

                const p = G.players[pid];
                const pp = G.pendingPlacement;
                if (pp.kind === 'public' && pp.workplaceId) {
                    const wp = G.publicWorkplaces.find(w => w.id === pp.workplaceId);
                    if (wp) {
                        const idx = wp.workers.lastIndexOf(parseInt(pid, 10));
                        if (idx >= 0) wp.workers.splice(idx, 1);
                    }
                } else if (pp.kind === 'building' && pp.buildingUid) {
                    const slot = p.buildings.find(b => b.card.uid === pp.buildingUid);
                    if (slot) slot.workerPlaced = false;
                }
                p.availableWorkers += 1;
                if (pp.yamanoteMarked) {
                    p.yamanoteUsedThisRound = false;
                }

                G.pendingPlacement = null;
                G.discardState = null;
                G.buildState = null;
                G.dualConstructionState = null;
                G.kasumigasekiState = null;
                G.yamanoteState = null;
                G.roppongiState = null;
                G.towamanState = null;
                G.phase = 'work';
                pushLog(G, `P${parseInt(pid, 10) + 1}がアクションをキャンセル`);
            },
        },
        playerView: ({ G, ctx, playerID }) => tokyoPlayerView(G, ctx, playerID),
    };
}
