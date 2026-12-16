// ============================================================
// tokyoBot.ts — ナショナルエコノミー：TOKYO 専用スマートCPU
// すべてのフェーズで100%合法かつ戦術的な1手を返す
// ============================================================
import {
    getRoppongiBuyoutPrice,
    getTokyoCardDef,
    getTokyoConstructionCost,
    getTsukijiIncome,
    isTokyoConsumable,
} from './tokyoCards';
import {
    canPlaceTokyoOwnBuilding,
    canPlaceTokyoPublicWorkplace,
    getKasumigasekiTargets,
    getMarunouchiPairCost,
    getRoppongiSoldWorkplaces,
    getTokyoPaydaySale,
    getTokyoWagePerWorker,
    getTowamanBuildCandidates,
    getYamanoteEligibleIndices,
} from './tokyoGame';
import type { TokyoGameState, TokyoPlayerState, TokyoWorkplace } from './tokyoTypes';

export interface TokyoBotMove {
    moveName: string;
    args: (string | number)[];
}

function countTags(p: TokyoPlayerState, tag: 'farm' | 'factory'): number {
    return p.buildings.filter(b => getTokyoCardDef(b.card.defId).tags.includes(tag)).length;
}

function hasCardId(p: TokyoPlayerState, defId: string): boolean {
    return p.buildings.some(b => b.card.defId === defId);
}

function hasCardInHand(p: TokyoPlayerState, defId: string): boolean {
    return p.hand.some(c => c.defId === defId);
}

function estimateRemainingWage(G: TokyoGameState, p: TokyoPlayerState): number {
    const raw = p.workers * getTokyoWagePerWorker(G.round);
    return Math.max(0, raw - Math.min(6, p.wageDiscountThisRound));
}

/** カードの保持・建設価値（ラウンド・盤面シナジー込み） */
function evaluateCardKeepValue(G: TokyoGameState, p: TokyoPlayerState, defId: string): number {
    const def = getTokyoCardDef(defId);
    const r = G.round;
    const cost = getTokyoConstructionCost(p, defId, 0);
    const farms = countTags(p, 'farm');
    const factories = countTags(p, 'factory');

    let score = def.vp * (r >= 7 ? 1.35 : r >= 4 ? 0.9 : 0.6) - cost * 3.5;

    switch (defId) {
        case 'tk_ota_factory':
            score += r <= 5 ? 16 : 5;
            break;
        case 'tk_shimokitazawa':
            score += r <= 5 ? 12 : 4;
            break;
        case 'tk_jiro':
            score += r <= 6 ? 11 : 4;
            break;
        case 'tk_toyosu':
            score += r <= 6 ? 10 : 5;
            break;
        case 'tk_info_leak':
            score += r <= 6 ? 12 : 4;
            break;
        case 'tk_yamanote':
            score += r <= 7 ? 18 : 6;
            break;
        case 'tk_roppongi':
            score += r >= 3 && r <= 8 ? 14 : 6;
            break;
        case 'tk_towaman':
            score += p.buildings.some(b => !getTokyoCardDef(b.card.defId).unsellable && getTokyoCardDef(b.card.defId).cost <= 2) ? 16 : 8;
            break;
        case 'tk_kasumigaseki':
            score += r <= 7 ? 11 : 5;
            break;
        case 'tk_shibuya_scramble':
            score += hasCardId(p, 'tk_nagatacho') ? 16 : (r <= 6 ? 9 : 4);
            break;
        case 'tk_nagatacho':
            score += p.unpaidDebts * 2.8 + (hasCardId(p, 'tk_shibuya_scramble') ? 12 : 0);
            break;
        case 'tk_tsukiji':
            score += farms >= 1 ? 13 : 6;
            break;
        case 'tk_marunouchi':
            score += r <= 7 ? 14 : 8;
            break;
        case 'tk_haneda':
            score += (r <= 7 ? 18 : 10) + factories * 3;
            break;
        case 'tk_keihin':
            score += r <= 7 ? 13 : 5;
            break;
        case 'tk_ginza':
            score += r >= 5 ? 15 : 8;
            break;
        case 'tk_kabukicho':
            score += r >= 4 ? 13 : 7;
            break;
        case 'tk_shibuya_startup':
            score += r >= 4 ? 14 : 8;
            break;
        case 'tk_skytree':
            score += p.buildings.length >= 4 ? 32 : (r >= 6 ? 18 : 4);
            break;
        case 'tk_tokyo_tower':
            score += r >= 6 ? 22 : 6;
            break;
        case 'tk_azabudai':
            score += (p.workers >= 5 || r <= 6) ? 24 : 8;
            if (p.hadFiveWorkersAtR6End) score += 12;
            break;
        case 'tk_bigsight':
            score += (farms >= 1 || hasCardId(p, 'tk_yoyogi') || hasCardId(p, 'tk_jiro')) ? 20 : 6;
            break;
        case 'tk_ueno_zoo':
            score += farms >= 2 ? 24 : 4;
            break;
        case 'tk_shutoko':
            score += factories >= 2 ? 24 : 4;
            break;
    }

    return score;
}

