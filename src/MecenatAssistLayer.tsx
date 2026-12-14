// 上達モード（メセナ）：学習済みポリシー（Bronze）による先読みなし直接推論アドバイス
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { HUMAN_SEAT, describeMove, moveTargetSelector } from './assist';
import { isConsumable } from './game';
import { perfMetrics } from './board/perfMetrics';
import {
    preloadDirectAdvice,
    requestDirectAdvice,
    type DirectAdviceTiming,
} from './directAdviceClient';
import type { Move } from './learnedObservation';
import { mecenatFrame } from './mecenatObservation';
import type { GameState } from './types';
import './assist.css';

const activeSeat = (G: GameState, curPid: string) =>
    String(G.paydayState?.currentPlayerIndex ?? G.cleanupState?.currentPlayerIndex ?? curPid);

const formatMoveLabel = (G: GameState, move: Move) =>
    describeMove(G, move).replace(/に置く$/, '');

function buildMecenatStateKey(G: GameState, curPid: string): string {
    const me = G.players[HUMAN_SEAT];
    const playersSig = Object.keys(G.players)
        .sort()
        .map((pid) => {
            const p = G.players[pid];
            const consCount = p.hand.filter(isConsumable).length;
            return `${pid}:${p.money}:${p.workers}:${p.availableWorkers}:${p.robotWorkers}:${p.unpaidDebts}:${p.vpTokens}:${p.maxHandSize}:${p.deferredConsumables ?? 0}:${p.hand.length}:${consCount}:${p.buildings.map((b) => `${b.card.uid}:${b.workerPlaced ? 1 : 0}`).join('.')}`;
        })
        .join(';');
    const handSig = me ? me.hand.map((c) => c.uid).join(',') : '';
    const discardSig = G.discard.map((c) => c.defId).join(',');
    const wpSig = G.publicWorkplaces
        .map((w) => `${w.id}:${w.workers.join(',')}`)
        .join('|');
    const ds = G.discardState
        ? `${G.discardState.callbackAction}:${G.discardState.count}:${G.discardState.selectedIndices.join(',')}:${G.discardState.excludeCardUid ?? ''}:${(G.discardState.excludeCardUids ?? []).join(',')}:${String(G.discardState.callbackData?.buildCardUid2 ?? '')}`
        : '';
    const bs = G.buildState
        ? `${G.buildState.action}:${G.buildState.selectedCardIndex ?? ''}:${G.buildState.costReduction}:${G.buildState.drawAfterBuild}`
        : '';
    const ps = G.paydayState?.playerStates[HUMAN_SEAT]
        ? `${G.paydayState.currentPlayerIndex}:${G.paydayState.playerStates[HUMAN_SEAT].step}:${G.paydayState.playerStates[HUMAN_SEAT].needsSelling ? 1 : 0}:${G.paydayState.playerStates[HUMAN_SEAT].selectedBuildingIndices.join(',')}:${G.paydayState.playerStates[HUMAN_SEAT].selectedIndices.join(',')}:${G.paydayState.playerStates[HUMAN_SEAT].confirmed ? 1 : 0}`
        : '';
    const cs = G.cleanupState?.playerStates[HUMAN_SEAT]
        ? `${G.cleanupState.currentPlayerIndex}:${G.cleanupState.playerStates[HUMAN_SEAT].selectedIndices.join(',')}:${G.cleanupState.playerStates[HUMAN_SEAT].confirmed ? 1 : 0}`
        : '';
    const dcSig = G.dualConstructionState
        ? G.dualConstructionState.selectedCardIndices.join(',')
        : '';
    return `mecenat:${G.round}:${G.phase}:${curPid}:${G.startPlayer}:${G.household}:${G.deck.length}:${discardSig}:${handSig}:${playersSig}:${wpSig}:${ds}:${bs}:${ps}:${cs}:${dcSig}`;
}

