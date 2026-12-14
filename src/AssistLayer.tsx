// 上達モード：ヒント（候補手の勝率）・形勢メーター・一手ごとの判定・対局後の振り返り
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AssistResult } from './assistAnalysis';
import type { AssistWorkerMessage, AssistWorkerReply } from './assistWorker';
import {
    ASSIST_FOCUS_WORLDS, HUMAN_SEAT, describeMove, gradeMove, marginText, moveTargetSelector, pct, rankMoves, rankText,
    sameMove, type GradeInfo,
} from './assist';
import { learnedFrame, type Move } from './learnedObservation';
import type { Net } from './learnedPolicy';
import { mecenatPolicyHint, type PolicyHint } from './mecenatHint';
import type { GameState } from './types';
import './assist.css';

type ReplayAction = NonNullable<GameState['learnedMatch']>['actions'][number];

const activeSeat = (G: GameState, curPid: string) =>
    String(G.paydayState?.currentPlayerIndex ?? G.cleanupState?.currentPlayerIndex ?? curPid);

export interface AssistState {
    enabled: boolean;
    /** search：Garnet の先読み（勝率・順位）。policy：方策だけの「AI の直感」（メセナの第1段階） */
    kind: 'search' | 'policy';
    model: string;
    policy: (PolicyHint & { names: string[] }) | null;
    position: number;
    humanTurn: boolean;
    results: Record<number, AssistResult>;
    labels: Record<number, string[]>;
    chosen: Record<number, number>;
    grades: Record<number, GradeInfo>;
    toast: { position: number; grade: GradeInfo; key: number } | null;
    failed: boolean;
}

export function useAssist(G: GameState, curPid: string, enabled: boolean): AssistState {
    const record = G.learnedMatch;
    const position = record?.actions.length ?? 0;
    const humanTurn = enabled && !!record && G.phase !== 'gameEnd' && activeSeat(G, curPid) === HUMAN_SEAT;
    const worker = useRef<Worker | null>(null);
    const requested = useRef(new Map<number, { moves: ReplayAction[] | null; frameMoves: [string, (string | number)?][] }>());
    const [results, setResults] = useState<Record<number, AssistResult>>({});
    const [labels, setLabels] = useState<Record<number, string[]>>({});
    const [chosen, setChosen] = useState<Record<number, number>>({});
    const [toast, setToast] = useState<AssistState['toast']>(null);
    const [failed, setFailed] = useState(false);
    const toasted = useRef(new Set<number>());
    const lastChosen = useRef(-1);

    useEffect(() => {
        if (!enabled) return;
        let w: Worker;
        try {
            w = new Worker(new URL('./assistWorker.ts', import.meta.url), { type: 'module' });
        } catch {
            setFailed(true);
            return;
        }
        worker.current = w;
        w.addEventListener('message', ({ data }: MessageEvent<AssistWorkerReply>) => {
            if (data.type === 'result') setResults(prev => ({ ...prev, [data.result.position]: data.result }));
            else if (data.error === 'failed') setFailed(true);
        });
        w.addEventListener('error', () => setFailed(true));
        return () => { w.terminate(); worker.current = null; };
    }, [enabled]);

    const send = (message: AssistWorkerMessage) => worker.current?.postMessage(message);

    // あなたの手番になったら、その局面を調べ始める
    useEffect(() => {
        if (!humanTurn || !record || requested.current.has(position)) return;
        let frame;
        try {
            frame = learnedFrame(G, Number(HUMAN_SEAT), curPid);
        } catch {
            return;
        }
        const moves = frame.candidates.map(candidate => candidate.move);
        requested.current.set(position, { moves: null, frameMoves: moves });
        setLabels(prev => ({ ...prev, [position]: moves.map(move => describeMove(G, move)) }));
        send({
            type: 'analyze', focus: true,
            request: { position, seed: record.seed, actions: record.actions.map(a => ({ ...a, args: [...a.args] })), moves, worlds: ASSIST_FOCUS_WORLDS },
        });
    }, [humanTurn, position, record, G, curPid]);

    // あなたが手を打ったら、選んだ手を記録する（先読みの対象外なら足してもらう）
    useEffect(() => {
        if (!record) return;
        for (const [p, entry] of requested.current) {
            if (p >= position || chosen[p] !== undefined) continue;
            const action = record.actions[p];
            if (!action || action.player !== HUMAN_SEAT) continue;
            const index = entry.frameMoves.findIndex(move => sameMove(move, action.move, action.args));
            if (index < 0) continue;
            setChosen(prev => ({ ...prev, [p]: index }));
            lastChosen.current = Math.max(lastChosen.current, p);
            send({ type: 'chosen', position: p, index });
        }
    }, [position, record, chosen]);

    const grades = useMemo(() => {
        const out: Record<number, GradeInfo> = {};
        for (const [p, index] of Object.entries(chosen)) {
            const r = results[Number(p)];
            const g = r && r.worlds >= r.target && gradeMove(r, index);
            if (g) out[Number(p)] = g;
        }
        return out;
    }, [chosen, results]);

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

    return { enabled, kind: 'search', model: 'Garnet', policy: null, position, humanTurn, results, labels, chosen, grades, toast, failed };
}