/** 建物効果の単発実行価値（自社職場・公共職場・霞が関コピー共通） */
function evaluateEffectValue(G: TokyoGameState, pid: string, defId: string, sourceBuildingIndex: number | null): number {
    const p = G.players[pid];
    const r = G.round;
    const wageNeed = estimateRemainingWage(G, p);
    const shortfall = Math.max(0, wageNeed - p.money);
    const cashUrgency = shortfall > 0 ? (p.availableWorkers <= 1 ? 2.4 : 1.55) : (r >= 8 ? 1.05 : 0.72);
    const cardValue = r <= 5 ? 5.2 : r <= 7 ? 4.4 : 3.2;
    const consValue = r >= 8 && hasCardId(p, 'tk_bigsight') ? 6.5 : 3.4;

    switch (defId) {
        case 'tk_nerima_farm':
            return 2 * consValue;
        case 'tk_jiro':
            return (p.hand.length === 0 ? 4 : 2) * consValue + (p.hand.length === 0 ? 4 : 0);
        case 'tk_soba':
            return 8 * cashUrgency - 3.2;
        case 'tk_shimokitazawa': {
            const best = pickBestSingleBuildCard(G, p, 0);
            return best ? best.score + consValue : -999;
        }
        case 'tk_info_leak':
            return 2 * cardValue + 2.5;
        case 'tk_ota_factory':
            return 4 * cardValue - 2 * 3.0;
        case 'tk_toyosu':
            return (p.hand.some(isTokyoConsumable) ? 3 : 2) * consValue;
        case 'tk_shibuya_scramble': {
            const nagatacho = hasCardId(p, 'tk_nagatacho');
            const debtCost = nagatacho && p.unpaidDebts < 5 ? 0.5 : 3.4;
            return 16 * cashUrgency - 3.0 - debtCost;
        }
        case 'tk_akihabara':
            return cardValue + (p.hand.length === 0 ? 2 : 1) * consValue;
        case 'tk_kasumigaseki': {
            // 実際に合法なコピー先のみを評価
            const targets = getKasumigasekiTargets(G, pid);
            let best = -999;
            for (const t of targets) {
                const v = evaluateEffectValue(G, pid, t.defId, null);
                if (v > best) best = v;
            }
            return best;
        }
        case 'tk_yamanote': {
            const eligible = getYamanoteEligibleIndices(p, sourceBuildingIndex);
            if (eligible.length === 0) return -999;
            let bestRecall = 0;
            for (const idx of eligible) {
                const targetDefId = p.buildings[idx].card.defId;
                const val = evaluateEffectValue(G, pid, targetDefId, null);
                if (val > bestRecall) bestRecall = val;
            }
            // ワーカー消費0＋1ドロー＋最強職場の再稼働価値
            return cardValue + bestRecall + 6;
        }
        case 'tk_roppongi': {
            const sold = getRoppongiSoldWorkplaces(G);
            if (sold.length === 0) {
                return 8 * cashUrgency;
            }
            let best = -999;
            for (const wp of sold) {
                const d = getTokyoCardDef(wp.fromBuildingDefId!);
                const price = getRoppongiBuyoutPrice(d.id);
                if (p.money < price) continue;
                // 給料日に支障が出ないか少し加味
                const afterMoney = p.money - price;
                const wagePenalty = afterMoney < wageNeed && p.availableWorkers <= 1 ? 8 : 0;
                const v = (d.vp - price) * 1.45 + (r <= 7 ? 5 : 2) - wagePenalty;
                if (v > best) best = v;
            }
            return best;
        }
        case 'tk_towaman': {
            const bestPair = pickBestTowamanPair(G, p, sourceBuildingIndex);
            return bestPair ? bestPair.score : -999;
        }
        case 'tk_yoyogi':
            return Math.max(0, 5 - p.hand.length) * consValue;
        case 'tk_tsukiji':
            return getTsukijiIncome(p) * cashUrgency + 2;
        case 'tk_keihin':
            return 6 * cardValue - 3 * 3.1;
        case 'tk_marunouchi': {
            const bestPair = pickBestMarunouchiPair(G, p);
            return bestPair ? bestPair.score : -999;
        }
        case 'tk_kabukicho':
            return 22 * cashUrgency - 2 * 3.1 + (p.hand.length === 2 ? 2 * consValue : 0);
        case 'tk_shibuya_startup': {
            const discountGain = p.wageDiscountThisRound >= 6 ? 0 : Math.min(6, wageNeed) * (shortfall > 0 ? 1.8 : 1.0);
            return 2 * cardValue + discountGain;
        }
        case 'tk_ginza':
            return 26 * cashUrgency - 2 * 3.1;
        case 'tk_haneda':
            return 4 * cardValue + 2;
        default:
            return 0;
    }
}

