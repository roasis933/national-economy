import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameState } from '../types';
import {
    buildPlayerScoreExhibition,
    buildScoreTimeline,
    rankScores,
    type ExhibitionCardItem,
    type ScorePoint,
    type ScoreTimelineData,
} from '../board/scoreTimeline';
import { triggerHaptic } from '../board/haptics';
import { soundManager } from '../SoundManager';
import { Coin, DebtCard, Meeple, VpCard } from '../phone/PhoneIcons';
import './resultScreen.css';

export interface ResultScreenProps {
    G: GameState;
    timelinePoints: ScorePoint[];
    ownSeat?: number | null;
    playerNames?: Record<string, string>;
    onRematch?: () => void;
    onExit?: () => void;
    exitLabel?: string;
    onOpenLog?: () => void;
    reviewAction?: React.ReactNode;
}

/** Colorblind-friendly distinct player line palette */
const PLAYER_LINE_COLORS = ['#4ea1f3', '#4ec97b', '#f0c44d', '#b482f0'] as const;

/** Fixed dramatic reveal duration (~7.6s), independent of CPU speed setting */
const REVEAL_DURATION_MS = 7600;
const BROWSE_TRANSITION_DELAY_MS = 4000;

const OUTCOME_LABELS: Record<ScoreTimelineData['outcomeType'], string> = {
    close: '接戦の制覇',
    comeback: '見事な逆転',
    dominant: '堂々の圧勝',
    tie: '同点決着',
    standard: '最終決算',
};

function getPlayerLineColor(seat: number): string {
    return PLAYER_LINE_COLORS[((seat % PLAYER_LINE_COLORS.length) + PLAYER_LINE_COLORS.length) % PLAYER_LINE_COLORS.length];
}

function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function easeInOutQuad(u: number): number {
    return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

/**
 * Variable-pacing reveal curve:
 * - 0.00 -> 0.72: brisk smooth drawing through R0..penultimate round
 * - 0.72 -> 0.90: deliberate deceleration into final segment (tension)
 * - 0.90 -> 0.96: brief dramatic pause (~456ms) right before final reveal
 * - 0.96 -> 1.00: crisp snap into final locked scores
 */
function mapNormalizedTimeToChartPos(tNorm: number, nSeg: number): { chartPos: number; inSuspensePause: boolean } {
    if (nSeg <= 0) return { chartPos: 0, inSuspensePause: false };
    const t = Math.max(0, Math.min(1, tNorm));

    if (nSeg === 1) {
        if (t <= 0.72) {
            const u = t / 0.72;
            return { chartPos: 0.76 * u, inSuspensePause: false };
        }
        if (t <= 0.90) {
            const u = (t - 0.72) / 0.18;
            const eased = 1 - Math.pow(1 - u, 3);
            return { chartPos: 0.76 + 0.16 * eased, inSuspensePause: false };
        }
        if (t <= 0.96) {
            return { chartPos: 0.92, inSuspensePause: true };
        }
        const u = (t - 0.96) / 0.04;
        return { chartPos: 0.92 + 0.08 * u, inSuspensePause: false };
    }

    const preFinal = nSeg - 1;
    const suspensePos = nSeg - 0.08;

    if (t <= 0.72) {
        const u = t / 0.72;
        const blended = 0.85 * u + 0.15 * easeInOutQuad(u);
        return { chartPos: preFinal * blended, inSuspensePause: false };
    }
    if (t <= 0.90) {
        const u = (t - 0.72) / 0.18;
        const eased = 1 - Math.pow(1 - u, 3);
        return { chartPos: preFinal + (suspensePos - preFinal) * eased, inSuspensePause: false };
    }
    if (t <= 0.96) {
        return { chartPos: suspensePos, inSuspensePause: true };
    }
    const u = (t - 0.96) / 0.04;
    const snap = 1 - Math.pow(1 - u, 2);
    return { chartPos: suspensePos + (nSeg - suspensePos) * snap, inSuspensePause: false };
}

/** Compute clean auto-scaled Y-axis ticks, cleanly supporting negative scores. */
function computeYAxisScale(points: ScorePoint[]): { minY: number; maxY: number; ticks: number[] } {
    let rawMin = Infinity;
    let rawMax = -Infinity;
    for (const pt of points) {
        for (const s of pt.scores) {
            if (s < rawMin) rawMin = s;
            if (s > rawMax) rawMax = s;
        }
    }
    if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
        return { minY: 0, maxY: 40, ticks: [0, 10, 20, 30, 40] };
    }

    const span = Math.max(10, rawMax - rawMin);
    const candidates = [5, 10, 15, 20, 25, 40, 50, 100];
    let step = candidates[candidates.length - 1];
    for (const c of candidates) {
        if (span / c <= 5.5) {
            step = c;
            break;
        }
    }

    let minY = Math.floor((rawMin - step * 0.2) / step) * step;
    if (rawMin >= 0 && minY > 0 && rawMin <= step) {
        minY = 0;
    }
    let maxY = Math.ceil((rawMax + step * 0.3) / step) * step;
    if (maxY <= minY) {
        maxY = minY + step * 2;
    }

    const ticks: number[] = [];
    for (let v = minY; v <= maxY + 1e-6; v += step) {
        ticks.push(Math.round(v));
    }
    return { minY, maxY, ticks };
}

