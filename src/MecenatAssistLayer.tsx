// メセナの上達モード：ヒント（推奨と、その根拠・見積もり）・一手ごとの判定・対局後の振り返り。
// Glory の上達モード（AssistLayer.tsx）と同じ見た目の部品に、メセナの先読みの区別を足したもの。
//  - 推奨は、研究で採用した先読み（Bronze ＋ 64 世界）が選ぶ手。Bronze の第一候補から離れるのは、順位報酬の対の差が
//    ぶれ（標準誤差）の2倍を超えたときだけ。1位の割合は「見積もり」として分けて出し、推奨の根拠には使わない。
//  - 途中で打ち切った手は、世界の数を添えて薄く出す。最後まで調べた手とは数字を並べない。
//  - 先読みの対象外の手・労働フェーズ以外は、先読みしていないとだけ書く（方策の推し度で並べた表示はしない）。
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { describeMove, HUMAN_SEAT, moveTargetSelector, pct, rankText, sameMove, type GradeInfo } from './assist';
import type { MecenatAssistResult } from './mecenatAssistAnalysis';
import type { MecenatAssistWorkerMessage, MecenatAssistWorkerReply } from './mecenatAssistWorker';
import { gradeMecenatMove, mecenatCandidateViews } from './mecenatAssistView';
import { mecenatFrame } from './mecenatObservation';
import { mecenatRecord } from './mecenatRecord';
import type { GameState } from './types';
import './assist.css';

type Move = [string, (string | number)?];

const activeSeat = (G: GameState, curPid: string) =>
    String(G.paydayState?.currentPlayerIndex ?? G.cleanupState?.currentPlayerIndex ?? curPid);

export interface MecenatAssistState {
    enabled: boolean;
    position: number;
    humanTurn: boolean;
    phase: string;
    results: Record<number, MecenatAssistResult>;
    labels: Record<number, string[]>;
    chosen: Record<number, number>;
    grades: Record<number, GradeInfo>;
    /** 調べられなかった局面（候補の食い違い・失敗） */
    errors: Record<number, 'mismatch' | 'failed'>;
    /** 調べ物（判定のための追加を含む）を終えた局面 */
    finished: Record<number, true>;
    toast: { position: number; grade: GradeInfo; key: number } | null;
    failed: boolean;
}

