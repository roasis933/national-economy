import type { GameState } from '../types';
import { calculateScores } from '../game';
import { CONSUMABLE_DEF_ID, getCardDef } from '../cards';
import { getThemedCardImagePathForCard } from '../themeUtils';

export interface ScorePoint {
    step: number;
    round: number;
    label: string;
    scores: number[];
    ranks: number[];
}

export interface ScoreTimelineData {
    hasTimeline: boolean;
    points: ScorePoint[];
    finalScores: NonNullable<GameState['finalScores']>;
    outcomeType: 'close' | 'comeback' | 'dominant' | 'tie' | 'standard';
}

export interface ExhibitionCardItem {
    uid: string;
    defId: string;
    name: string;
    imagePath: string;
    baseVP: number;
    bonusVP: number;
    totalVP: number;
    bonusNote?: string;
    unsellable?: boolean;
}

export interface PlayerScoreExhibition {
    playerIndex: number;
    name: string;
    rank: number;
    totalScore: number;
    cards: ExhibitionCardItem[];
    buildingBaseTotal: number;
    buildingBonusTotal: number;
    moneyVP: number;
    vpTokens: number;
    vpTokenBasePoints: number;
    vpTokenExtraNote?: string;
    rawDebts: number;
    exemptedDebts: number;
    debtVP: number;
}

/** Rank seats according to official tie-breaker: higher score first, then closer clockwise to startPlayer. */
export function rankScores(scores: number[], startPlayer: number): number[] {
    const n = scores.length;
    const order = scores.map((score, idx) => ({
        idx,
        score,
        dist: (idx - startPlayer + n) % n,
    }));
    order.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.dist - b.dist));
    const ranks = new Array<number>(n).fill(1);
    order.forEach((item, pos) => {
        ranks[item.idx] = pos + 1;
    });
    return ranks;
}

/**
 * Compute official provisional scores at any GameState using canonical calculateScores(G).
 * Works identically on host G and playerView-filtered online G.
 */
export function evaluateProvisionalPoint(G: GameState, step: number, label: string): ScorePoint {
    const results = calculateScores(G);
    const n = G.numPlayers;
    const scores = new Array<number>(n).fill(0);
    const ranks = new Array<number>(n).fill(1);
    results.forEach((r, idx) => {
        scores[r.playerIndex] = r.score;
        ranks[r.playerIndex] = idx + 1;
    });
    return {
        step,
        round: G.round,
        label,
        scores,
        ranks,
    };
}

/**
 * Build the authoritative score timeline for the Result Screen.
 * - Uses real recorded snapshots (if complete) or falls back to G.stats (round-end canonical snapshots).
 * - Guarantees final point strictly matches G.finalScores without fabricating data.
 */