/** Distinct colorblind-friendly SVG marker per seat (0: circle, 1: rounded square, 2: diamond, 3: triangle). */
function PlayerMarkerSvg({
    seat,
    cx,
    cy,
    r,
    color,
    stroke = '#0d1e23',
}: {
    seat: number;
    cx: number;
    cy: number;
    r: number;
    color: string;
    stroke?: string;
}) {
    const kind = ((seat % 4) + 4) % 4;
    if (kind === 0) {
        return <circle cx={cx} cy={cy} r={r} fill={color} stroke={stroke} strokeWidth={1.6} />;
    }
    if (kind === 1) {
        const size = r * 1.85;
        return (
            <rect
                x={cx - size / 2}
                y={cy - size / 2}
                width={size}
                height={size}
                rx={2.2}
                fill={color}
                stroke={stroke}
                strokeWidth={1.6}
            />
        );
    }
    if (kind === 2) {
        const d = r * 1.32;
        const pts = `${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`;
        return <polygon points={pts} fill={color} stroke={stroke} strokeWidth={1.6} strokeLinejoin="round" />;
    }
    const h = r * 1.35;
    const w = r * 1.3;
    const pts = `${cx},${cy - h} ${cx + w},${cy + h * 0.85} ${cx - w},${cy + h * 0.85}`;
    return <polygon points={pts} fill={color} stroke={stroke} strokeWidth={1.6} strokeLinejoin="round" />;
}

/** Inline marker badge for legends and standing rows */
function InlineSeatMarker({ seat, color }: { seat: number; color: string }) {
    return (
        <svg width={13} height={13} viewBox="0 0 14 14" aria-hidden="true">
            <PlayerMarkerSvg seat={seat} cx={7} cy={7} r={4.4} color={color} stroke="#0f2227" />
        </svg>
    );
}

/** Prevent right-edge SVG tip labels from overlapping when final scores are close or tied. */
function resolveLabelYPositions(
    entries: { seat: number; rawY: number }[],
    minY: number,
    maxY: number,
    minGap = 14,
): Map<number, number> {
    const sorted = entries.map(e => ({ ...e, y: Math.max(minY, Math.min(maxY, e.rawY)) })).sort((a, b) => a.y - b.y);
    for (let pass = 0; pass < 4; pass++) {
        for (let i = 1; i < sorted.length; i++) {
            const diff = sorted[i].y - sorted[i - 1].y;
            if (diff < minGap) {
                const shift = (minGap - diff) / 2;
                sorted[i - 1].y -= shift;
                sorted[i].y += shift;
            }
        }
        for (const item of sorted) {
            item.y = Math.max(minY, Math.min(maxY, item.y));
        }
    }
    const result = new Map<number, number>();
    for (const item of sorted) {
        result.set(item.seat, item.y);
    }
    return result;
}

