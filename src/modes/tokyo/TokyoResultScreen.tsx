// ============================================================
// TokyoResultScreen.tsx — TOKYO 対局結果画面（推移グラフ＋資産内訳）
// 既存の resultScreen.css のテーブルトップ美意識を踏襲
// ============================================================
import { useEffect, useState } from 'react';
import { soundManager } from '../../SoundManager';
import { seatColor } from '../../phone/PhoneIcons';
import { getTokyoCardDef } from './tokyoCards';
import type { TokyoGameState } from './tokyoTypes';

interface TokyoResultScreenProps {
    G: TokyoGameState;
    ownSeat?: number;
    onRematch: () => void;
    onExit: () => void;
}

const LINE_COLORS = ['#4ea1f3', '#4ec97b', '#f0c44d', '#b482f0'] as const;

export function TokyoResultScreen({ G, ownSeat = 0, onRematch, onExit }: TokyoResultScreenProps) {
    const scores = G.finalScores ?? [];
    const [selectedSeat, setSelectedSeat] = useState<number>(scores[0]?.playerIndex ?? ownSeat);

    useEffect(() => {
        soundManager.setScene('result_reveal');
        soundManager.playSFX('result_fanfare');
        const t = window.setTimeout(() => soundManager.setScene('result_browse'), 4000);
        return () => window.clearTimeout(t);
    }, []);

    // スコア推移グラフ用データ（R0〜R9）
    const n = G.numPlayers;
    const rounds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const series = Array.from({ length: n }, (_, seat) => {
        const pid = String(seat);
        const startMoney = 5 + ((seat - G.initialStartPlayer + n) % n);
        const pts: number[] = [startMoney];
        const stats = G.stats.players[pid] ?? [];
        for (let r = 1; r <= 9; r++) {
            const found = stats.find(s => s.round === r);
            if (r === 9) {
                const fs = scores.find(s => s.playerIndex === seat);
                pts.push(fs ? fs.score : (found?.vp ?? pts[pts.length - 1]));
            } else {
                pts.push(found ? found.vp : pts[pts.length - 1]);
            }
        }
        return { seat, name: G.playerNames[pid] ?? `P${seat + 1}`, pts };
    });

    const allVals = series.flatMap(s => s.pts);
    const minVal = Math.min(0, ...allVals);
    const maxVal = Math.max(40, ...allVals);
    const range = Math.max(1, maxVal - minVal);

    const W = 540;
    const H = 190;
    const PAD_L = 36;
    const PAD_R = 16;
    const PAD_T = 16;
    const PAD_B = 26;
    const plotW = W - PAD_L - PAD_R;
    const plotH = H - PAD_T - PAD_B;

    const toX = (rIdx: number) => PAD_L + (rIdx / 9) * plotW;
    const toY = (v: number) => PAD_T + plotH - ((v - minVal) / range) * plotH;

    const winner = scores[0];
    const ownEntry = scores.find(s => s.playerIndex === ownSeat);
    const ownRank = ownEntry ? scores.indexOf(ownEntry) + 1 : 0;
    const detailEntry = scores.find(s => s.playerIndex === selectedSeat) ?? winner;
    const detailPlayer = detailEntry ? G.players[String(detailEntry.playerIndex)] : null;

    return (
        <div className="tk-result-overlay" role="dialog" aria-modal="true" aria-label="TOKYO 対局結果">
            <div className="tk-result-scroll">
                <div className="tk-result-container">
                    <header className="tk-result-header">
                        <div>
                            <span className="tk-result-kicker">NATIONAL ECONOMY · TOKYO</span>
                            <h1 className="tk-result-title">
                                {winner ? `${G.playerNames[String(winner.playerIndex)]} 優勝！` : '最終決算'}
                            </h1>
                        </div>
                        <span className="tk-result-badge">
                            あなた: {ownRank}位 ({ownEntry?.score ?? 0}点)
                        </span>
                    </header>

                    {/* 順位カード */}
                    <section className="tk-result-ranks" aria-label="最終順位">
                        {scores.map((entry, idx) => {
                            const pid = String(entry.playerIndex);
                            const isSelected = entry.playerIndex === selectedSeat;
                            const isYou = entry.playerIndex === ownSeat;
                            return (
                                <button
                                    key={pid}
                                    type="button"
                                    className={`tk-rank-card${isSelected ? ' is-selected' : ''}${idx === 0 ? ' is-winner' : ''}`}
                                    onClick={() => {
                                        soundManager.playSFX('click');
                                        setSelectedSeat(entry.playerIndex);
                                    }}
                                >
                                    <span className="tk-rank-num">{idx + 1}位</span>
                                    <span className="tk-rank-name">
                                        <i className="tk-seat-dot" style={{ background: seatColor(entry.playerIndex) }} />
                                        {G.playerNames[pid]}
                                        {isYou && <em className="tk-you-tag">YOU</em>}
                                    </span>
                                    <strong className="tk-rank-score">{entry.score}点</strong>
                                    <span className="tk-rank-sub">
                                        建物 {entry.breakdown.buildingVP} / ボーナス +{entry.breakdown.bonusVP} / 現金 ${entry.breakdown.moneyVP}
                                        {entry.breakdown.debtVP < 0 ? ` / 未払 ${entry.breakdown.debtVP}` : ''}
                                    </span>
                                </button>
                            );
                        })}
                    </section>

                    {/* スコア推移チャート */}
                    <section className="tk-result-card" aria-label="ラウンド別スコア推移">
                        <h2 className="tk-result-sec-title">スコア推移（R0〜R9）</h2>
                        <svg viewBox={`0 0 ${W} ${H}`} className="tk-chart-svg">
                            {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                                const val = Math.round(minVal + range * t);
                                const y = toY(val);
                                return (
                                    <g key={i}>
                                        <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                                        <text x={PAD_L - 6} y={y + 4} textAnchor="end" fill="#9fb2b5" fontSize="10">{val}</text>
                                    </g>
                                );
                            })}
                            {rounds.map(r => (
                                <text key={r} x={toX(r)} y={H - 6} textAnchor="middle" fill="#9fb2b5" fontSize="10">
                                    R{r}
                                </text>
                            ))}
                            {series.map(s => {
                                const d = s.pts.map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
                                const color = LINE_COLORS[s.seat % LINE_COLORS.length];
                                const active = s.seat === selectedSeat;
                                return (
                                    <g key={s.seat}>
                                        <path
                                            d={d}
                                            fill="none"
                                            stroke={color}
                                            strokeWidth={active ? 3.2 : 1.9}
                                            opacity={active ? 1 : 0.65}
                                            strokeLinejoin="round"
                                            strokeLinecap="round"
                                        />
                                        <circle
                                            cx={toX(9)}
                                            cy={toY(s.pts[9])}
                                            r={active ? 4.5 : 3}
                                            fill={color}
                                        />
                                    </g>
                                );
                            })}
                        </svg>
                        <div className="tk-chart-legend">
                            {series.map(s => (
                                <span key={s.seat} className="tk-legend-item">
                                    <i style={{ background: LINE_COLORS[s.seat % LINE_COLORS.length] }} />
                                    {s.name}
                                </span>
                            ))}
                        </div>
                    </section>

                    {/* 選択プレイヤーの内訳 */}
                    {detailEntry && detailPlayer && (
                        <section className="tk-result-card" aria-label="プレイヤー得点内訳">
                            <h2 className="tk-result-sec-title">
                                {G.playerNames[String(detailEntry.playerIndex)]} の最終ポートフォリオ（{detailEntry.score}点）
                            </h2>
                            <div className="tk-breakdown-grid">
                                <div className="tk-bd-chip">
                                    <span>建物基礎点</span>
                                    <strong>+{detailEntry.breakdown.buildingVP}</strong>
                                </div>
                                <div className="tk-bd-chip">
                                    <span>終了ボーナス</span>
                                    <strong>+{detailEntry.breakdown.bonusVP}</strong>
                                </div>
                                <div className="tk-bd-chip">
                                    <span>所持金</span>
                                    <strong>+{detailEntry.breakdown.moneyVP}</strong>
                                </div>
                                <div className="tk-bd-chip">
                                    <span>未払い賃金</span>
                                    <strong className={detailEntry.breakdown.debtVP < 0 ? 'is-neg' : ''}>
                                        {detailEntry.breakdown.debtVP}
                                        {detailEntry.breakdown.exemptedDebts > 0 ? ` (永田町-${detailEntry.breakdown.exemptedDebts}免除)` : ''}
                                    </strong>
                                </div>
                            </div>
                            <div className="tk-portfolio-list">
                                {detailPlayer.buildings.length === 0 ? (
                                    <p className="tk-empty-note">所有建物なし</p>
                                ) : (
                                    detailPlayer.buildings.map(slot => {
                                        const def = getTokyoCardDef(slot.card.defId);
                                        return (
                                            <div key={slot.card.uid} className="tk-portfolio-pill">
                                                <span>{def.name}</span>
                                                <strong>{def.vp}VP</strong>
                                            </div>
                                        );
                                    })
                                )}
                                {detailEntry.breakdown.buildingDetails
                                    .filter(d => d.bonusVP > 0)
                                    .map((d, idx) => (
                                        <div key={`b-${idx}`} className="tk-portfolio-pill is-bonus">
                                            <span>{d.name}</span>
                                            <strong>+{d.bonusVP}VP</strong>
                                        </div>
                                    ))}
                            </div>
                        </section>
                    )}

                    {/* フッターアクション */}
                    <footer className="tk-result-actions">
                        <button
                            type="button"
                            className="tk-btn-primary"
                            onClick={() => {
                                soundManager.playSFX('click');
                                onRematch();
                            }}
                        >
                            もう一戦あそぶ
                        </button>
                        <button
                            type="button"
                            className="tk-btn-secondary"
                            onClick={() => {
                                soundManager.playSFX('click');
                                onExit();
                            }}
                        >
                            メニューへ戻る
                        </button>
                    </footer>
                </div>
            </div>
        </div>
    );
}