/** メセナのヒント（第1段階）。人間の席（P1）の観測だけで、方策の確率を出す。先読み・判定・振り返りはない */
export function usePolicyAssist(G: GameState, curPid: string, net: Net | null, model: string): AssistState {
    const enabled = !!net;
    const humanTurn = enabled && G.phase !== 'gameEnd' && activeSeat(G, curPid) === HUMAN_SEAT;
    const policy = useMemo(() => {
        if (!humanTurn || !net) return null;
        try {
            const hint = mecenatPolicyHint(net, G, Number(HUMAN_SEAT));
            return { ...hint, names: hint.moves.map(move => describeMove(G, move as Move)) };
        } catch {
            return null;
        }
    }, [humanTurn, net, G]);
    return { enabled, kind: 'policy', model, policy, position: 0, humanTurn, results: {}, labels: {}, chosen: {}, grades: {}, toast: null, failed: false };
}

/** 方策の確率の高い順に上位 n 手。同じ名前の手（大工が2つ等）は同じ手なので、確率を足して1つにまとめる */
export function topPolicyMoves(assist: AssistState, n: number): { index: number; name: string; prob: number }[] {
    const policy = assist.policy;
    if (!policy) return [];
    const byName = new Map<string, { index: number; name: string; prob: number; best: number }>();
    policy.prob.forEach((prob, index) => {
        const name = policy.names[index] ?? String(index);
        const entry = byName.get(name);
        if (!entry) byName.set(name, { index, name, prob, best: prob });
        else {
            entry.prob += prob;
            if (prob > entry.best) { entry.best = prob; entry.index = index; }
        }
    });
    return [...byName.values()].sort((a, b) => b.prob - a.prob).slice(0, n).map(({ index, name, prob }) => ({ index, name, prob }));
}

// ------------------------------------------------------------------
// 盤面の上の推奨マーク（外枠のみ）と、職場トレイ下の専用ヒント行
// ------------------------------------------------------------------

type Badge = { key: string; left: number; top: number; place: number; label: string };

function uniqueTopMoves(assist: AssistState) {
    const current = assist.humanTurn ? assist.results[assist.position] : undefined;
    const ranked = current ? rankMoves(current) : [];
    const names = assist.labels[assist.position] ?? [];
    const seen = new Set<string>();
    const top = ranked.filter(m => {
        const name = names[m.index] ?? String(m.index);
        if (seen.has(name)) return false;
        seen.add(name);
        return true;
    }).slice(0, 4);
    return { current, names, top };
}

export function AssistHintBar({ assist }: { assist: AssistState }) {
    if (!assist.enabled) return null;
    if (assist.kind === 'policy') return <PolicyHintBar assist={assist} />;
    const { current, names, top } = uniqueTopMoves(assist);
    if (!assist.humanTurn) {
        return (
            <div className="assist-hint-bar assist-hint-idle" aria-live="polite">
                <span className="assist-hint-tag">Garnet</span>
                <span className="assist-hint-main">相手の手番です</span>
            </div>
        );
    }
    if (!current || top.length === 0) {
        return (
            <div className="assist-hint-bar assist-hint-idle" aria-live="polite">
                <span className="assist-hint-tag">Garnet</span>
                <span className="assist-hint-main">おすすめの候補を計算しています…</span>
            </div>
        );
    }
    const shortName = (raw: string) => raw.replace(/に置く$/, '');
    const lead = top[0];
    const leadName = shortName(names[lead.index] ?? '');
    const searched = lead.win !== null;
    const flat = top.every(m => m.rank !== null && Math.abs(m.rank - (lead.rank ?? 0)) < 0.05);

    const ties: string[] = [];
    let runnerUp: { name: string; loss: number } | null = null;
    if (searched) {
        for (const m of top.slice(1)) {
            const name = shortName(names[m.index] ?? '');
            const loss = lead.rank !== null && m.rank !== null ? m.rank - lead.rank : null;
            if (m.tie || loss === null || loss < 0.05) {
                if (name) ties.push(name);
            } else if (!runnerUp && name) {
                runnerUp = { name, loss };
            }
        }
    }

    const detail = !searched
        ? `${leadName} · 候補度 ${pct(lead.policy)}（計算中）`
        : `${leadName} · 1位見込み ${pct(lead.win)} · ${flat ? marginText(lead.margin) : `平均${lead.rank !== null ? `${lead.rank.toFixed(1)}位` : '—'}`}`;

    return (
        <div className="assist-hint-bar" role="status" aria-live="polite">
            <span className="assist-hint-tag">推奨</span>
            <span className="assist-hint-main">{detail}</span>
            {ties.length > 0 && (
                <span className="assist-hint-sub">互角: {ties.join(' / ')}</span>
            )}
            {ties.length === 0 && runnerUp && (
                <span className="assist-hint-sub">次点: {runnerUp.name}（−{runnerUp.loss.toFixed(1)}位）</span>
            )}
        </div>
    );
}