export interface MecenatDirectRecommendation {
    stateKey: string;
    move: Move;
    moves: Move[];
    label: string;
    timing: DirectAdviceTiming;
    turnStartAt: number;
    receivedAt: number;
    metricId: number;
}

export interface MecenatAssistState {
    enabled: boolean;
    humanTurn: boolean;
    loading: boolean;
    stateKey: string | null;
    recommendation: MecenatDirectRecommendation | null;
}

export function useMecenatAssist(G: GameState, currentPlayer: string, enabled: boolean): MecenatAssistState {
    const humanTurn =
        enabled &&
        G.version === 'mecenat' &&
        G.phase !== 'gameEnd' &&
        activeSeat(G, currentPlayer) === HUMAN_SEAT;
    const stateKey = humanTurn ? buildMecenatStateKey(G, currentPlayer) : null;

    const [recommendation, setRecommendation] = useState<MecenatDirectRecommendation | null>(null);
    const [loading, setLoading] = useState(false);

    const latestRef = useRef({ G, currentPlayer });
    latestRef.current = { G, currentPlayer };

    const activeStateKeyRef = useRef<string | null>(null);
    activeStateKeyRef.current = stateKey;

    const metricIdRef = useRef(0);
    const recordedMetricIdRef = useRef(0);

    // 上達モードが有効になった瞬間に Bronze モデルを事前ロード＆ウォームアップ
    useEffect(() => {
        if (!enabled) return;
        void preloadDirectAdvice('mecenat');
    }, [enabled]);

    // 人間手番かつ状態変化時に全フェーズで直接推論を実行
    useEffect(() => {
        if (!enabled || !humanTurn || !stateKey) {
            setRecommendation(null);
            setLoading(false);
            return;
        }

        let cancelled = false;
        const turnStartAt = performance.now();
        const { G: curG } = latestRef.current;

        let frame: ReturnType<typeof mecenatFrame>;
        let observationMs = 0;
        try {
            const tObs0 = performance.now();
            frame = mecenatFrame(curG, Number(HUMAN_SEAT));
            observationMs = performance.now() - tObs0;
        } catch {
            setRecommendation(null);
            setLoading(false);
            return;
        }

        const moves = frame.candidates.map((c) => c.move);
        if (moves.length === 0) {
            setRecommendation(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        void requestDirectAdvice({
            stateKey,
            game: 'mecenat',
            x: frame.x,
            a: frame.a,
            moves,
            observationMs,
        }).then((res) => {
            if (cancelled || activeStateKeyRef.current !== stateKey) return;
            if (!res || res.stateKey !== stateKey) {
                setLoading(false);
                return;
            }
            const receivedAt = performance.now();
            const label = formatMoveLabel(latestRef.current.G, res.move);
            setRecommendation({
                stateKey: res.stateKey,
                move: res.move,
                moves,
                label,
                timing: res.timing,
                turnStartAt,
                receivedAt,
                metricId: ++metricIdRef.current,
            });
            setLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, [enabled, humanTurn, stateKey]);

    const activeRecommendation =
        humanTurn && stateKey && recommendation && recommendation.stateKey === stateKey
            ? recommendation
            : null;

    // React 反映完了後の実描画タイミング（rAF）で UI 反映時間・体感遅延を計測
    useLayoutEffect(() => {
        if (!activeRecommendation) return;
        const rec = activeRecommendation;
        if (recordedMetricIdRef.current === rec.metricId) return;

        let rafId = requestAnimationFrame(() => {
            rafId = 0;
            if (recordedMetricIdRef.current === rec.metricId) return;
            recordedMetricIdRef.current = rec.metricId;
            const now = performance.now();
            perfMetrics.recordAdvice({
                game: 'mecenat',
                wasCold: rec.timing.wasCold,
                modelInitMs: rec.timing.modelInitMs,
                observationMs: rec.timing.observationMs,
                inferenceMs: rec.timing.inferenceMs,
                searchMs: rec.timing.searchMs,
                uiReflectMs: Math.max(0, now - rec.receivedAt),
                turnToDisplayMs: Math.max(0, now - rec.turnStartAt),
            });
        });

        return () => {
            if (rafId) cancelAnimationFrame(rafId);
        };
    }, [activeRecommendation]);

    return {
        enabled,
        humanTurn,
        loading: humanTurn && loading && !activeRecommendation,
        stateKey,
        recommendation: activeRecommendation,
    };
}

// ------------------------------------------------------------------
// ヒントバー（簡潔な1行表示：内部モデル名・勝率・順位・詳細は一切出さない）
// ------------------------------------------------------------------

export function MecenatHintBar({
    assist,
}: {
    assist: MecenatAssistState;
    G?: GameState;
    currentPlayer?: string;
}) {
    if (!assist.enabled) return null;

    if (!assist.humanTurn) {
        return (
            <div className="assist-hint-bar assist-hint-idle assist-hint-mecenat" role="status" aria-live="polite">
                <span className="assist-hint-main">相手の手番です</span>
            </div>
        );
    }

    if (assist.recommendation) {
        return (
            <div className="assist-hint-bar assist-hint-mecenat" role="status" aria-live="polite">
                <span className="assist-hint-tag">おすすめ</span>
                <span className="assist-hint-main"><b>{assist.recommendation.label}</b></span>
            </div>
        );
    }

    if (assist.loading) {
        return (
            <div className="assist-hint-bar assist-hint-idle assist-hint-mecenat" role="status" aria-live="polite">
                <span className="assist-hint-tag">おすすめ</span>
                <span className="assist-hint-main">準備中…</span>
            </div>
        );
    }

    return (
        <div className="assist-hint-bar assist-hint-idle assist-hint-mecenat" role="status" aria-live="polite" />
    );
}

// ------------------------------------------------------------------
// 盤面ハイライト（イベント駆動・毎フレーム rAF ループ廃止）
// ------------------------------------------------------------------

type Badge = { key: string; left: number; top: number; label: string };

function findRecommendedElement(G: GameState, move: Move, moves: Move[]): Element | null {
    if (move[0] === 'placeWorker') {
        const targetWp = G.publicWorkplaces.find((w) => w.id === move[1]);
        if (targetWp) {
            const sameNameMoves = moves.filter((m) => {
                if (m[0] !== 'placeWorker') return false;
                const wp = G.publicWorkplaces.find((w) => w.id === m[1]);
                return wp?.name === targetWp.name;
            });
            let leftmostEl: Element | null = null;
            let leftmostX = Infinity;
            for (const m of sameNameMoves) {
                const selector = moveTargetSelector(G, m);
                const el = selector ? document.querySelector(selector) : null;
                if (!el) continue;
                const rect = el.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) continue;
                if (rect.left < leftmostX) {
                    leftmostX = rect.left;
                    leftmostEl = el;
                }
            }
            if (leftmostEl) return leftmostEl;
        }
    }
    const selector = moveTargetSelector(G, move);
    return selector ? document.querySelector(selector) : null;
}

export function MecenatAssistHud({
    assist,
    G,
    containerRef,
}: {
    assist: MecenatAssistState;
    G: GameState;
    currentPlayer?: string;
    containerRef?: RefObject<HTMLElement | null>;
}) {
    const [badge, setBadge] = useState<Badge | null>(null);
    const highlightedElRef = useRef<Element | null>(null);
    const rec = assist.enabled && assist.humanTurn ? assist.recommendation : null;

    useEffect(() => {
        const clearHighlight = () => {
            if (highlightedElRef.current) {
                highlightedElRef.current.removeAttribute('data-assist-recommended');
                highlightedElRef.current = null;
            }
        };

        if (!rec) {
            clearHighlight();
            setBadge(null);
            return clearHighlight;
        }

        let rafId = 0;

        const compute = () => {
            const dialogOpen = !!document.querySelector(
                '[role="dialog"][aria-modal="true"], dialog[open], .ph-sheet-backdrop, .ne-dialog-backdrop',
            );
            if (dialogOpen) {
                clearHighlight();
                setBadge((prev) => (prev ? null : prev));
                return;
            }

            const el = findRecommendedElement(G, rec.move, rec.moves);
            if (!el) {
                clearHighlight();
                setBadge((prev) => (prev ? null : prev));
                return;
            }

            const rect = el.getBoundingClientRect();
            const scroller = el.closest('.workplaces-area, .my-buildings-scroll, .hand-fan');
            const clip = scroller?.getBoundingClientRect();
            if (rect.width === 0 || (clip && (rect.bottom < clip.top + 8 || rect.top > clip.bottom - 8))) {
                clearHighlight();
                setBadge((prev) => (prev ? null : prev));
                return;
            }

            if (highlightedElRef.current !== el) {
                clearHighlight();
                el.setAttribute('data-assist-recommended', 'true');
                highlightedElRef.current = el;
            }

            const next: Badge = {
                key: rec.stateKey,
                left: Math.max(4, Math.round(rect.left - 3)),
                top: Math.max(4, Math.round(Math.max(rect.top - 5, (clip?.top ?? rect.top) - 2))),
                label: `${rec.label}（おすすめ）`,
            };

            setBadge((prev) =>
                prev &&
                prev.key === next.key &&
                prev.left === next.left &&
                prev.top === next.top &&
                prev.label === next.label
                    ? prev
                    : next,
            );
        };

        const scheduleUpdate = () => {
            if (rafId) return;
            rafId = requestAnimationFrame(() => {
                rafId = 0;
                compute();
            });
        };

        compute();
        scheduleUpdate();

        window.addEventListener('resize', scheduleUpdate, { passive: true });
        window.addEventListener('scroll', scheduleUpdate, { passive: true, capture: true });

        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(scheduleUpdate);
            const observed = new Set<Element>();
            const observeIfPresent = (target: Element | null | undefined) => {
                if (target && !observed.has(target)) {
                    observed.add(target);
                    ro!.observe(target);
                }
            };
            observeIfPresent(containerRef?.current);
            observeIfPresent(document.body);
            for (const sel of ['.workplaces-area', '.my-buildings-scroll', '.hand-fan']) {
                observeIfPresent(document.querySelector(sel));
            }
        }

        let mo: MutationObserver | null = null;
        if (typeof MutationObserver !== 'undefined' && document.body) {
            mo = new MutationObserver(scheduleUpdate);
            const observeRoot = containerRef?.current ?? document.getElementById('root') ?? document.body;
            mo.observe(observeRoot, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['open', 'aria-modal'],
            });
            if (observeRoot !== document.body) {
                mo.observe(document.body, {
                    childList: true,
                    attributes: true,
                    attributeFilter: ['open', 'aria-modal'],
                });
            }
        }

        return () => {
            if (rafId) cancelAnimationFrame(rafId);
            window.removeEventListener('resize', scheduleUpdate);
            window.removeEventListener('scroll', scheduleUpdate, { capture: true });
            ro?.disconnect();
            mo?.disconnect();
            clearHighlight();
        };
    }, [rec, G, containerRef]);

    if (!assist.enabled || !badge) return null;

    const portalTarget = containerRef?.current ?? document.body;
    return createPortal(
        <div className="assist-root">
            <span
                key={badge.key}
                className="assist-badge"
                data-place={0}
                aria-label={badge.label}
                style={{ left: badge.left, top: badge.top }}
            >
                <i>★</i>
            </span>
        </div>,
        portalTarget,
    );
}

// ------------------------------------------------------------------
// 対局後の振り返り（先読み探索廃止に伴い無効化・エクスポート互換維持）
// ------------------------------------------------------------------

export function MecenatReviewButton(_props: { assist: MecenatAssistState; onOpen: () => void }) {
    return null;
}

export function MecenatReview(_props: { assist: MecenatAssistState; onClose: () => void }) {
    return null;
}