export function useMecenatAssist(G: GameState, curPid: string, enabled: boolean): MecenatAssistState {
    const record = mecenatRecord(G);
    const position = record?.actions.length ?? 0;
    const humanTurn = enabled && !!record && G.phase !== 'gameEnd' && activeSeat(G, curPid) === HUMAN_SEAT;
    const worker = useRef<Worker | null>(null);
    const requested = useRef(new Map<number, Move[]>());
    const [results, setResults] = useState<Record<number, MecenatAssistResult>>({});
    const [labels, setLabels] = useState<Record<number, string[]>>({});
    const [chosen, setChosen] = useState<Record<number, number>>({});
    const [errors, setErrors] = useState<Record<number, 'mismatch' | 'failed'>>({});
    const [finished, setFinished] = useState<Record<number, true>>({});
    const [toast, setToast] = useState<MecenatAssistState['toast']>(null);
    const [failed, setFailed] = useState(false);
    const toasted = useRef(new Set<number>());
    const lastChosen = useRef(-1);

    useEffect(() => {
        if (!enabled) return;
        let w: Worker;
        try {
            w = new Worker(new URL('./mecenatAssistWorker.ts', import.meta.url), { type: 'module' });
        } catch {
            setFailed(true);
            return;
        }
        worker.current = w;
        w.addEventListener('message', ({ data }: MessageEvent<MecenatAssistWorkerReply>) => {
            if (data.type === 'result') {
                setResults(prev => ({ ...prev, [data.result.position]: data.result }));
                if (data.done) setFinished(prev => prev[data.result.position] ? prev : { ...prev, [data.result.position]: true });
            }
            else setErrors(prev => ({ ...prev, [data.position]: data.error }));
        });
        w.addEventListener('error', () => setFailed(true));
        return () => { w.terminate(); worker.current = null; };
    }, [enabled]);

    const send = (message: MecenatAssistWorkerMessage) => worker.current?.postMessage(message);

    // あなたの手番になったら、その局面を調べ始める（労働フェーズ以外も、先読みしないことを Worker が返す）
    useEffect(() => {
        if (!humanTurn || !record || requested.current.has(position)) return;
        let moves: Move[];
        try {
            moves = mecenatFrame(G, Number(HUMAN_SEAT)).candidates.map(candidate => candidate.move);
        } catch {
            return;
        }
        requested.current.set(position, moves);
        setLabels(prev => ({ ...prev, [position]: moves.map(move => describeMove(G, move)) }));
        send({
            type: 'analyze',
            request: { position, seed: record.seed, actions: record.actions.map(a => ({ ...a, args: [...a.args] })), moves },
        });
    }, [humanTurn, position, record, G]);

    // あなたが手を打ったら、選んだ手を記録する（判定のために同じ世界で調べてもらう）
    useEffect(() => {
        if (!record) return;
        for (const [p, moves] of requested.current) {
            if (p >= position || chosen[p] !== undefined) continue;
            const action = record.actions[p];
            if (!action || action.player !== HUMAN_SEAT) continue;
            const index = moves.findIndex(move => sameMove(move, action.move, action.args));
            if (index < 0) continue;
            setChosen(prev => ({ ...prev, [p]: index }));
            lastChosen.current = Math.max(lastChosen.current, p);
            send({ type: 'chosen', position: p, index });
        }
    }, [position, record, chosen]);

    // 取り消した配置（置いたあと、次の確定より前に取り消した手）は、判定・振り返りから外す
    const cancelled = useMemo(() => {
        const out = new Set<number>();
        if (!record) return out;
        for (const p of Object.keys(chosen).map(Number)) {
            for (let q = p + 1; q < record.actions.length; q++) {
                const a = record.actions[q];
                if (a.player !== HUMAN_SEAT) break;
                if (a.move === 'cancelAction') { out.add(p); break; }
                if (a.move.startsWith('placeWorker') || a.move.startsWith('confirm')) break;
            }
        }
        return out;
    }, [record, chosen, position]);

    const grades = useMemo(() => {
        const out: Record<number, GradeInfo> = {};
        for (const [p, index] of Object.entries(chosen)) {
            if (cancelled.has(Number(p))) continue;
            const r = results[Number(p)];
            const g = r && gradeMecenatMove(r, index);
            if (g) out[Number(p)] = g;
        }
        return out;
    }, [chosen, results, cancelled]);

    // 直前に打った手の判定が出たら、短く知らせる
    useEffect(() => {
        const p = lastChosen.current;
        const g = grades[p];
        if (!g || toasted.current.has(p)) return;
        toasted.current.add(p);
        setToast({ position: p, grade: g, key: Date.now() });
    }, [grades]);
    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 3200);
        return () => clearTimeout(t);
    }, [toast]);

    const kept = useMemo(() => Object.fromEntries(Object.entries(chosen).filter(([p]) => !cancelled.has(Number(p)))), [chosen, cancelled]);
    return { enabled, position, humanTurn, phase: G.phase, results, labels, chosen: kept, grades, errors, finished, toast, failed };
}

const shortName = (raw: string) => raw.replace(/に置く$/, '');

/** 推奨の手との平均順位の差（同じ世界どうし）が、ぶれ（標準誤差の2倍）の範囲か。推奨より良く見えても範囲内ならこちら */
const withinNoise = (r: MecenatAssistResult, i: number) => {
    const loss = r.loss[i];
    return loss === null || loss <= Math.max(0.08, 2 * (r.lossSe[i] ?? Infinity));
};