// 推奨度の表し方：0% や 100% と言い切らない（方策の確率は端に寄りやすい）
const policyPct = (p: number) => p >= 0.995 ? '99%超' : p < 0.005 ? '1%未満' : `${Math.round(p * 100)}%`;

// 方策だけのヒント：上位3手と推奨度。勝率ではないことが分かる書き方にする
function PolicyHintBar({ assist }: { assist: AssistState }) {
    const tag = `${assist.model}の直感`;
    if (!assist.humanTurn) {
        return (
            <div className="assist-hint-bar assist-hint-idle" aria-live="polite">
                <span className="assist-hint-tag">{tag}</span>
                <span className="assist-hint-main">相手の手番です</span>
            </div>
        );
    }
    const top = topPolicyMoves(assist, 3);
    if (top.length === 0) {
        return (
            <div className="assist-hint-bar assist-hint-idle" aria-live="polite">
                <span className="assist-hint-tag">{tag}</span>
                <span className="assist-hint-main">候補を調べています…</span>
            </div>
        );
    }
    const shortName = (raw: string) => raw.replace(/に置く$/, '');
    return (
        <div className="assist-hint-bar assist-hint-policy" role="status" aria-live="polite">
            <span className="assist-hint-tag">{tag}</span>
            <span className="assist-hint-main">
                {top.map((m, i) => <span key={m.index} className="assist-policy-item">{i + 1}. {shortName(m.name)} <small>推奨度{policyPct(m.prob)}</small></span>)}
            </span>
            <span className="assist-hint-sub">先読みなし（勝率ではありません）</span>
        </div>
    );
}