export function buildScoreTimeline(
    G: GameState,
    capturedPoints: ScorePoint[],
): ScoreTimelineData {
    const finalScores = G.finalScores ?? calculateScores(G);
    const n = G.numPlayers;
    const finalScoreArr = new Array<number>(n).fill(0);
    const finalRankArr = new Array<number>(n).fill(1);
    finalScores.forEach((fs, idx) => {
        finalScoreArr[fs.playerIndex] = fs.score;
        finalRankArr[fs.playerIndex] = idx + 1;
    });

    // Build authoritative round-end timeline from G.stats
    const statsPoints: ScorePoint[] = [];
    const maxRounds = Math.max(
        0,
        ...Object.values(G.stats?.players ?? {}).map(arr => arr.length),
    );
    if (maxRounds >= 2) {
        // R0 initial starting cash: standard National Economy starting money is 5 + seatIndex
        // If capturedPoints has a genuine R0 snapshot, prefer it.
        const r0Captured = capturedPoints.find(p => p.round === 0 && p.scores.length === n);
        const r0Scores = r0Captured
            ? r0Captured.scores.slice()
            : Array.from({ length: n }, (_, i) => 5 + i);
        statsPoints.push({
            step: 0,
            round: 0,
            label: '開始',
            scores: r0Scores,
            ranks: rankScores(r0Scores, G.startPlayer),
        });

        for (let rIdx = 0; rIdx < maxRounds; rIdx++) {
            const roundNum = G.stats?.players['0']?.[rIdx]?.round ?? (rIdx + 1);
            const scores = Array.from({ length: n }, (_, pid) => {
                return G.stats?.players[String(pid)]?.[rIdx]?.currentVP ?? 0;
            });
            statsPoints.push({
                step: rIdx + 1,
                round: roundNum,
                label: `R${roundNum}`,
                scores,
                ranks: rankScores(scores, G.startPlayer),
            });
        }
        // Strictly align final point with official G.finalScores
        const last = statsPoints[statsPoints.length - 1];
        const matchesFinal = last.scores.every((v, i) => v === finalScoreArr[i]);
        if (matchesFinal) {
            last.ranks = finalRankArr.slice();
            last.label = '最終';
        } else {
            statsPoints.push({
                step: statsPoints.length,
                round: G.round,
                label: '最終',
                scores: finalScoreArr.slice(),
                ranks: finalRankArr.slice(),
            });
        }
    }

    // Prefer richer real captured points if they cover from early game through final round,
    // otherwise use authoritative G.stats points.
    let points: ScorePoint[] = statsPoints;
    if (capturedPoints.length >= statsPoints.length && capturedPoints.length >= 3) {
        const cleaned = capturedPoints.map((p, idx) => ({ ...p, step: idx }));
        const last = cleaned[cleaned.length - 1];
        if (!last.scores.every((v, i) => v === finalScoreArr[i])) {
            cleaned.push({
                step: cleaned.length,
                round: G.round,
                label: '最終',
                scores: finalScoreArr.slice(),
                ranks: finalRankArr.slice(),
            });
        } else {
            last.ranks = finalRankArr.slice();
            last.label = '最終';
        }
        points = cleaned;
    }

    const hasTimeline = points.length >= 2;

    // Classify real match outcome for pacing & celebration intensity (never fabricating events)
    let outcomeType: ScoreTimelineData['outcomeType'] = 'standard';
    if (finalScores.length >= 2) {
        const first = finalScores[0];
        const second = finalScores[1];
        const margin = first.score - second.score;
        if (margin === 0) {
            outcomeType = 'tie';
        } else if (margin <= 5) {
            outcomeType = 'close';
        } else if (margin >= 25) {
            outcomeType = 'dominant';
        } else if (hasTimeline && points.length >= 4) {
            // Check if winner was NOT in 1st place in the latter half before overtaking
            const lateIdx = Math.max(1, Math.floor(points.length * 0.65));
            const winnerLateRank = points[lateIdx].ranks[first.playerIndex];
            if (winnerLateRank > 1) {
                outcomeType = 'comeback';
            }
        }
    }

    return { hasTimeline, points, finalScores, outcomeType };
}

function describeBonusNote(defId: string, bonusVP: number, G: GameState, pid: number, isDuplicateBase: boolean): string | undefined {
    if (isDuplicateBase) return '重複分は基本点のみ';
    if (bonusVP <= 0) return undefined;
    const p = G.players[String(pid)];
    if (!p) return undefined;
    switch (defId) {
        case 'real_estate': return `建物${p.buildings.length}軒×3`;
        case 'agri_coop': {
            const c = p.hand.filter(x => x.defId === CONSUMABLE_DEF_ID).length;
            return `消費財${c}枚×3`;
        }
        case 'labor_union': return `労働者${p.workers}人×6`;
        case 'headquarters': return `売却不可×6`;
        case 'railroad': return `工業×8`;
        case 'gl_consumers_coop': return '農業計20以上達成';
        case 'gl_guild_hall': return '農業＆工業所有';
        case 'gl_ivory_tower': return `勝利点${p.vpTokens}枚(7以上)`;
        case 'gl_revolution_square': return `人間労働者5人達成`;
        case 'gl_harvest_festival': return '消費財4枚以上達成';
        case 'gl_tech_exhibition': return '工業計30以上達成';
        case 'gl_temple_of_purification': return '売却不可1軒のみ';
        case 'mc_accounting_office': return '勝利点カード得点2倍';
        case 'mc_cemetery': return '手札0枚達成';
        case 'mc_train_station': return '建物6軒以上達成';
        case 'mc_botanical_garden': return '農業3軒以上達成';
        case 'mc_export_port': return '工業2軒以上達成';
        case 'mc_investment_bank': return '売却不可4軒以上達成';
        default: return undefined;
    }
}