/** 職場トレイの下のヒント行（固定高1行。タップで詳細シートを開く） */
export function MecenatHintBar({ assist }: { assist: MecenatAssistState }) {
    const [showDetail, setShowDetail] = useState(false);
    useEffect(() => {
        setShowDetail(false);
    }, [assist.position, assist.humanTurn]);

    if (!assist.enabled) return null;
    const idle = (main: string, tag = 'Bronze') => (
        <div className="assist-hint-bar assist-hint-idle assist-hint-mecenat" role="status" aria-live="polite">
            <span className="assist-hint-tag">{tag}</span>
            <span className="assist-hint-main">{main}</span>
        </div>
    );
    if (!assist.humanTurn) return idle('相手の手番です');
    const r = assist.results[assist.position];
    const names = assist.labels[assist.position] ?? [];
    if (assist.failed || assist.errors[assist.position] || r?.error || r?.fallback) return idle('この場面は先読みできませんでした', '先読みなし');
    if (assist.phase !== 'work') return idle('先読みは労働フェーズのみ', '先読みなし');
    if (!r) return idle('先読みの準備中…', '先読み');
    if (!r.searched) return idle('選択肢が1つのため先読みなし', '先読みなし');
    if (!r.complete || r.best === null) return idle(`先読み中…（${r.worlds}/${r.target} 世界）`, '先読み');

    const { views, outside } = mecenatCandidateViews(r, names);
    const best = r.best;
    const leadName = shortName(names[best] ?? '');
    const switched = best !== r.policyIndex;
    const reason = switched
        ? `Bronze の第一候補（${shortName(names[r.policyIndex] ?? '')}）より順位がはっきり良い手`
        : 'Bronze の第一候補（ほかの手は、はっきりとは上回らず）';
    const others = views.filter(v => v.kind !== 'best');
    return (
        <>
            <button
                type="button"
                className="assist-hint-bar assist-hint-mecenat assist-hint-interactive"
                aria-haspopup="dialog"
                aria-expanded={showDetail}
                onClick={() => setShowDetail(true)}
            >
                <span className="assist-hint-tag">推奨</span>
                <span className="assist-hint-main">
                    <b>{leadName}</b> · 平均{rankText(r.rank[best])} · 1位 {pct(r.win[best])}
                </span>
                <span className="assist-hint-more" aria-hidden="true">詳細 ▸</span>
            </button>
            {showDetail && createPortal(
                <div className="assist-detail-backdrop" onClick={() => setShowDetail(false)}>
                    <section className="assist-detail-sheet" role="dialog" aria-modal="true" aria-label="AI先読みの詳細" onClick={e => e.stopPropagation()}>
                        <header>
                            <h2>AI先読みの詳細</h2>
                            <button type="button" className="btn-ghost" onClick={() => setShowDetail(false)}>閉じる</button>
                        </header>
                        <div className="assist-detail-lead">
                            <span className="assist-hint-tag">推奨</span>
                            <b>{leadName}</b>
                            <span className="assist-detail-stat">平均{rankText(r.rank[best])}</span>
                            <span className="assist-detail-stat">1位の見込み {pct(r.win[best])}（{r.n[best]}世界の見積もり）</span>
                        </div>
                        <p className="assist-detail-reason">{reason}</p>
                        {(others.length > 0 || outside > 0) && (
                            <ul className="assist-detail-list">
                                {others.map(v => v.kind === 'full' ? (
                                    <li key={v.index}>
                                        <b>{shortName(names[v.index] ?? '')}</b>
                                        <span>
                                            平均{rankText(r.rank[v.index])}
                                            {withinNoise(r, v.index) ? '（推奨との差はぶれの範囲）' : `（推奨より${(r.loss[v.index] ?? 0).toFixed(1)}位下）`}
                                        </span>
                                    </li>
                                ) : (
                                    <li key={v.index} className="assist-detail-pruned">
                                        <b>{shortName(names[v.index] ?? '')}</b>
                                        <span>途中で打ち切り（{v.kind === 'pruned' ? v.n : 0}世界）</span>
                                    </li>
                                ))}
                                {outside > 0 && <li className="assist-detail-pruned"><span>ほか{outside}手は先読みの対象外</span></li>}
                            </ul>
                        )}
                    </section>
                </div>,
                document.body,
            )}
        </>
    );
}

type Badge = { key: string; left: number; top: number; label: string };
type ToastAnchor = { top: number; right: number; maxWidth: number } | { top: number; center: true };

function computeToastAnchor(): ToastAnchor | null {
    const turnStrip = document.querySelector('.ph-turn-strip');
    if (turnStrip) {
        const rect = turnStrip.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            const turnPill = turnStrip.querySelector('.ph-turn')?.getBoundingClientRect();
            const usedLeft = turnPill ? Math.max(0, turnPill.right - rect.left) : 0;
            return {
                top: Math.round(rect.top + rect.height / 2),
                right: Math.max(8, Math.round(window.innerWidth - rect.right)),
                maxWidth: Math.max(130, Math.round(rect.width - usedLeft - 8)),
            };
        }
    }
    const header = document.querySelector('.ph-topbar, .game-header, .public-top-bar');
    if (header) {
        const rect = header.getBoundingClientRect();
        if (rect.height > 0) return { top: Math.round(rect.bottom + 8), center: true };
    }
    return null;
}