function pickBestSingleBuildCard(
    G: TokyoGameState,
    p: TokyoPlayerState,
    costReduction: number,
): { index: number; score: number } | null {
    let best: { index: number; score: number } | null = null;
    p.hand.forEach((card, i) => {
        if (isTokyoConsumable(card)) return;
        const cost = getTokyoConstructionCost(p, card.defId, costReduction);
        if (p.hand.length - 1 < cost) return;
        const score = evaluateCardKeepValue(G, p, card.defId) + 6 - cost * 1.4;
        if (!best || score > best.score) {
            best = { index: i, score };
        }
    });
    return best;
}

function pickBestMarunouchiPair(
    G: TokyoGameState,
    p: TokyoPlayerState,
): { idx1: number; idx2: number; score: number } | null {
    const bIdx: number[] = [];
    p.hand.forEach((c, i) => {
        if (!isTokyoConsumable(c)) bIdx.push(i);
    });
    let best: { idx1: number; idx2: number; score: number } | null = null;
    for (let a = 0; a < bIdx.length; a++) {
        for (let b = a + 1; b < bIdx.length; b++) {
            const i1 = bIdx[a];
            const i2 = bIdx[b];
            const totalCost = getMarunouchiPairCost(p, i1, i2);
            if (p.hand.length - 2 < totalCost) continue;
            const emptiesHand = p.hand.length - 2 - totalCost === 0;
            const score =
                evaluateCardKeepValue(G, p, p.hand[i1].defId) +
                evaluateCardKeepValue(G, p, p.hand[i2].defId) +
                (emptiesHand ? 15 : 4) -
                totalCost * 1.5;
            if (!best || score > best.score) {
                best = { idx1: i1, idx2: i2, score };
            }
        }
    }
    return best;
}

function pickBestTowamanPair(
    G: TokyoGameState,
    p: TokyoPlayerState,
    excludeBuildingIndex: number | null,
): { demolishIndex: number; handIndex: number; score: number } | null {
    let best: { demolishIndex: number; handIndex: number; score: number } | null = null;
    p.buildings.forEach((slot, bi) => {
        if (bi === excludeBuildingIndex) return;
        const candidates = getTowamanBuildCandidates(p, bi);
        if (candidates.length === 0) return;
        const oldDef = getTokyoCardDef(slot.card.defId);
        const oldLoss = oldDef.vp * (G.round >= 7 ? 1.15 : 0.75) + (G.round <= 6 ? 4 : 0);
        for (const hi of candidates) {
            const newDefId = p.hand[hi].defId;
            const gain = evaluateCardKeepValue(G, p, newDefId) + getTokyoCardDef(newDefId).cost * 3.5;
            const score = gain - oldLoss + 4;
            if (!best || score > best.score) {
                best = { demolishIndex: bi, handIndex: hi, score };
            }
        }
    });
    return best;
}

