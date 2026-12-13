// 上達モード：画面側の小物（手の言い表し方・判定・注意書き）
import type { AssistResult } from './assistAnalysis';
import type { Move } from './learnedObservation';
import { CONSUMABLE_DEF_ID, getCardDef } from './cards';
import { getWagePerWorker, humanWorkerCount } from './game';
import type { GameState } from './types';

export const HUMAN_SEAT = '0';
/** いま見ている局面で調べる世界の数。PC で数秒、iPhone でも 10 秒前後 */
export const ASSIST_FOCUS_WORLDS = 24;
/** 振り返りのために後から埋める局面の世界の数 */
export const ASSIST_REVIEW_WORLDS = 12;

const cardName = (defId?: string) => !defId ? 'カード' : defId === CONSUMABLE_DEF_ID ? '消費財' : getCardDef(defId).name;

/** 候補手を日本語で短く言い表す */
export function describeMove(G: GameState, move: Move): string {
    const [name, arg] = move;
    const me = G.players[HUMAN_SEAT];
    switch (name) {
        case 'placeWorker': {
            const wp = G.publicWorkplaces.find(w => w.id === arg);
            return `${wp?.name ?? '職場'}に置く`;
        }
        case 'placeWorkerOnBuilding': {
            const b = me.buildings.find(x => x.card.uid === arg);
            return `自分の${cardName(b?.card.defId)}に置く`;
        }
        case 'selectBuildCard': return `${cardName(me.hand[Number(arg)]?.defId)}を建てる`;
        case 'confirmBuildSelection': return '建設を決める';
        case 'toggleDiscard': return `${cardName(me.hand[Number(arg)]?.defId)}を捨てる札に選ぶ`;
        case 'confirmDiscard': return '捨てる札を決める';
        case 'togglePaydaySell': return `${cardName(me.buildings[Number(arg)]?.card.defId)}を売る`;
        case 'confirmPaydaySell': return '売る建物を決める';
        case 'confirmPayday': return '賃金を払う';
        case 'selectVillageOption': return arg === 'draw_building' ? '建物を引く' : '消費財を引く';
        case 'selectDesignOfficeCard': return `${cardName(G.designOfficeState?.revealedCards[Number(arg)]?.defId)}を手札に`;
        case 'toggleDualCard': return `${cardName(me.hand[Number(arg)]?.defId)}を選ぶ`;
        case 'confirmDualConstruction': return '2枚建設を決める';
        default: return name;
    }
}