export function AssistHud({ assist, G }: { assist: AssistState; G: GameState }) {
    const [badges, setBadges] = useState<Badge[]>([]);
    const current = assist.humanTurn ? assist.results[assist.position] : undefined;
    const ranked = useMemo(() => current ? rankMoves(current) : [], [current]);
    // 同じ名前の職場（大工が2つ等）は同じ手なので1つにまとめる
    const top1 = useMemo(() => {
        const names = assist.labels[assist.position] ?? [];
        const seen = new Set<string>();
        return ranked.filter(m => {
            const name = names[m.index] ?? String(m.index);
            if (seen.has(name)) return false;
            seen.add(name);
            return true;
        }).slice(0, 1);
    }, [ranked, assist.labels, assist.position]);

    // 推奨1番手だけ、カード外枠の左上角に小さなマークを貼る（絵柄に重ねない）
    // 札を貼る先：一番手と、同じ名前の手（大工が2つ等）
    const lead = useMemo(() => {
        if (assist.kind === 'policy') {
            const top = topPolicyMoves(assist, 1)[0];
            const policy = assist.policy;
            if (!top || !policy) return null;
            return { moves: policy.moves as Move[], name: top.name, same: policy.names.map((n, j) => j).filter(j => policy.names[j] === top.name), tag: `${assist.model} の直感` };
        }
        if (!current || top1.length === 0) return null;
        const names = assist.labels[assist.position] ?? [];
        const index = top1[0].index;
        const same = names[index] === undefined ? [index] : current.moves.map((_, j) => j).filter(j => names[j] === names[index]);
        return { moves: current.moves, name: names[index], same, tag: 'Garnet 推奨' };
    }, [assist, current, top1]);

    useEffect(() => {
        let frame = 0;
        const tick = () => {
            const dialogOpen = !!document.querySelector('[role="dialog"][aria-modal="true"]');
            if (lead && !dialogOpen) {
                const next: Badge[] = [];
                for (const j of lead.same) {
                    const selector = moveTargetSelector(G, lead.moves[j]);
                    const el = selector ? document.querySelector(selector) : null;
                    if (!el) continue;
                    const rect = el.getBoundingClientRect();
                    const scroller = el.closest('.workplaces-area, .my-buildings-scroll, .hand-fan');
                    const clip = scroller?.getBoundingClientRect();
                    if (rect.width === 0 || clip && (rect.bottom < clip.top + 8 || rect.top > clip.bottom - 8)) continue;
                    next.push({
                        key: `${j}`,
                        place: 0,
                        left: Math.max(4, Math.round(rect.left - 3)),
                        top: Math.max(4, Math.round(Math.max(rect.top - 5, (clip?.top ?? rect.top) - 2))),
                        label: `${lead.name ?? 'この手'}（${lead.tag}）`,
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
    }, [lead, G]);

    if (!assist.enabled) return null;
    const toast = assist.toast;
    // どの手の判定かを必ず添える（判定は少し遅れて出るので、次の場面の札と取り違えないように）
    const gradeText = (p: number, g: GradeInfo) => {
        const name = assist.labels[p]?.[g.chosen];
        const head = name ? `${name}：` : '';
        return g.grade === '最善' || g.grade === '好手' ? `${head}${g.grade}` : `${head}${g.grade}（${g.lossRank.toFixed(1)}位下がる）`;
    };

    return createPortal(
        <div className="assist-root">
            {toast && (
                <div key={toast.key} className="assist-toast" data-grade={toast.grade.grade} role="status">
                    {gradeText(toast.position, toast.grade)}
                </div>
            )}
            {badges.map(b => (
                <span key={b.key} className="assist-badge" data-place={b.place} aria-label={b.label}
                    style={{ left: b.left, top: b.top }}>
                    <i>★</i>
                </span>
            ))}
        </div>,
        document.body,
    );
}

// ------------------------------------------------------------------
// 対局後の振り返り
// ------------------------------------------------------------------

export function AssistReviewButton({ assist, onOpen }: { assist: AssistState; onOpen: () => void }) {
    // 振り返りは先読みの判定を使うので、方策だけのヒントでは出さない
    if (!assist.enabled || assist.kind !== 'search') return null;
    return <button type="button" className="btn-ghost assist-review-open" onClick={onOpen}>振り返り</button>;
}

// 損の大きさは、画面に出す丸めた値どうしの差にする（引き算が合って見えるように）
function lossText(r: AssistResult, g: GradeInfo) {
    const round1 = (v: number) => Math.round(v * 10) / 10;
    const rank = Math.max(0, round1(r.rank[g.chosen]!) - round1(r.rank[g.best]!));
    const mc = r.margin[g.chosen], mb = r.margin[g.best];
    const points = mc !== null && mb !== null ? Math.round(mb) - Math.round(mc) : null;
    return `${rank.toFixed(1)}位 損${points !== null && points > 0 ? ` · ${points}点差` : ''}`;
}

export function AssistReview({ assist, actions, onRetry, onClose }: {
    assist: AssistState;
    actions: ReplayAction[];
    onRetry?: (actions: ReplayAction[]) => void;
    onClose: () => void;
}) {
    const positions = Object.keys(assist.chosen).map(Number).sort((a, b) => a - b);
    const searched = positions.filter(p => assist.results[p]?.searched);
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
    // 縦軸は予想順位（上が1位）
    const y = (rank: number) => pad + (rank - 1) / 3 * (H - pad * 2);
    const roundStarts = points.map((pt, i) => i === 0 || pt.round !== points[i - 1].round ? { i, round: pt.round } : null).filter(Boolean) as { i: number; round: number }[];

    return (
        <div className="assist-review-backdrop" onClick={onClose}>
            <section className="assist-review" role="dialog" aria-modal="true" aria-label="振り返り" onClick={e => e.stopPropagation()}>
                <header>
                    <h2>振り返り</h2>
                    <button type="button" className="btn-ghost" onClick={onClose}>閉じる</button>
                </header>
                {finished.length < searched.length && (
                    <p className="assist-note">先読みの残り {searched.length - finished.length} 場面を調べています…</p>
                )}
                <div className="assist-review-counts">
                    {counts.map(([g, n]) => <span key={g} data-grade={g}>{g}<b>{n}</b></span>)}
                </div>
                {points.length > 1 && (
                    <figure className="assist-chart">
                        <figcaption>あなたの手番ごとの予想順位（一番よい手を打った場合。上が1位）</figcaption>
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
                                        <b className="assist-mistake-loss">{lossText(r, g)}</b>
                                    </p>
                                    <dl>
                                        <div><dt>あなた</dt><dd>{names[g.chosen]}<small>{pct(r.win[g.chosen])} · {rankText(r.rank[g.chosen])} · {marginText(r.margin[g.chosen])}</small></dd></div>
                                        <div><dt>おすすめ</dt><dd>{names[g.best]}<small>{pct(r.win[g.best])} · {rankText(r.rank[g.best])} · {marginText(r.margin[g.best])}</small></dd></div>
                                    </dl>
                                    {onRetry && <button type="button" className="btn-ghost" onClick={() => onRetry(actions.slice(0, p))}>この場面からやり直す</button>}
                                </li>
                            );
                        })}
                    </ol>
                )}
            </section>
        </div>
    );
}