function formatSignedVP(v: number): string {
    return `${v > 0 ? '+' : ''}${v} VP`;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({
    G,
    timelinePoints,
    ownSeat = null,
    playerNames,
    onRematch,
    onExit,
    exitLabel = 'ホームへ',
    onOpenLog,
    reviewAction,
}) => {
    const timeline = useMemo(
        () => buildScoreTimeline(G, timelinePoints),
        [G, timelinePoints],
    );

    const getPlayerName = useCallback(
        (seat: number): string => {
            const custom = playerNames?.[String(seat)]?.trim();
            if (custom) return custom;
            const stateName = G.playerNames?.[String(seat)]?.trim();
            if (stateName) return stateName;
            return `P${seat + 1}`;
        },
        [playerNames, G.playerNames],
    );

    const defaultSelectedSeat = useMemo(() => {
        if (ownSeat != null && ownSeat >= 0 && ownSeat < G.numPlayers) return ownSeat;
        return timeline.finalScores[0]?.playerIndex ?? 0;
    }, [ownSeat, G.numPlayers, timeline.finalScores]);

    const [selectedSeat, setSelectedSeat] = useState<number>(defaultSelectedSeat);
    const [inspectedCard, setInspectedCard] = useState<ExhibitionCardItem | null>(null);
    const [failedImagePaths, setFailedImagePaths] = useState<ReadonlySet<string>>(() => new Set());

    const markImageFailed = useCallback((path: string) => {
        if (!path) return;
        setFailedImagePaths(prev => {
            if (prev.has(path)) return prev;
            const next = new Set(prev);
            next.add(path);
            return next;
        });
    }, []);

    // Reveal animation state
    const initialInstant = !timeline.hasTimeline || prefersReducedMotion();
    const [replayNonce, setReplayNonce] = useState(0);
    const [tNorm, setTNorm] = useState<number>(initialInstant ? 1 : 0);
    const [isRevealed, setIsRevealed] = useState<boolean>(initialInstant);

    const rafIdRef = useRef<number | null>(null);
    const browseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const firedRevealNonceRef = useRef<number>(-1);

    // Keep default selectedSeat synced if match changes
    useEffect(() => {
        setSelectedSeat(defaultSelectedSeat);
    }, [defaultSelectedSeat]);

    const clearBrowseTimer = useCallback(() => {
        if (browseTimerRef.current !== null) {
            clearTimeout(browseTimerRef.current);
            browseTimerRef.current = null;
        }
    }, []);

    const fireRevealLockEffects = useCallback(
        (nonce: number, instantFallback: boolean) => {
            if (firedRevealNonceRef.current === nonce) return;
            firedRevealNonceRef.current = nonce;
            clearBrowseTimer();

            if (instantFallback) {
                soundManager.playSFX('win', { volume: 0.7 });
                triggerHaptic('win');
                soundManager.setScene('result_browse');
                return;
            }

            soundManager.playSFX('result_fanfare');
            soundManager.playSFX('win', { delay: 0.08, volume: 0.7 });
            triggerHaptic('win');
            browseTimerRef.current = setTimeout(() => {
                soundManager.setScene('result_browse');
                browseTimerRef.current = null;
            }, BROWSE_TRANSITION_DELAY_MS);
        },
        [clearBrowseTimer],
    );

    // Drive the variable-pacing 7.6s reveal animation
    useEffect(() => {
        const reduced = prefersReducedMotion();
        if (!timeline.hasTimeline || reduced) {
            setTNorm(1);
            setIsRevealed(true);
            fireRevealLockEffects(replayNonce, true);
            return () => {
                clearBrowseTimer();
            };
        }

        const nSeg = Math.max(1, timeline.points.length - 1);
        let lastMilestone = 0;
        let cancelled = false;

        setTNorm(0);
        setIsRevealed(false);
        soundManager.setScene('result_reveal', { restart: true });

        const startTime = performance.now();

        const tick = (now: number) => {
            if (cancelled) return;
            const elapsed = now - startTime;
            const norm = Math.min(1, elapsed / REVEAL_DURATION_MS);
            const { chartPos } = mapNormalizedTimeToChartPos(norm, nSeg);

            const currentMilestone = Math.min(nSeg - 1, Math.floor(chartPos));
            if (currentMilestone > lastMilestone && norm < 0.90) {
                lastMilestone = currentMilestone;
                const pitchRatio = 0.92 + (currentMilestone / Math.max(1, nSeg)) * 0.28;
                soundManager.playSFX('result_tick', { volume: 0.45, playbackRate: pitchRatio });
            }

            setTNorm(norm);

            if (norm < 1) {
                rafIdRef.current = requestAnimationFrame(tick);
            } else {
                rafIdRef.current = null;
                setIsRevealed(true);
                fireRevealLockEffects(replayNonce, false);
            }
        };

        rafIdRef.current = requestAnimationFrame(tick);

        return () => {
            cancelled = true;
            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
            clearBrowseTimer();
        };
    }, [timeline.hasTimeline, timeline.points.length, replayNonce, fireRevealLockEffects, clearBrowseTimer]);

    // Escape key closes enlarged card inspection dialog
    useEffect(() => {
        if (!inspectedCard) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setInspectedCard(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [inspectedCard]);

    const handleSkip = useCallback(() => {
        if (rafIdRef.current !== null) {
            cancelAnimationFrame(rafIdRef.current);
            rafIdRef.current = null;
        }
        setTNorm(1);
        setIsRevealed(true);
        fireRevealLockEffects(replayNonce, false);
    }, [fireRevealLockEffects, replayNonce]);

    const handleReplay = useCallback(() => {
        if (rafIdRef.current !== null) {
            cancelAnimationFrame(rafIdRef.current);
            rafIdRef.current = null;
        }
        clearBrowseTimer();
        setInspectedCard(null);
        setReplayNonce(n => n + 1);
    }, [clearBrowseTimer]);

    const handleSelectSeat = useCallback((seat: number) => {
        setSelectedSeat(seat);
        triggerHaptic('select');
        soundManager.playSFX('click', { volume: 0.5 });
    }, []);

    // Chart progress & live interpolated scores
    const nSeg = Math.max(1, timeline.points.length - 1);
    const { chartPos, inSuspensePause } = useMemo(() => {
        if (!timeline.hasTimeline || isRevealed) {
            return { chartPos: nSeg, inSuspensePause: false };
        }
        return mapNormalizedTimeToChartPos(tNorm, nSeg);
    }, [timeline.hasTimeline, isRevealed, tNorm, nSeg]);

    const liveInterpScores = useMemo(() => {
        if (!timeline.hasTimeline || isRevealed) {
            const arr = new Array<number>(G.numPlayers).fill(0);
            for (const fs of timeline.finalScores) {
                arr[fs.playerIndex] = fs.score;
            }
            return arr;
        }
        const idx = Math.min(nSeg - 1, Math.floor(chartPos));
        const frac = Math.max(0, Math.min(1, chartPos - idx));
        const p0 = timeline.points[idx];
        const p1 = timeline.points[Math.min(nSeg, idx + 1)];
        return Array.from({ length: G.numPlayers }, (_, seat) => {
            const s0 = p0.scores[seat] ?? 0;
            const s1 = p1.scores[seat] ?? s0;
            return s0 + (s1 - s0) * frac;
        });
    }, [timeline, isRevealed, chartPos, nSeg, G.numPlayers]);

    // Displayed standings order (live reordering during animation, locked official finalScores after reveal)
    const displayedStandings = useMemo(() => {
        if (isRevealed || !timeline.hasTimeline) {
            return timeline.finalScores.map((fs, idx) => ({
                seat: fs.playerIndex,
                rank: idx + 1,
                score: fs.score,
            }));
        }
        const rounded = liveInterpScores.map(v => Math.round(v));
        const ranks = rankScores(liveInterpScores, G.startPlayer);
        const rows = Array.from({ length: G.numPlayers }, (_, seat) => ({
            seat,
            rank: ranks[seat],
            score: rounded[seat],
        }));
        rows.sort((a, b) => a.rank - b.rank);
        return rows;
    }, [isRevealed, timeline, liveInterpScores, G.startPlayer, G.numPlayers]);

    const hasAdjacentTie = useMemo(
        () => timeline.finalScores.some((fs, idx, arr) => idx > 0 && fs.score === arr[idx - 1].score),
        [timeline.finalScores],
    );

    const exhibition = useMemo(
        () => buildPlayerScoreExhibition(G, selectedSeat, getPlayerName(selectedSeat)),
        [G, selectedSeat, getPlayerName],
    );

    // SVG Chart geometry
    const yAxis = useMemo(
        () => (timeline.hasTimeline ? computeYAxisScale(timeline.points) : { minY: 0, maxY: 40, ticks: [0, 20, 40] }),
        [timeline.hasTimeline, timeline.points],
    );

    const SVG_W = 640;
    const SVG_H = 264;
    const PAD_L = 44;
    const PAD_R = 88;
    const PAD_T = 18;
    const PAD_B = 30;
    const PLOT_W = SVG_W - PAD_L - PAD_R;
    const PLOT_H = SVG_H - PAD_T - PAD_B;

    const xAt = useCallback(
        (pos: number) => PAD_L + (pos / Math.max(1, nSeg)) * PLOT_W,
        [nSeg, PLOT_W],
    );

    const yAt = useCallback(
        (val: number) => {
            const ratio = (val - yAxis.minY) / Math.max(1, yAxis.maxY - yAxis.minY);
            return PAD_T + PLOT_H * (1 - ratio);
        },
        [yAxis.minY, yAxis.maxY, PLOT_H],
    );

    // X-axis label stride if many intermediate points exist
    const xLabelStride = timeline.points.length > 13 ? Math.ceil(timeline.points.length / 10) : 1;

    // Resolve non-overlapping tip labels
    const tipLabelYMap = useMemo(() => {
        if (!timeline.hasTimeline) return new Map<number, number>();
        const entries = Array.from({ length: G.numPlayers }, (_, seat) => ({
            seat,
            rawY: yAt(liveInterpScores[seat] ?? 0),
        }));
        return resolveLabelYPositions(entries, PAD_T + 8, PAD_T + PLOT_H - 6, 15);
    }, [timeline.hasTimeline, G.numPlayers, liveInterpScores, yAt, PLOT_H]);

    const currentRoundLabel = useMemo(() => {
        if (!timeline.hasTimeline) return '';
        if (isRevealed) return '最終結果確定';
        if (inSuspensePause) return '最終集計中…';
        const idx = Math.min(timeline.points.length - 1, Math.floor(chartPos));
        return `${timeline.points[idx]?.label ?? ''} 推移中`;
    }, [timeline.hasTimeline, timeline.points, isRevealed, inSuspensePause, chartPos]);

    const winnerSeat = timeline.finalScores[0]?.playerIndex ?? 0;

    return (
        <div className="rs-overlay" role="region" aria-label="対局結果画面">
            <div className="rs-scroll">
                <main className="rs-container">
                {/* Header */}
                <header className="rs-header">
                    <div className="rs-title-group">
                        <h2 className="rs-heading">対局結果</h2>
                        {isRevealed && (
                            <span
                                className="rs-outcome-badge"
                                data-outcome={timeline.outcomeType}
                            >
                                {OUTCOME_LABELS[timeline.outcomeType]}
                            </span>
                        )}
                    </div>

                    {timeline.hasTimeline && (
                        <div className="rs-header-controls">
                            {!isRevealed ? (
                                <>
                                    <span className="rs-reveal-status" aria-live="polite">
                                        {currentRoundLabel}
                                    </span>
                                    <button
                                        type="button"
                                        className="rs-ctrl-btn"
                                        onClick={handleSkip}
                                    >
                                        スキップ
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    className="rs-ctrl-btn"
                                    onClick={handleReplay}
                                >
                                    発表をもう一度
                                </button>
                            )}
                        </div>
                    )}
                </header>

                {/* Main showcase: Dynamic Line Chart + Live/Final Standings */}
                <div className={`rs-main-grid${timeline.hasTimeline ? '' : ' rs-main-grid--no-chart'}`}>
                    {timeline.hasTimeline && (
                        <section className="rs-panel rs-chart-panel" aria-label="得点推移グラフ">
                            <div className="rs-panel-header">
                                <h3 className="rs-panel-title">得点推移</h3>
                                <span className="rs-panel-sub">
                                    全{G.round}ラウンド
                                </span>
                            </div>

                            <div className="rs-chart-legend" role="group" aria-label="プレイヤー凡例">
                                {Array.from({ length: G.numPlayers }, (_, seat) => {
                                    const color = getPlayerLineColor(seat);
                                    const isSel = isRevealed && selectedSeat === seat;
                                    return (
                                        <button
                                            key={seat}
                                            type="button"
                                            className="rs-legend-item"
                                            data-selected={isSel || undefined}
                                            onClick={() => handleSelectSeat(seat)}
                                        >
                                            <InlineSeatMarker seat={seat} color={color} />
                                            <Meeple color={color} size={12} />
                                            <span>{getPlayerName(seat)}</span>
                                            {ownSeat === seat && getPlayerName(seat) !== 'あなた' && <span className="rs-you-tag">あなた</span>}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="rs-chart-wrap">
                                <svg
                                    className="rs-chart-svg"
                                    viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                                    role="img"
                                    aria-label="各プレイヤーのラウンド別得点推移チャート"
                                >
                                    {/* Horizontal Y-axis grid lines & labels */}
                                    {yAxis.ticks.map(tick => {
                                        const y = yAt(tick);
                                        const isZero = tick === 0 && yAxis.minY < 0 && yAxis.maxY > 0;
                                        return (
                                            <g key={tick}>
                                                <line
                                                    x1={PAD_L}
                                                    y1={y}
                                                    x2={PAD_L + PLOT_W}
                                                    y2={y}
                                                    className={isZero ? 'rs-zero-line' : 'rs-grid-line'}
                                                />
                                                <text
                                                    x={PAD_L - 8}
                                                    y={y + 4}
                                                    textAnchor="end"
                                                    className="rs-axis-label"
                                                >
                                                    {tick}
                                                </text>
                                            </g>
                                        );
                                    })}

                                    {/* Explicit zero baseline if 0 wasn't in ticks while spanning negative to positive */}
                                    {yAxis.minY < 0 && yAxis.maxY > 0 && !yAxis.ticks.includes(0) && (
                                        <line
                                            x1={PAD_L}
                                            y1={yAt(0)}
                                            x2={PAD_L + PLOT_W}
                                            y2={yAt(0)}
                                            className="rs-zero-line"
                                        />
                                    )}

                                    {/* X-axis labels */}
                                    {timeline.points.map((pt, idx) => {
                                        const isLast = idx === timeline.points.length - 1;
                                        if (!isLast && idx !== 0 && idx % xLabelStride !== 0) return null;
                                        const x = xAt(idx);
                                        return (
                                            <g key={`${pt.step}-${idx}`}>
                                                <line
                                                    x1={x}
                                                    y1={PAD_T + PLOT_H}
                                                    x2={x}
                                                    y2={PAD_T + PLOT_H + 4}
                                                    className="rs-grid-line"
                                                />
                                                <text
                                                    x={x}
                                                    y={SVG_H - 8}
                                                    textAnchor="middle"
                                                    className={`rs-axis-label${isLast ? ' rs-axis-label--final' : ''}`}
                                                >
                                                    {pt.label}
                                                </text>
                                            </g>
                                        );
                                    })}

                                    {/* Vertical live progress guide line while animating */}
                                    {!isRevealed && (
                                        <line
                                            x1={xAt(chartPos)}
                                            y1={PAD_T}
                                            x2={xAt(chartPos)}
                                            y2={PAD_T + PLOT_H}
                                            className={`rs-progress-line${inSuspensePause ? ' rs-suspense-pulse' : ''}`}
                                        />
                                    )}

                                    {/* Player score lines (draw unselected first, selected/winner on top) */}
                                    {Array.from({ length: G.numPlayers }, (_, seat) => seat)
                                        .sort((a, b) => {
                                            const aPri = (isRevealed && a === selectedSeat ? 2 : 0) + (isRevealed && a === winnerSeat ? 1 : 0);
                                            const bPri = (isRevealed && b === selectedSeat ? 2 : 0) + (isRevealed && b === winnerSeat ? 1 : 0);
                                            return aPri - bPri;
                                        })
                                        .map(seat => {
                                            const color = getPlayerLineColor(seat);
                                            const fullIdx = Math.min(nSeg, Math.floor(chartPos));
                                            const coords: string[] = [];
                                            for (let i = 0; i <= fullIdx; i++) {
                                                coords.push(`${xAt(i).toFixed(1)},${yAt(timeline.points[i].scores[seat] ?? 0).toFixed(1)}`);
                                            }
                                            const tipX = xAt(chartPos);
                                            const tipScore = liveInterpScores[seat] ?? 0;
                                            const tipY = yAt(tipScore);
                                            if (chartPos > fullIdx) {
                                                coords.push(`${tipX.toFixed(1)},${tipY.toFixed(1)}`);
                                            }

                                            const isEmphasized = !isRevealed || seat === selectedSeat || seat === winnerSeat;
                                            const strokeW = isRevealed && seat === selectedSeat ? 3.2 : seat === winnerSeat && isRevealed ? 2.8 : 2.3;
                                            const opacity = isEmphasized ? 1 : 0.52;
                                            const labelY = tipLabelYMap.get(seat) ?? tipY;

                                            return (
                                                <g key={seat} style={{ opacity }}>
                                                    <polyline
                                                        points={coords.join(' ')}
                                                        fill="none"
                                                        stroke={color}
                                                        strokeWidth={strokeW}
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                    />
                                                    {/* Subtle milestone dots */}
                                                    {timeline.points.slice(0, fullIdx + 1).map((pt, i) => (
                                                        <circle
                                                            key={i}
                                                            cx={xAt(i)}
                                                            cy={yAt(pt.scores[seat] ?? 0)}
                                                            r={2.1}
                                                            fill={color}
                                                        />
                                                    ))}
                                                    {/* Distinct tip marker shape */}
                                                    <g className={inSuspensePause ? 'rs-suspense-pulse' : undefined}>
                                                        <PlayerMarkerSvg
                                                            seat={seat}
                                                            cx={tipX}
                                                            cy={tipY}
                                                            r={5.2}
                                                            color={color}
                                                        />
                                                    </g>
                                                    {/* Live / final tip label */}
                                                    <text
                                                        x={Math.min(SVG_W - 6, tipX + 10)}
                                                        y={labelY + 4}
                                                        textAnchor="start"
                                                        fill={color}
                                                        className="rs-tip-label"
                                                    >
                                                        {getPlayerName(seat)} {Math.round(tipScore)}
                                                    </text>
                                                </g>
                                            );
                                        })}
                                </svg>
                            </div>
                        </section>
                    )}

                    {/* Standings Panel */}
                    <section className="rs-panel" aria-label="最終順位パネル">
                        <div className="rs-panel-header">
                            <h3 className="rs-panel-title">順位表</h3>
                            <span className="rs-panel-sub">
                                {isRevealed ? '行をタップして内訳を表示' : '集計中…'}
                            </span>
                        </div>

                        <ol className="rs-standings-list" aria-label="最終順位">
                            {displayedStandings.map(({ seat, rank, score }) => {
                                const color = getPlayerLineColor(seat);
                                const isOwn = ownSeat === seat;
                                const isSel = selectedSeat === seat;
                                const isWinner = isRevealed && rank === 1;
                                return (
                                    <li key={seat} className="rs-standings-item">
                                        <button
                                            type="button"
                                            className="rs-standing-row"
                                            data-rank={rank}
                                            data-own-seat={isOwn || undefined}
                                            data-selected={isSel || undefined}
                                            data-winner={isWinner || undefined}
                                            aria-pressed={isSel}
                                            onClick={() => handleSelectSeat(seat)}
                                        >
                                            <span className="rs-rank-cell">
                                                <span className="rs-rank-text">{rank}位</span>
                                                {isWinner && <span className="rs-winner-ribbon">優勝</span>}
                                            </span>

                                            <span className="rs-player-cell">
                                                <span className="rs-player-marker">
                                                    <InlineSeatMarker seat={seat} color={color} />
                                                    <Meeple color={color} size={15} />
                                                </span>
                                                <span className="rs-player-name-wrap">
                                                    <span className="rs-player-name">{getPlayerName(seat)}</span>
                                                    {isOwn && getPlayerName(seat) !== 'あなた' && <span className="rs-you-tag">あなた</span>}
                                                </span>
                                            </span>

                                            <span className="rs-score-cell">
                                                <strong
                                                    className="rs-score-value"
                                                    data-negative={score < 0 || undefined}
                                                >
                                                    {score} VP
                                                </strong>
                                                {isRevealed && (
                                                    <span className="rs-inspect-hint">
                                                        {isSel ? '展示中' : '内訳 ›'}
                                                    </span>
                                                )}
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>

                        {hasAdjacentTie && (
                            <p className="rs-tie-note">
                                同点は終局時の開始プレイヤーに近い順です。
                            </p>
                        )}
                    </section>
                </div>

                {/* Card Exhibition & Score Breakdown (§18.3) */}
                {isRevealed && (
                    <section
                        className="rs-panel rs-exhibition-panel"
                        aria-label={`${exhibition.name}のカード展示と得点内訳`}
                    >
                        <div className="rs-exhibition-head">
                            <div className="rs-exhibition-who">
                                <InlineSeatMarker seat={exhibition.playerIndex} color={getPlayerLineColor(exhibition.playerIndex)} />
                                <Meeple color={getPlayerLineColor(exhibition.playerIndex)} size={16} />
                                <span className="rs-exhibition-rank">{exhibition.rank}位</span>
                                <h3 className="rs-exhibition-name">{exhibition.name} の得点内訳・建物展示</h3>
                                {ownSeat === exhibition.playerIndex && exhibition.name !== 'あなた' && <span className="rs-you-tag">あなた</span>}
                            </div>
                            <span
                                className="rs-exhibition-total"
                                data-negative={exhibition.totalScore < 0 || undefined}
                            >
                                {exhibition.totalScore} VP
                            </span>
                        </div>

                        {/* Breakdown Summary */}
                        <dl className="rs-breakdown-grid">
                            <div className="rs-breakdown-item">
                                <dt className="rs-breakdown-dt">建物基本点</dt>
                                <dd
                                    className="rs-breakdown-dd"
                                    data-zero={exhibition.buildingBaseTotal === 0 || undefined}
                                >
                                    {formatSignedVP(exhibition.buildingBaseTotal)}
                                </dd>
                            </div>

                            <div className="rs-breakdown-item">
                                <dt className="rs-breakdown-dt">建物ボーナス</dt>
                                <dd
                                    className="rs-breakdown-dd"
                                    data-zero={exhibition.buildingBonusTotal === 0 || undefined}
                                >
                                    {formatSignedVP(exhibition.buildingBonusTotal)}
                                </dd>
                            </div>

                            <div className="rs-breakdown-item">
                                <dt className="rs-breakdown-dt">
                                    <Coin size={14} />
                                    所持金
                                </dt>
                                <dd
                                    className="rs-breakdown-dd"
                                    data-zero={exhibition.moneyVP === 0 || undefined}
                                >
                                    {formatSignedVP(exhibition.moneyVP)}
                                </dd>
                            </div>

                            {(G.version === 'glory' || G.version === 'mecenat') && (
                                <div className="rs-breakdown-item">
                                    <dt className="rs-breakdown-dt">
                                        <VpCard size={14} />
                                        勝利点カード ({exhibition.vpTokens}枚)
                                    </dt>
                                    <dd
                                        className="rs-breakdown-dd"
                                        data-zero={exhibition.vpTokenBasePoints === 0 || undefined}
                                    >
                                        {formatSignedVP(exhibition.vpTokenBasePoints)}
                                    </dd>
                                    {exhibition.vpTokenExtraNote && (
                                        <span className="rs-breakdown-note">{exhibition.vpTokenExtraNote}</span>
                                    )}
                                </div>
                            )}

                            {(exhibition.rawDebts > 0 || exhibition.debtVP !== 0) && (
                                <div className="rs-breakdown-item rs-breakdown-item--debt">
                                    <dt className="rs-breakdown-dt">
                                        <DebtCard size={14} />
                                        未払い賃金 ({exhibition.rawDebts}枚)
                                    </dt>
                                    <dd
                                        className="rs-breakdown-dd"
                                        data-negative={exhibition.debtVP < 0 || undefined}
                                        data-zero={exhibition.debtVP === 0 || undefined}
                                    >
                                        {formatSignedVP(exhibition.debtVP)}
                                    </dd>
                                    {exhibition.exemptedDebts > 0 && (
                                        <span className="rs-breakdown-note">
                                            {(G.version as string) === 'tokyo'
                                                ? `永田町で${exhibition.exemptedDebts}枚免除`
                                                : `法律事務所で${exhibition.exemptedDebts}枚免除`}
                                        </span>
                                    )}
                                </div>
                            )}

                            <div className="rs-breakdown-item rs-breakdown-item--total">
                                <dt className="rs-breakdown-dt">最終得点</dt>
                                <dd
                                    className="rs-breakdown-dd"
                                    data-negative={exhibition.totalScore < 0 || undefined}
                                >
                                    {exhibition.totalScore} VP
                                </dd>
                            </div>
                        </dl>

                        {/* Building Cards Gallery */}
                        <div>
                            <p className="rs-gallery-label">
                                建設した建物 ({exhibition.cards.length}軒) — タップで拡大
                            </p>
                            {exhibition.cards.length > 0 ? (
                                <div className="rs-card-gallery">
                                    {exhibition.cards.map(item => (
                                        <button
                                            key={item.uid}
                                            type="button"
                                            className="rs-card-tile"
                                            data-has-bonus={item.bonusVP > 0 || undefined}
                                            onClick={() => {
                                                triggerHaptic('select');
                                                setInspectedCard(item);
                                            }}
                                        >
                                            <div className="rs-card-img-wrap">
                                                {item.imagePath && !failedImagePaths.has(item.imagePath) ? (
                                                    <img
                                                        className="rs-card-img"
                                                        src={item.imagePath}
                                                        alt={item.name}
                                                        loading="lazy"
                                                        decoding="async"
                                                        onError={() => markImageFailed(item.imagePath)}
                                                    />
                                                ) : (
                                                    <div className="rs-card-img-fallback">{item.name}</div>
                                                )}
                                                {item.unsellable && (
                                                    <span className="rs-unsellable-tag">売却不可</span>
                                                )}
                                            </div>
                                            <div className="rs-card-meta">
                                                <span className="rs-card-name" title={item.name}>
                                                    {item.name}
                                                </span>
                                                <span className="rs-card-vp-row">
                                                    <span className="rs-vp-base">+{item.baseVP}</span>
                                                    {item.bonusVP > 0 && (
                                                        <span className="rs-vp-bonus">+{item.bonusVP}</span>
                                                    )}
                                                </span>
                                                {item.bonusNote && (
                                                    <span className="rs-card-bonus-note">{item.bonusNote}</span>
                                                )}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <p className="rs-empty-buildings">建設された建物はありません。</p>
                            )}
                        </div>
                    </section>
                )}

                {/* Action Bar */}
                <footer className="rs-actions">
                    {reviewAction && <div className="rs-review-slot">{reviewAction}</div>}
                    {onOpenLog && (
                        <button
                            type="button"
                            className="rs-btn rs-btn--secondary"
                            onClick={onOpenLog}
                        >
                            ゲームログ
                        </button>
                    )}
                    {onExit && (
                        <button
                            type="button"
                            className="rs-btn rs-btn--secondary"
                            onClick={onExit}
                        >
                            {exitLabel}
                        </button>
                    )}
                    {onRematch && (
                        <button
                            type="button"
                            className="rs-btn rs-btn--primary"
                            onClick={onRematch}
                        >
                            同じ設定で再戦
                        </button>
                    )}
                </footer>
                </main>
            </div>

            {/* Enlarged Card Inspection Modal */}
            {inspectedCard && (
                <div
                    className="rs-inspect-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${inspectedCard.name}のカード詳細`}
                    onClick={() => setInspectedCard(null)}
                >
                    <div
                        className="rs-inspect-dialog"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="rs-inspect-head">
                            <h3 className="rs-inspect-title">{inspectedCard.name}</h3>
                            <button
                                type="button"
                                className="rs-inspect-close"
                                onClick={() => setInspectedCard(null)}
                            >
                                閉じる
                            </button>
                        </div>
                        {inspectedCard.imagePath && !failedImagePaths.has(inspectedCard.imagePath) ? (
                            <img
                                className="rs-inspect-img"
                                src={inspectedCard.imagePath}
                                alt={inspectedCard.name}
                                decoding="async"
                                onError={() => markImageFailed(inspectedCard.imagePath)}
                            />
                        ) : (
                            <div className="rs-inspect-img rs-card-img-fallback">{inspectedCard.name}</div>
                        )}
                        <dl className="rs-inspect-details">
                            <div className="rs-inspect-stat">
                                <dt>基本点</dt>
                                <dd>+{inspectedCard.baseVP} VP</dd>
                            </div>
                            <div className="rs-inspect-stat">
                                <dt>ボーナス</dt>
                                <dd>+{inspectedCard.bonusVP} VP</dd>
                            </div>
                            <div className="rs-inspect-stat">
                                <dt>合計</dt>
                                <dd>+{inspectedCard.totalVP} VP</dd>
                            </div>
                        </dl>
                        {inspectedCard.bonusNote && (
                            <p className="rs-inspect-note">{inspectedCard.bonusNote}</p>
                        )}
                        {inspectedCard.unsellable && (
                            <p className="rs-inspect-note">売却不可の建物</p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default ResultScreen;