/**
 * Build exact per-player Card Exhibition & score breakdown adhering strictly to calculateScores(G).
 * Eliminates double-counting (e.g. Base 2x real_estate).
 */
export function buildPlayerScoreExhibition(
    G: GameState,
    playerIndex: number,
    playerName: string,
): PlayerScoreExhibition {
    const finalScores = G.finalScores ?? calculateScores(G);
    const rankIdx = finalScores.findIndex(fs => fs.playerIndex === playerIndex);
    const fs = finalScores[rankIdx >= 0 ? rankIdx : 0];
    const p = G.players[String(playerIndex)];
    const bd = fs.breakdown;

    const seenBaseBonusDef = new Set<string>();
    const cards: ExhibitionCardItem[] = [];
    let buildingBaseTotal = 0;
    let buildingBonusTotal = 0;

    if (p) {
        p.buildings.forEach((slot, idx) => {
            const def = getCardDef(slot.card.defId);
            const detail = bd.buildingDetails[idx];
            const baseVP = detail?.baseVP ?? def.vp;
            let rawBonus = detail?.bonusVP ?? 0;
            let isDuplicateBase = false;
            // Base version: real_estate bonus is counted once even with 2 copies
            if (G.version === 'base' && slot.card.defId === 'real_estate') {
                if (seenBaseBonusDef.has('real_estate')) {
                    rawBonus = 0;
                    isDuplicateBase = true;
                } else {
                    seenBaseBonusDef.add('real_estate');
                }
            }
            const bonusVP = rawBonus;
            buildingBaseTotal += baseVP;
            buildingBonusTotal += bonusVP;
            cards.push({
                uid: slot.card.uid,
                defId: slot.card.defId,
                name: def.name,
                imagePath: getThemedCardImagePathForCard(slot.card) ?? def.image ?? '',
                baseVP,
                bonusVP,
                totalVP: baseVP + bonusVP,
                bonusNote: describeBonusNote(slot.card.defId, bonusVP, G, playerIndex, isDuplicateBase),
                unsellable: def.unsellable,
            });
        });
    }

    const vpTokens = p?.vpTokens ?? 0;
    const vpTokenBasePoints = Math.floor(vpTokens / 3) * 10 + (vpTokens % 3);
    const hasAccountingOffice = G.version === 'mecenat' && Boolean(p?.buildings.some(b => b.card.defId === 'mc_accounting_office'));
    const rawDebts = p?.unpaidDebts ?? 0;
    const exemptedDebts = bd.exemptedDebts ?? 0;

    return {
        playerIndex,
        name: playerName,
        rank: (rankIdx >= 0 ? rankIdx : 0) + 1,
        totalScore: fs.score,
        cards,
        buildingBaseTotal,
        buildingBonusTotal,
        moneyVP: bd.moneyVP,
        vpTokens,
        vpTokenBasePoints,
        vpTokenExtraNote: hasAccountingOffice && vpTokenBasePoints > 0
            ? '会計事務所のボーナスに同額加算'
            : undefined,
        rawDebts,
        exemptedDebts,
        debtVP: bd.debtVP,
    };
}