/** 捨て札優先順位（低いほど捨てやすい） */
function discardPriority(G: TokyoGameState, p: TokyoPlayerState, cardIndex: number): number {
    const card = p.hand[cardIndex];
    if (isTokyoConsumable(card)) {
        if (hasCardId(p, 'tk_bigsight') && G.round >= 7) return 40;
        if (hasCardId(p, 'tk_tsukiji') && G.round <= 8) return 18;
        return 1; // 消費財を最優先でコスト払い
    }
    const val = evaluateCardKeepValue(G, p, card.defId);
    const cost = getTokyoConstructionCost(p, card.defId, 0);
    // 手札枚数的に建てられない重すぎる札は少し下げて捨てやすくする
    const unreachablePenalty = cost > p.maxHandSize - 1 && !hasCardId(p, 'tk_towaman') ? 10 : 0;
    return 10 + val - unreachablePenalty;
}

function chooseDiscardIndices(
    G: TokyoGameState,
    p: TokyoPlayerState,
    count: number,
    excludedUids: Set<string>,
): number[] {
    const candidates: { idx: number; prio: number }[] = [];
    p.hand.forEach((c, idx) => {
        if (excludedUids.has(c.uid)) return;
        candidates.push({ idx, prio: discardPriority(G, p, idx) });
    });
    candidates.sort((a, b) => a.prio - b.prio);
    return candidates.slice(0, count).map(c => c.idx);
}

/** 給料日売却の最適組み合わせ（過剰売却なし・将来価値とタグシナジー温存） */
function choosePaydaySellIndices(G: TokyoGameState, p: TokyoPlayerState, totalWage: number): number[] {
    const need = Math.max(0, totalWage - p.money);
    const remainingRounds = Math.max(0, 9 - G.round);
    const hasUeno = hasCardId(p, 'tk_ueno_zoo');
    const hasShutoko = hasCardId(p, 'tk_shutoko');
    const farms = countTags(p, 'farm');
    const factories = countTags(p, 'factory');

    const sellables = p.buildings
        .map((slot, idx) => {
            const def = getTokyoCardDef(slot.card.defId);
            // 売却すると同額の現金が入るため、本質的な損失は「今後の職場価値＋タグ破壊＋公共タダ乗りリスク」
            let keepPenalty = 0;
            if (remainingRounds > 0) {
                keepPenalty += evaluateCardKeepValue(G, p, def.id) * Math.min(1, remainingRounds / 4) * 0.35;
                if (['tk_haneda', 'tk_yamanote', 'tk_ginza', 'tk_keihin', 'tk_ota_factory', 'tk_roppongi'].includes(def.id)) {
                    keepPenalty += remainingRounds * 1.8;
                }
            }
            if (hasUeno && def.tags.includes('farm') && farms <= 3) keepPenalty += 22;
            if (hasShutoko && def.tags.includes('factory') && factories <= 3) keepPenalty += 22;
            return { idx, vp: def.vp, defId: def.id, keepPenalty };
        })
        .filter(item => !getTokyoCardDef(item.defId).unsellable);

    if (sellables.length === 0) return [];

    const n = Math.min(sellables.length, 14);
    let bestSubset: number[] | null = null;
    let bestLoss = Infinity;

    for (let mask = 1; mask < (1 << n); mask++) {
        let sum = 0;
        let minVp = Infinity;
        let keepLoss = 0;
        const indices: number[] = [];
        for (let b = 0; b < n; b++) {
            if ((mask & (1 << b)) !== 0) {
                sum += sellables[b].vp;
                keepLoss += sellables[b].keepPenalty;
                if (sellables[b].vp < minVp) minVp = sellables[b].vp;
                indices.push(sellables[b].idx);
            }
        }
        const excessive = sum - minVp >= need;
        if (excessive) continue;
        const covers = sum >= need;
        const allSelected = indices.length === sellables.length;
        if (!covers && !allSelected) continue;

        const shortfall = Math.max(0, need - sum);
        // 過剰なキャッシュ変換（余剰売却）の微小コスト + 将来価値損失 + 未払いペナルティ
        const loss = keepLoss + Math.max(0, sum - need) * 0.3 + shortfall * 3.5;
        if (loss < bestLoss) {
            bestLoss = loss;
            bestSubset = indices;
        }
    }

    if (bestSubset) return bestSubset;
    return sellables.map(s => s.idx);
}