/** 候補手が画面のどの要素に当たるか（札を貼る先）。当たらない手は一覧にだけ出す */
export function moveTargetSelector(G: GameState, move: Move): string | null {
    const [name, arg] = move;
    const me = G.players[HUMAN_SEAT];
    const esc = (s: string) => s.replace(/["\\]/g, '\\$&');
    if (name === 'placeWorker') return `.workplaces-area [data-workplace-id="${esc(String(arg))}"]`;
    if (name === 'placeWorkerOnBuilding') return `.my-buildings-section [data-building-uid="${esc(String(arg))}"]`;
    if (['selectBuildCard', 'toggleDiscard', 'toggleDualCard'].includes(name)) {
        const uid = me.hand[Number(arg)]?.uid;
        return uid ? `.hand-fan [data-hand-uid="${esc(uid)}"]` : null;
    }
    if (name === 'togglePaydaySell') {
        const uid = me.buildings[Number(arg)]?.card.uid;
        return uid ? `.my-buildings-section [data-building-uid="${esc(uid)}"]` : null;
    }
    return null;
}

export const sameMove = (a: Move, name: string, args: (string | number)[]) =>
    a[0] === name && (a.length < 2 || a[1] === undefined ? args.length === 0 : args.length === 1 && args[0] === a[1]);

export interface RankedMove { index: number; win: number | null; rank: number | null; margin: number | null; policy: number; tie: boolean }

/** 候補を「よい順」に並べる。先読みした手は一番よい手→平均順位、していない手は Garnet の推し度 */
export function rankMoves(r: AssistResult): RankedMove[] {
    const list = r.moves.map((_, i) => ({ index: i, win: r.win[i] ?? null, rank: r.rank[i] ?? null, margin: r.margin[i] ?? null, policy: r.policy[i], tie: false }));
    list.sort((a, b) => {
        // 一番よい手（Garnet の第一候補か、はっきり良い手）を先頭に、あとは平均順位の良い順
        if (r.best !== null && (a.index === r.best) !== (b.index === r.best)) return a.index === r.best ? -1 : 1;
        if (a.rank !== null && b.rank !== null) return (a.rank - b.rank) || (b.margin! - a.margin!) || b.policy - a.policy;
        if (a.rank !== null) return -1;
        if (b.rank !== null) return 1;
        return b.policy - a.policy;
    });
    if (r.best !== null) for (const m of list) m.tie = m.index !== r.best && isTie(r, m.index);
    return list;
}

/** 一番よい手と、統計のぶれの範囲内で区別できないか */
export function isTie(r: AssistResult, index: number) {
    if (r.best === null || index === r.best) return true;
    const loss = (r.rank[index] ?? 99) - (r.rank[r.best] ?? 0);
    const se = r.rankSe[index];
    return se !== null && loss <= Math.max(0.08, 2 * se);
}

export type Grade = '最善' | '好手' | '疑問手' | '悪手';
export interface GradeInfo { grade: Grade; lossRank: number; lossWin: number; chosen: number; best: number }

/** あなたが選んだ手の判定。先読みしていない局面や、まだ数が足りない局面では出さない */
export function gradeMove(r: AssistResult, chosen: number): GradeInfo | null {
    if (!r.searched || r.best === null || r.worlds < 8 || r.n[chosen] < r.worlds || r.n[r.best] < r.worlds) return null;
    // 勝負が決まった局面（どの手でも順位が変わらない）は判定しない
    const ranks = r.rank.filter((v): v is number => v !== null);
    if (ranks.length > 1 && Math.max(...ranks) - Math.min(...ranks) < 0.05 && (ranks[0] > 3.9 || ranks[0] < 1.1)) return null;
    const lossRank = Math.max(0, r.rank[chosen]! - r.rank[r.best]!);
    const lossWin = Math.max(0, r.win[r.best]! - r.win[chosen]!);
    let grade: Grade;
    if (chosen === r.best) grade = '最善';
    else if (isTie(r, chosen)) grade = '好手';
    else if (lossRank < 0.35) grade = '疑問手';
    else grade = '悪手';
    return { grade, lossRank, lossWin, chosen, best: r.best };
}

export const pct = (v: number | null | undefined) => v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`;
/** 点差：自分の点 − 自分以外で一番高い人の点 */
export const marginText = (v: number | null | undefined) => v === null || v === undefined ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}点`;
export const rankText = (v: number | null | undefined) => v === null || v === undefined ? '—' : `${v.toFixed(1)}位`;

/** ルールから計算できる注意書き（Garnet は理由を言わないので、その補い） */
export function assistWarnings(G: GameState): string[] {
    const me = G.players[HUMAN_SEAT];
    const out: string[] = [];
    if (G.phase === 'work' || G.phase === 'payday') {
        const wage = getWagePerWorker(G.round) * humanWorkerCount(me);
        const short = wage - me.money;
        if (short > 0) {
            const sellable = me.buildings.length;
            out.push(`賃金 $${wage} に $${short} 足りません（${sellable ? '建物を売るか、' : ''}払えない分は1人 −3点の未払い）。`);
        }
    }
    if (G.phase === 'work' && me.hand.length > me.maxHandSize) {
        out.push(`手札 ${me.hand.length} 枚が上限 ${me.maxHandSize} 枚を超えています（ラウンドの終わりに捨てる）。`);
    }
    if (G.phase === 'work' && G.round === 9) out.push('最終ラウンド：残ったお金と建物の点がそのまま得点です。');
    return out;
}
