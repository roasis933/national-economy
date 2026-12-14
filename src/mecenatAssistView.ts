// メセナの上達モード：画面側の小物（判定・候補の並べ方）。先読みの本体（Worker）は読み込まない。
import type { MecenatAssistResult } from './mecenatAssistAnalysis';
import type { Grade, GradeInfo } from './assist';

/** 判定に要る、推奨の手と同じ世界で比べた数 */
export const MECENAT_GRADE_MIN_WORLDS = 8;

/**
 * あなたが選んだ手の判定。推奨の手と同じ世界どうしで比べた平均順位の差（loss）だけを使う。
 * 先読みを終えていない局面・労働フェーズ以外・選んだ手を全部の世界で調べ終えていない局面では出さない。
 */
export function gradeMecenatMove(r: MecenatAssistResult, chosen: number): GradeInfo | null {
    if (!r.searched || !r.complete || r.best === null || r.worlds < MECENAT_GRADE_MIN_WORLDS) return null;
    if (chosen < 0 || chosen >= r.moves.length || r.n[chosen] < r.worlds) return null;
    const loss = r.loss[chosen];
    if (loss === null) return null;
    // 勝負が決まった局面（調べたどの手でも、あなたの手でも順位が変わらない）は判定しない
    const ranks = [...new Set([...r.evaluated, chosen])].map(i => r.rank[i]).filter((v): v is number => v !== null);
    if (ranks.length > 1 && Math.max(...ranks) - Math.min(...ranks) < 0.05 && (ranks[0] > 3.9 || ranks[0] < 1.1)) return null;
    const lossRank = Math.max(0, loss);
    const se = r.lossSe[chosen];
    const lossWin = Math.max(0, (r.win[r.best] ?? 0) - (r.win[chosen] ?? 0));
    let grade: Grade;
    if (chosen === r.best) grade = '最善';
    else if (lossRank <= Math.max(0.08, 2 * (se ?? Infinity))) grade = '好手';
    else if (lossRank < 0.35) grade = '疑問手';
    else grade = '悪手';
    return { grade, lossRank, lossWin, chosen, best: r.best };
}

export type MecenatCandidateView =
    /** 推奨の手 */
    | { index: number; kind: 'best' }
    /** 最後まで（推奨と同じ世界の数まで）調べた手 */
    | { index: number; kind: 'full' }
    /** 途中で打ち切った手（第一候補に対する順位報酬の差が 0 以下だった）。n はそこまでの世界の数 */
    | { index: number; kind: 'pruned'; n: number };

/** 先読みした候補を、推奨→最後まで調べた手→打ち切った手の順に並べる。同じ名前の手（大工が2つ等）は1つにまとめる */
export function mecenatCandidateViews(r: MecenatAssistResult, names: string[]): { views: MecenatCandidateView[]; outside: number } {
    if (!r.searched || !r.complete || r.best === null) return { views: [], outside: 0 };
    const best = r.best;
    const seen = new Set<string>();
    const key = (i: number) => names[i] ?? String(i);
    const views: MecenatCandidateView[] = [];
    const push = (view: MecenatCandidateView) => {
        if (seen.has(key(view.index))) return;
        seen.add(key(view.index));
        views.push(view);
    };
    push({ index: best, kind: 'best' });
    const full = r.evaluated.filter(i => i !== best && !r.pruned.includes(i))
        .sort((a, b) => (r.loss[a] ?? 9) - (r.loss[b] ?? 9) || a - b);
    for (const i of full) push({ index: i, kind: 'full' });
    const pruned = r.pruned.filter(i => i !== best).sort((a, b) => r.gainN[b] - r.gainN[a] || (r.gains[b] ?? -9) - (r.gains[a] ?? -9));
    for (const i of pruned) push({ index: i, kind: 'pruned', n: r.gainN[i] });
    const outsideNames = new Set(r.moves.map((_, i) => i).filter(i => !r.evaluated.includes(i)).map(key).filter(name => !seen.has(name)));
    return { views, outside: outsideNames.size };
}