function canRealisticallyScoreAzabudai(p: TokyoPlayerState, round: number): boolean {
    if (hasCardId(p, 'tk_azabudai')) return true;
    if (!hasCardInHand(p, 'tk_azabudai')) return false;
    if (round < 9) return true;
    // R9では実際に建設コスト5を払える手札（6枚以上）またはタワマン再開発(cost2+解体)があるときだけ現実的
    if (p.hand.length >= 6) return true;
    if (hasCardId(p, 'tk_towaman') && p.buildings.some(b => !b.workerPlaced && !b.boughtThisRound && !getTokyoCardDef(b.card.defId).unsellable && getTokyoCardDef(b.card.defId).cost >= 2)) {
        return true;
    }
    return false;
}

function evaluatePublicWorkplace(G: TokyoGameState, pid: string, wp: TokyoWorkplace): number {
    const p = G.players[pid];
    const r = G.round;
    const wageNeed = estimateRemainingWage(G, p);
    const shortfall = Math.max(0, wageNeed - p.money);
    const cashUrgency = shortfall > 0 ? (p.availableWorkers <= 1 ? 2.4 : 1.55) : (r >= 8 ? 1.05 : 0.72);
    const azabudaiOwned = hasCardId(p, 'tk_azabudai');
    const azabudaiRealistic = canRealisticallyScoreAzabudai(p, r);
    const azabudaiCount = p.buildings.filter(b => b.card.defId === 'tk_azabudai').length;
    const extraWagePenalty = (addedWorkers: number) => {
        const extra = addedWorkers * getTokyoWagePerWorker(r);
        return p.money >= wageNeed + extra ? extra : extra * 2.4;
    };

    if (wp.fromBuilding && wp.fromBuildingDefId) {
        return evaluateEffectValue(G, pid, wp.fromBuildingDefId, null);
    }

    switch (wp.specialEffect) {
        case 'start_player_draw':
            return (r <= 6 ? 7.8 : 6.2) + (G.startPlayer === parseInt(pid, 10) ? -1.2 : 1.8);
        case 'draw1':
            return r <= 5 ? 5.0 : 3.5;
        case 'shinjuku':
            return r <= 6 ? 10.2 : 7.8;
        case 'hire_worker': {
            if (r >= 9) {
                if (p.workers === 4 && azabudaiOwned) return 18 * azabudaiCount - extraWagePenalty(1);
                return -20;
            }
            if (r <= 2 && p.workers === 2) return 15.5;
            if (r === 3 && p.workers === 2) return 12.0;
            if (r <= 5 && p.workers < 4) return 9.0;
            if (r === 6 && p.workers === 4 && azabudaiRealistic) return 16.0;
            return -4.0;
        }
        case 'expand4': {
            if (r >= 8) return -18;
            if (r <= 5 && p.workers <= 3) return p.workers === 2 ? 17.5 : 12.5;
            if (r === 6 && p.workers <= 3) return 5.5;
            return -6.0;
        }
        case 'expand5': {
            const added = Math.max(1, 5 - p.workers);
            if (r === 9) {
                if (azabudaiOwned) return 18 * azabudaiCount - extraWagePenalty(added);
                return -25;
            }
            if (r === 6 && azabudaiRealistic) return 24.0;
            if (r === 6 && p.money >= 14) return 10.5;
            if (r === 7 && azabudaiRealistic) return 16.0;
            if (r === 8 && azabudaiOwned) return 18 * azabudaiCount - extraWagePenalty(added);
            return -8.0;
        }
        case 'hire_immediate': {
            if (r === 9) {
                if (p.workers === 4 && azabudaiOwned) return 18 * azabudaiCount - extraWagePenalty(1) + 4;
                // R9の専門学校は1アクション増えるが賃金$5（不足なら-$15）かかるため、明確な黒字でない限り踏まない
                return -extraWagePenalty(1) + 3.5;
            }
            if (p.workers === 4 && azabudaiRealistic) return 16.0 - extraWagePenalty(1) * 0.4;
            return p.money >= wageNeed + 5 ? 6.0 : -4.0;
        }
        case 'build': {
            const best = pickBestSingleBuildCard(G, p, 0);
            return best ? best.score : -999;
        }
    }

    const m = wp.specialEffect.match(/^sell_(\d+)_(\d+)$/);
    if (m) {
        const count = parseInt(m[1], 10);
        const amount = parseInt(m[2], 10);
        return amount * cashUrgency - count * 3.1;
    }
    return 0;
}