/** 推奨の手の外枠に小さな印を貼り、打った手の判定を短く知らせる */
export function MecenatAssistHud({ assist, G }: { assist: MecenatAssistState; G: GameState }) {
    const [badges, setBadges] = useState<Badge[]>([]);
    const [toastAnchor, setToastAnchor] = useState<ToastAnchor | null>(null);
    const current = assist.humanTurn && assist.phase === 'work' ? assist.results[assist.position] : undefined;
    const best = current?.searched && current.complete && !current.fallback && !current.error ? current.best : null;

    useEffect(() => {
        if (!assist.toast) { setToastAnchor(null); return; }
        const update = () => setToastAnchor(computeToastAnchor());
        update();
        window.addEventListener('resize', update, { passive: true });
        return () => window.removeEventListener('resize', update);
    }, [assist.toast]);

    useEffect(() => {
        let frame = 0;
        const tick = () => {
            const dialogOpen = !!document.querySelector('[role="dialog"][aria-modal="true"]');
            if (current && best !== null && !dialogOpen) {
                const next: Badge[] = [];
                const names = assist.labels[assist.position] ?? [];
                // 印は推奨の手そのものだけに付ける（同じ名前の職場でも、打ち切った方には付けない）
                for (const j of [best]) {
                    const selector = moveTargetSelector(G, current.moves[j]);
                    const el = selector ? document.querySelector(selector) : null;
                    if (!el) continue;
                    const rect = el.getBoundingClientRect();
                    const scroller = el.closest('.workplaces-area, .my-buildings-scroll, .hand-fan');
                    const clip = scroller?.getBoundingClientRect();
                    if (rect.width === 0 || clip && (rect.bottom < clip.top + 8 || rect.top > clip.bottom - 8)) continue;
                    next.push({
                        key: `${j}`,
                        left: Math.max(4, Math.round(rect.left - 3)),
                        top: Math.max(4, Math.round(Math.max(rect.top - 5, (clip?.top ?? rect.top) - 2))),
                        label: `${names[best] ?? 'この手'}（先読みの推奨）`,
                    });
                }
                setBadges(prev => JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
            } else {
                setBadges(prev => prev.length ? [] : prev);
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [current, best, G, assist.labels, assist.position]);

    if (!assist.enabled) return null;
    const toast = assist.toast;
    const gradeText = (p: number, g: GradeInfo) => {
        const name = assist.labels[p]?.[g.chosen];
        const head = name ? `${shortName(name)}：` : '';
        return g.grade === '最善' || g.grade === '好手' ? `${head}${g.grade}` : `${head}${g.grade}（-${g.lossRank.toFixed(1)}位）`;
    };
    const toastStyle: React.CSSProperties | undefined = toastAnchor
        ? ('center' in toastAnchor
            ? { top: toastAnchor.top }
            : { top: toastAnchor.top, left: 'auto', right: toastAnchor.right, transform: 'translateY(-50%)', maxWidth: toastAnchor.maxWidth })
        : undefined;
    return createPortal(
        <div className="assist-root">
            {toast && (
                <div key={toast.key} className="assist-toast" data-grade={toast.grade.grade} role="status" style={toastStyle}>
                    {gradeText(toast.position, toast.grade)}
                </div>
            )}
            {badges.map(b => (
                <span key={b.key} className="assist-badge" data-place={0} aria-label={b.label} style={{ left: b.left, top: b.top }}>
                    <i>★</i>
                </span>
            ))}
        </div>,
        document.body,
    );
}

export function MecenatReviewButton({ assist, onOpen }: { assist: MecenatAssistState; onOpen: () => void }) {
    if (!assist.enabled) return null;
    return <button type="button" className="btn-ghost assist-review-open" onClick={onOpen}>振り返り</button>;
}

/** 対局後の振り返り（Glory と同じ形。「この場面からやり直す」は無い） */
export function MecenatReview({ assist, onClose }: { assist: MecenatAssistState; onClose: () => void }) {
    const positions = Object.keys(assist.chosen).map(Number).sort((a, b) => a - b);
    const searched = positions.filter(p => assist.results[p]?.searched && !assist.results[p]?.fallback);
    const finished = searched.filter(p => assist.grades[p]);
    const points = finished.map(p => {
        const r = assist.results[p];
        return { p, round: r.round, rank: r.rank[r.best!] ?? 4, grade: assist.grades[p] };
    });
    const mistakes = finished
        .filter(p => assist.grades[p].grade === '疑問手' || assist.grades[p].grade === '悪手')
        .sort((a, b) => assist.grades[b].lossRank - assist.grades[a].lossRank)
        .slice(0, 3);
    const counts = (['最善', '好手', '疑問手', '悪手'] as const).map(g => [g, finished.filter(p => assist.grades[p].grade === g).length] as const);
    const W = 320, H = 120, pad = 8;
    const x0 = pad + 18;
    const x = (i: number) => x0 + (points.length <= 1 ? 0 : i * (W - pad - x0) / (points.length - 1));
    const y = (rank: number) => pad + (rank - 1) / 3 * (H - pad * 2);
    const roundStarts = points.map((pt, i) => i === 0 || pt.round !== points[i - 1].round ? { i, round: pt.round } : null).filter(Boolean) as { i: number; round: number }[];
    const detail = (r: MecenatAssistResult, i: number) => `平均${rankText(r.rank[i])} · 1位の見込み ${pct(r.win[i])}（${r.n[i]}世界の見積もり）`;

    return (
        <div className="assist-review-backdrop" onClick={onClose}>
            <section className="assist-review" role="dialog" aria-modal="true" aria-label="振り返り" onClick={e => e.stopPropagation()}>
                <header>
                    <h2>振り返り</h2>
                    <button type="button" className="btn-ghost" onClick={onClose}>閉じる</button>
                </header>
                <p className="assist-note">労働フェーズの手を、Bronze の先読み（最大64世界）で調べた結果です。判定は、推奨の手と同じ世界どうしで比べた平均順位の差で決めます。</p>
                {searched.some(p => !assist.finished[p]) && (
                    <p className="assist-note">先読みの残り {searched.filter(p => !assist.finished[p]).length} 場面を調べています…</p>
                )}
                <div className="assist-review-counts">
                    {counts.map(([g, n]) => <span key={g} data-grade={g}>{g}<b>{n}</b></span>)}
                </div>
                {points.length > 1 && (
                    <figure className="assist-chart">
                        <figcaption>あなたの手番ごとの予想順位（推奨の手を打った場合。上が1位）</figcaption>
                        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="予想順位の推移">
                            {[1, 2, 3, 4].map(v => (
                                <g key={v}>
                                    <line x1={pad + 14} x2={W - pad} y1={y(v)} y2={y(v)} className="assist-chart-grid" />
                                    <text x={pad} y={y(v) + 3} className="assist-chart-label">{v}位</text>
                                </g>
                            ))}
                            {roundStarts.map(({ i, round }, k) => {
                                const next = roundStarts[k + 1];
                                const roomy = !next || x(next.i) - x(i) >= 16;
                                return (
                                    <g key={round}>
                                        <line x1={x(i)} x2={x(i)} y1={pad} y2={H - pad} className="assist-chart-round" />
                                        {roomy && <text x={Math.min(x(i) + 2, W - 14)} y={H - 2} className="assist-chart-label">R{round}</text>}
                                    </g>
                                );
                            })}
                            <polyline className="assist-chart-line" points={points.map((pt, i) => `${x(i)},${y(pt.rank)}`).join(' ')} />
                            {points.map((pt, i) => {
                                const no = mistakes.indexOf(pt.p);
                                return (pt.grade.grade === '疑問手' || pt.grade.grade === '悪手') && (
                                    <g key={pt.p}>
                                        <circle cx={x(i)} cy={y(pt.rank)} r={no >= 0 ? 5.5 : 3} data-grade={pt.grade.grade} />
                                        {no >= 0 && <text x={x(i)} y={y(pt.rank) + 2.5} textAnchor="middle" className="assist-chart-no">{no + 1}</text>}
                                    </g>
                                );
                            })}
                        </svg>
                    </figure>
                )}
                <h3>大きく損をした手</h3>
                {mistakes.length === 0 ? <p className="assist-note">{finished.length ? '目立った悪手はありませんでした。' : 'まだ判定できる手がありません。'}</p> : (
                    <ol className="assist-mistakes">
                        {mistakes.map((p, no) => {
                            const r = assist.results[p];
                            const g = assist.grades[p];
                            const names = assist.labels[p] ?? [];
                            return (
                                <li key={p}>
                                    <p className="assist-mistake-head">
                                        <i className="assist-mistake-no">{no + 1}</i>
                                        <span data-grade={g.grade}>{g.grade}</span>第{r.round}ラウンド
                                        <b className="assist-mistake-loss">{g.lossRank.toFixed(1)}位 損（{r.lossN[g.chosen]}世界で比較）</b>
                                    </p>
                                    <dl>
                                        <div><dt>あなた</dt><dd>{names[g.chosen]}<small>{detail(r, g.chosen)}</small></dd></div>
                                        <div><dt>おすすめ</dt><dd>{names[g.best]}<small>{detail(r, g.best)}</small></dd></div>
                                    </dl>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </section>
        </div>
    );
}