/** 現在のアクティブプレイヤー向けの最適な1手を返す */
export function chooseTokyoBotMove(G: TokyoGameState, pid: string): TokyoBotMove | null {
    const p = G.players[pid];
    if (!p || G.phase === 'gameEnd') return null;

    if (G.phase === 'work') {
        let bestMove: TokyoBotMove | null = null;
        let bestScore = -Infinity;

        for (const wp of G.publicWorkplaces) {
            if (!canPlaceTokyoPublicWorkplace(G, pid, wp)) continue;
            const score = evaluatePublicWorkplace(G, pid, wp);
            if (score > bestScore) {
                bestScore = score;
                bestMove = { moveName: 'placeWorker', args: [wp.id] };
            }
        }

        p.buildings.forEach((slot, bi) => {
            if (!canPlaceTokyoOwnBuilding(G, pid, bi)) return;
            const score = evaluateEffectValue(G, pid, slot.card.defId, bi) + 0.6;
            if (score > bestScore) {
                bestScore = score;
                bestMove = { moveName: 'placeWorkerOnBuilding', args: [bi] };
            }
        });

        return bestMove;
    }

    if (G.phase === 'shinjuku' && G.shinjukuState) {
        let bestIdx = 0;
        let bestScore = -Infinity;
        G.shinjukuState.revealedCards.forEach((c, i) => {
            const score = evaluateCardKeepValue(G, p, c.defId);
            if (score > bestScore) {
                bestScore = score;
                bestIdx = i;
            }
        });
        return { moveName: 'pickShinjukuCard', args: [bestIdx] };
    }

    if (G.phase === 'kasumigaseki' && G.kasumigasekiState) {
        let bestIdx = 0;
        let bestScore = -Infinity;
        G.kasumigasekiState.targets.forEach((t, i) => {
            const score = evaluateEffectValue(G, pid, t.defId, null);
            if (score > bestScore) {
                bestScore = score;
                bestIdx = i;
            }
        });
        return { moveName: 'selectKasumigasekiTarget', args: [bestIdx] };
    }

    if (G.phase === 'yamanote' && G.yamanoteState) {
        let bestBi = G.yamanoteState.eligibleBuildingIndices[0];
        let bestScore = -Infinity;
        for (const bi of G.yamanoteState.eligibleBuildingIndices) {
            const score = evaluateEffectValue(G, pid, p.buildings[bi].card.defId, null);
            if (score > bestScore) {
                bestScore = score;
                bestBi = bi;
            }
        }
        return { moveName: 'selectYamanoteBuilding', args: [bestBi] };
    }

    if (G.phase === 'roppongi' && G.roppongiState) {
        let bestOpt = G.roppongiState.options[0];
        let bestScore = -Infinity;
        for (const opt of G.roppongiState.options) {
            const score = (opt.vp - opt.price) * 1.4 + evaluateCardKeepValue(G, p, opt.defId) * 0.25;
            if (score > bestScore) {
                bestScore = score;
                bestOpt = opt;
            }
        }
        return { moveName: 'selectRoppongiBuyout', args: [bestOpt.workplaceId] };
    }

    if (G.phase === 'towaman' && G.towamanState) {
        let bestPair: { demolishIndex: number; handIndex: number; score: number } | null = null;
        for (const bi of G.towamanState.eligibleDemolishIndices) {
            const candidates = getTowamanBuildCandidates(p, bi);
            const oldDef = getTokyoCardDef(p.buildings[bi].card.defId);
            for (const hi of candidates) {
                const newDefId = p.hand[hi].defId;
                const score = evaluateCardKeepValue(G, p, newDefId) + getTokyoCardDef(newDefId).cost * 3 - oldDef.vp;
                if (!bestPair || score > bestPair.score) {
                    bestPair = { demolishIndex: bi, handIndex: hi, score };
                }
            }
        }
        if (bestPair) {
            return { moveName: 'confirmTowamanBuild', args: [bestPair.demolishIndex, bestPair.handIndex] };
        }
        return null;
    }

    if (G.phase === 'build' && G.buildState) {
        const best = pickBestSingleBuildCard(G, p, G.buildState.costReduction);
        if (best) return { moveName: 'selectBuildCard', args: [best.index] };
        return null;
    }

    if (G.phase === 'dualConstruction' && G.dualConstructionState) {
        const sel = G.dualConstructionState.selectedCardIndices;
        if (sel.length === 2) {
            return { moveName: 'confirmDualConstruction', args: [] };
        }
        const pair = pickBestMarunouchiPair(G, p);
        if (!pair) return null;
        const target = sel.includes(pair.idx1) ? pair.idx2 : pair.idx1;
        return { moveName: 'toggleDualConstructionCard', args: [target] };
    }

    if (G.phase === 'discard' && G.discardState) {
        const ds = G.discardState;
        if (ds.selectedIndices.length === ds.count) {
            return { moveName: 'confirmDiscard', args: [] };
        }
        const excluded = new Set<string>();
        if (ds.excludeCardUid) excluded.add(ds.excludeCardUid);
        ds.excludeCardUids?.forEach(u => excluded.add(u));
        const wanted = chooseDiscardIndices(G, p, ds.count, excluded);
        const nextIdx = wanted.find(idx => !ds.selectedIndices.includes(idx));
        if (nextIdx !== undefined) {
            return { moveName: 'toggleDiscardCard', args: [nextIdx] };
        }
        return { moveName: 'confirmDiscard', args: [] };
    }

    if (G.phase === 'payday' && G.paydayState) {
        const pps = G.paydayState.playerStates[pid];
        if (!pps || pps.confirmed) return null;

        if (pps.step === 'payday') {
            const sale = getTokyoPaydaySale(p, pps);
            if (sale.canConfirm) {
                return { moveName: 'confirmPaydaySell', args: [] };
            }
            const wanted = choosePaydaySellIndices(G, p, pps.totalWage);
            const toAdd = wanted.find(i => !pps.selectedBuildingIndices.includes(i));
            if (toAdd !== undefined) {
                return { moveName: 'toggleSellBuilding', args: [toAdd] };
            }
            const toRemove = pps.selectedBuildingIndices.find(i => !wanted.includes(i));
            if (toRemove !== undefined) {
                return { moveName: 'toggleSellBuilding', args: [toRemove] };
            }
            return { moveName: 'confirmPaydaySell', args: [] };
        }

        if (pps.step === 'cleanup') {
            if (pps.selectedIndices.length === pps.excessCount) {
                return { moveName: 'confirmCleanup', args: [] };
            }
            const wanted = chooseDiscardIndices(G, p, pps.excessCount, new Set());
            const nextIdx = wanted.find(i => !pps.selectedIndices.includes(i));
            if (nextIdx !== undefined) {
                return { moveName: 'toggleCleanupCard', args: [nextIdx] };
            }
            return { moveName: 'confirmCleanup', args: [] };
        }
    }

    return null;
}
