import { useState } from 'react';
import {
    EVIDENCE_META,
    GLORY_FOREST_DATA,
    MECENAT_FOREST_CPU,
    MECENAT_FOREST_STRONG,
    MECENAT_HIRE_SCHEDULE,
    MECENAT_ROUND_ACTIONS,
    MECENAT_SEAT_DATA,
    MECENAT_SELL_BY_WL,
    type ForestDatum,
} from './data';

// ============================================================
// 1. メセナ席順（開始席距離別）勝率 SVG チャート
// ============================================================
export function SeatAdvantageChart() {
    const [mode, setMode] = useState<'plain' | 'compare'>('compare');
    const [selectedIdx, setSelectedIdx] = useState<number>(0);

    const maxY = mode === 'compare' ? 70 : 40;
    const yTicks = mode === 'compare' ? [0, 25, 50, 70] : [0, 10, 20, 25, 35, 40];
    const width = 560;
    const height = 250;
    const padL = 44;
    const padR = 18;
    const padT = 22;
    const padB = 46;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const toY = (v: number) => padT + plotH * (1 - v / maxY);

    const selected = MECENAT_SEAT_DATA[selectedIdx];

    return (
        <div className="g-chart-card">
            <div className="g-chart-head">
                <div>
                    <div className="g-chart-kicker">
                        <span className="g-badge g-badge--observed">観察・診断（M5-1）</span>
                        <span className="g-meta-chip">256配牌 × 4席</span>
                    </div>
                    <h3 className="g-chart-title">メセナ席順（開始席距離）別の1位勝率</h3>
                    <p className="g-chart-desc">
                        同格の強AI4人卓でも<strong>1番手 34.8% vs 2番手 15.6%</strong>と2倍超の差。先手権（採石場）と席順の重みが際立つ。
                    </p>
                </div>
                <div className="g-seg" role="tablist" aria-label="表示モード">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'compare'}
                        className={mode === 'compare' ? 'is-active' : ''}
                        onClick={() => setMode('compare')}
                    >
                        探索あり比較
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'plain'}
                        className={mode === 'plain' ? 'is-active' : ''}
                        onClick={() => setMode('plain')}
                    >
                        同格4人基準
                    </button>
                </div>
            </div>

            <div className="g-legend-row">
                <span className="g-legend-item">
                    <span className="g-swatch g-swatch--forest" />
                    同格 Bronze×4（方策のみ）
                </span>
                {mode === 'compare' && (
                    <span className="g-legend-item">
                        <span className="g-swatch g-swatch--brass" />
                        Bronze＋探索×1 vs Bronze×3
                    </span>
                )}
                <span className="g-legend-item">
                    <span className="g-swatch g-swatch--dashed" />
                    均等ライン 25.0%
                </span>
            </div>

            <div className="g-svg-wrap">
                <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className="g-svg"
                    role="img"
                    aria-label="メセナ開始席距離別の1位勝率チャート"
                >
                    {yTicks.map((t) => {
                        const y = toY(t);
                        const isEven = t === 25;
                        return (
                            <g key={t}>
                                <line
                                    x1={padL}
                                    x2={width - padR}
                                    y1={y}
                                    y2={y}
                                    stroke={isEven ? '#9e7a3c' : '#e4ded2'}
                                    strokeWidth={isEven ? 1.4 : 1}
                                    strokeDasharray={isEven ? '5 4' : undefined}
                                />
                                <text
                                    x={padL - 8}
                                    y={y + 4}
                                    textAnchor="end"
                                    fontSize="11"
                                    fill={isEven ? '#8c6a2e' : '#65625a'}
                                    fontWeight={isEven ? '700' : '500'}
                                >
                                    {t}%
                                </text>
                            </g>
                        );
                    })}

                    {MECENAT_SEAT_DATA.map((d, idx) => {
                        const groupW = plotW / MECENAT_SEAT_DATA.length;
                        const cx = padL + groupW * idx + groupW / 2;
                        const isSel = idx === selectedIdx;
                        const barW = mode === 'compare' ? 34 : 52;
                        const plainX = mode === 'compare' ? cx - barW - 3 : cx - barW / 2;
                        const plainY = toY(d.plainWin);
                        const plainH = padT + plotH - plainY;
                        const searchX = cx + 3;
                        const searchY = toY(d.searchWin);
                        const searchH = padT + plotH - searchY;

                        return (
                            <g
                                key={d.seatLabel}
                                className="g-svg-interactive"
                                onClick={() => setSelectedIdx(idx)}
                                style={{ cursor: 'pointer' }}
                            >
                                {isSel && (
                                    <rect
                                        x={padL + groupW * idx + 6}
                                        y={padT - 4}
                                        width={groupW - 12}
                                        height={plotH + 40}
                                        rx={8}
                                        fill="rgba(28, 71, 56, 0.06)"
                                    />
                                )}
                                <rect
                                    x={plainX}
                                    y={plainY}
                                    width={barW}
                                    height={plainH}
                                    rx={4}
                                    fill={d.distance === 1 ? '#a83228' : '#1c4738'}
                                    opacity={isSel ? 1 : 0.86}
                                />
                                <text
                                    x={plainX + barW / 2}
                                    y={plainY - 6}
                                    textAnchor="middle"
                                    fontSize="11.5"
                                    fontWeight="700"
                                    fill={d.distance === 1 ? '#a83228' : '#1c4738'}
                                >
                                    {d.plainWin.toFixed(1)}%
                                </text>

                                {mode === 'compare' && (
                                    <>
                                        <rect
                                            x={searchX}
                                            y={searchY}
                                            width={barW}
                                            height={searchH}
                                            rx={4}
                                            fill="#b88e44"
                                            opacity={isSel ? 1 : 0.88}
                                        />
                                        <text
                                            x={searchX + barW / 2}
                                            y={searchY - 6}
                                            textAnchor="middle"
                                            fontSize="11.5"
                                            fontWeight="700"
                                            fill="#7c5d22"
                                        >
                                            {d.searchWin.toFixed(1)}%
                                        </text>
                                    </>
                                )}

                                <text
                                    x={cx}
                                    y={padT + plotH + 18}
                                    textAnchor="middle"
                                    fontSize="12"
                                    fontWeight="700"
                                    fill="#242622"
                                >
                                    {d.seatLabel}（距離{d.distance}）
                                </text>
                                <text
                                    x={cx}
                                    y={padT + plotH + 33}
                                    textAnchor="middle"
                                    fontSize="10.5"
                                    fill="#65625a"
                                >
                                    初期資金 ${d.initialMoney}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </div>

            <div className="g-chart-callout">
                <strong>
                    {selected.seatLabel}（開始席距離 {selected.distance} / 初期資金 ${selected.initialMoney}）：
                </strong>
                同格 Bronze×4 勝率 <strong>{selected.plainWin.toFixed(1)}%</strong> ／ 探索上積み{' '}
                <strong>
                    +{selected.gain.toFixed(1)}pt（95% CI [+{selected.gainCi[0].toFixed(1)}, +{selected.gainCi[1].toFixed(1)}]）
                </strong>
                ／ 64世界採用版（M4b, 512配牌）では <strong>{selected.search64Win.toFixed(1)}%</strong>。
                <span className="g-callout-note">
                    ※ 探索の上積みは全席で CI が重なり、席差の本質は先手順と初手選択肢の有利さにある。
                </span>
            </div>
        </div>
    );
}

// ============================================================
// 2. ラウンド別＆状況別 行動比較（最強AI 64世界探索 vs 弱いCPU）
// ============================================================
export function BehaviorComparisonChart() {
    const [tab, setTab] = useState<'build' | 'hire' | 'sell'>('build');

    return (
        <div className="g-chart-card">
            <div className="g-chart-head">
                <div>
                    <div className="g-chart-kicker">
                        <span className="g-badge g-badge--observed">観察（M8-0 / Step 1）</span>
                        <span className="g-meta-chip">256局・28,628決定局面</span>
                    </div>
                    <h3 className="g-chart-title">最強AI（64世界探索）vs 弱いWeb CPU の行動差</h3>
                    <p className="g-chart-desc">
                        同じ局面を4者に判断させた結果、64世界探索との行動一致率は Bronze 90.8%・Copper 81.7% に対し Web CPU はわずか 45.5%。
                    </p>
                </div>
                <div className="g-seg" role="tablist" aria-label="比較カテゴリ">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'build'}
                        className={tab === 'build' ? 'is-active' : ''}
                        onClick={() => setTab('build')}
                    >
                        R別 建設逆転
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'hire'}
                        className={tab === 'hire' ? 'is-active' : ''}
                        onClick={() => setTab('hire')}
                    >
                        雇用リズム
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'sell'}
                        className={tab === 'sell' ? 'is-active' : ''}
                        onClick={() => setTab('sell')}
                    >
                        残りW別 売却
                    </button>
                </div>
            </div>

            {tab === 'build' && <BuildReversalView />}
            {tab === 'hire' && <HireScheduleView />}
            {tab === 'sell' && <SellByWorkersLeftView />}
        </div>
    );
}

function BuildReversalView() {
    const width = 560;
    const height = 258;
    const padL = 48;
    const padR = 20;
    const padT = 30;
    const padB = 38;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const maxY = 80;

    const toX = (i: number) => padL + (plotW * i) / (MECENAT_ROUND_ACTIONS.length - 1);
    const toY = (v: number) => padT + plotH * (1 - v / maxY);

    const searchPath = MECENAT_ROUND_ACTIONS.map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toY(d.buildSearch)}`).join(' ');
    const cpuPath = MECENAT_ROUND_ACTIONS.map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toY(d.buildCpu)}`).join(' ');

    // ハイライト帯: R1-3 (idx 0..2), R4-6 (idx 3..5)
    const band13X = toX(0) - 8;
    const band13W = toX(2) - toX(0) + 16;
    const band46X = toX(3) - 10;
    const band46W = toX(5) - toX(3) + 20;

    return (
        <>
            <div className="g-legend-row">
                <span className="g-legend-item">
                    <span className="g-swatch g-swatch--forest" />
                    最強AI（64世界探索）建設率
                </span>
                <span className="g-legend-item">
                    <span className="g-swatch g-swatch--vermilion" />
                    弱い Web CPU 建設率
                </span>
            </div>

            <div className="g-svg-wrap">
                <svg viewBox={`0 0 ${width} ${height}`} className="g-svg" role="img" aria-label="ラウンド別建設率の逆転チャート">
                    {/* 序盤・中盤ハイライト */}
                    <rect x={band13X} y={padT} width={band13W} height={plotH} fill="rgba(168, 50, 40, 0.06)" rx={6} />
                    <text x={band13X + band13W / 2} y={padT - 10} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#a83228">
                        R1〜3：CPU過剰建設
                    </text>

                    <rect x={band46X} y={padT} width={band46W} height={plotH} fill="rgba(28, 71, 56, 0.07)" rx={6} />
                    <text x={band46X + band46W / 2} y={padT - 10} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1c4738">
                        R4〜6：最強AIが逆転加速
                    </text>

                    {[0, 20, 40, 60, 80].map((t) => {
                        const y = toY(t);
                        return (
                            <g key={t}>
                                <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="#e4ded2" strokeWidth={1} />
                                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#65625a">
                                    {t}%
                                </text>
                            </g>
                        );
                    })}

                    <path d={cpuPath} fill="none" stroke="#a83228" strokeWidth={2.5} strokeDasharray="6 4" />
                    <path d={searchPath} fill="none" stroke="#1c4738" strokeWidth={3} />

                    {MECENAT_ROUND_ACTIONS.map((d, i) => {
                        const x = toX(i);
                        const sy = toY(d.buildSearch);
                        const cy = toY(d.buildCpu);
                        const searchLabelY = d.round === 1 ? sy - 10 : sy + (d.buildSearch > d.buildCpu ? -9 : 16);
                        const searchLabelX = d.round === 1 ? x + 12 : x;
                        return (
                            <g key={d.round}>
                                <circle cx={x} cy={cy} r={4} fill="#fffefa" stroke="#a83228" strokeWidth={2} />
                                <circle cx={x} cy={sy} r={4.5} fill="#1c4738" />
                                <text
                                    x={searchLabelX}
                                    y={searchLabelY}
                                    textAnchor="middle"
                                    fontSize="10"
                                    fontWeight="700"
                                    fill="#1c4738"
                                >
                                    {d.buildSearch.toFixed(1)}
                                </text>
                                {(d.round === 1 || d.round === 4 || d.round === 6) && (
                                    <text
                                        x={d.round === 1 ? x + 18 : x}
                                        y={d.round === 1 ? cy + 4 : cy + (d.buildCpu > d.buildSearch ? -9 : 16)}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fontWeight="700"
                                        fill="#a83228"
                                    >
                                        {d.buildCpu.toFixed(1)}
                                    </text>
                                )}
                                <text x={x} y={padT + plotH + 22} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#242622">
                                    R{d.round}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </div>

            <div className="g-chart-callout">
                <strong>序盤と中盤の鮮やかな逆転：</strong>
                R1で CPU は <strong>70.5%</strong> も建設へ走る一方、最強AIは <strong>鉱山（建物ドロー 40.0%）</strong> を活用して建設を 24.3% に留める。その結果 R4〜6 で CPU は 6.7〜8.6% へ失速して売却（31.7%）に追われ、最強AIは <strong>14.3% → 16.9% → 20.4%</strong> と建設を伸ばす。
            </div>
        </>
    );
}

function HireScheduleView() {
    return (
        <>
            <div className="g-legend-row">
                <span className="g-legend-item">
                    <span className="g-swatch g-swatch--forest" />
                    最強AI（64世界探索）雇用率
                </span>
                <span className="g-legend-item">
                    <span className="g-swatch g-swatch--vermilion" />
                    弱い Web CPU 雇用率
                </span>
            </div>

            <div className="g-hbar-list">
                {MECENAT_HIRE_SCHEDULE.map((row) => (
                    <div key={row.state} className="g-hbar-row">
                        <div className="g-hbar-meta">
                            <span className="g-hbar-label">{row.label}</span>
                            <span className="g-hbar-diff" data-sign={row.diff > 0 ? 'pos' : row.diff < 0 ? 'neg' : 'zero'}>
                                差 {row.diff > 0 ? '+' : ''}
                                {row.diff.toFixed(1)}pt
                            </span>
                        </div>
                        <div className="g-hbar-tracks">
                            <div className="g-hbar-track">
                                <span className="g-hbar-fill g-hbar-fill--forest" style={{ width: `${row.search}%` }} />
                                <span className="g-hbar-val">{row.search.toFixed(1)}%</span>
                            </div>
                            <div className="g-hbar-track">
                                <span className="g-hbar-fill g-hbar-fill--vermilion" style={{ width: `${row.cpu}%` }} />
                                <span className="g-hbar-val">{row.cpu.toFixed(1)}%</span>
                            </div>
                        </div>
                        {row.note && <div className="g-hbar-note">{row.note}</div>}
                    </div>
                ))}
            </div>

            <div className="g-chart-callout">
                <strong>注意（観察と因果の分離）：</strong>
                R6以降の雇用打ち切りは Step 3 で「初心者基準 +4.35pt、強方策ほぼ中立」と検証済み。一方、R3_W2 の見送り（19.0%）→ R4〜5 高等学校ジャンプは、機械的強制では不発（相互作用 +0.44pt n.s.、負債急増）と反証されている。
            </div>
        </>
    );
}

function SellByWorkersLeftView() {
    const [wlMode, setWlMode] = useState<'wl3' | 'wl2' | 'wl1'>('wl3');

    const getVal = (row: (typeof MECENAT_SELL_BY_WL)[number], who: 'search' | 'cpu') => {
        if (wlMode === 'wl3') return who === 'search' ? row.wl3Search : row.wl3Cpu;
        if (wlMode === 'wl2') return who === 'search' ? row.wl2Search : row.wl2Cpu;
        return who === 'search' ? row.wl1Search : row.wl1Cpu;
    };

    return (
        <>
            <div className="g-subseg-row">
                <span className="g-subseg-label">残りワーカー数で切替：</span>
                <div className="g-seg g-seg--sm" role="tablist" aria-label="残りワーカー数">
                    <button type="button" role="tab" aria-selected={wlMode === 'wl3'} className={wlMode === 'wl3' ? 'is-active' : ''} onClick={() => setWlMode('wl3')}>
                        残り3人以上
                    </button>
                    <button type="button" role="tab" aria-selected={wlMode === 'wl2'} className={wlMode === 'wl2' ? 'is-active' : ''} onClick={() => setWlMode('wl2')}>
                        残り2人
                    </button>
                    <button type="button" role="tab" aria-selected={wlMode === 'wl1'} className={wlMode === 'wl1' ? 'is-active' : ''} onClick={() => setWlMode('wl1')}>
                        残り1人（最終手）
                    </button>
                </div>
            </div>

            <div className="g-legend-row">
                <span className="g-legend-item">
                    <span className="g-swatch g-swatch--forest" />
                    最強AI（64世界探索）売却率
                </span>
                <span className="g-legend-item">
                    <span className="g-swatch g-swatch--vermilion" />
                    弱い Web CPU 売却率
                </span>
            </div>

            <div className="g-hbar-list">
                {MECENAT_SELL_BY_WL.map((row) => {
                    const s = getVal(row, 'search');
                    const c = getVal(row, 'cpu');
                    const diff = s - c;
                    return (
                        <div key={row.band} className="g-hbar-row">
                            <div className="g-hbar-meta">
                                <span className="g-hbar-label">{row.band}</span>
                                <span className="g-hbar-diff" data-sign={diff > 0 ? 'pos' : diff < 0 ? 'neg' : 'zero'}>
                                    S−CPU {diff > 0 ? '+' : ''}
                                    {diff.toFixed(1)}pt
                                </span>
                            </div>
                            <div className="g-hbar-tracks">
                                <div className="g-hbar-track">
                                    <span className="g-hbar-fill g-hbar-fill--forest" style={{ width: `${Math.min(100, s * 1.55)}%` }} />
                                    <span className="g-hbar-val">{s.toFixed(1)}%</span>
                                </div>
                                <div className="g-hbar-track">
                                    <span className="g-hbar-fill g-hbar-fill--vermilion" style={{ width: `${Math.min(100, c * 1.55)}%` }} />
                                    <span className="g-hbar-val">{c.toFixed(1)}%</span>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="g-chart-callout">
                <strong>残りワーカーによる劇的な使い分け：</strong>
                賃金不足でも残り3人以上の段階では最強AIの売却率は <strong>12.4〜16.9%</strong>（CPU は 46〜54%）と極端に低く、残り1人になって初めて 31〜39% へ上げる。一方、賃金充足時（&lt;=0）の売却率は逆に最強AIが上回る（残り1人で <strong>19.4% vs 5.6%</strong>）。
            </div>
        </>
    );
}

// ============================================================
// 3. 因果介入インパクト一覧（95% CI エラーバー付きフォレストプロット）
// ============================================================
export function ForestPlotChart({ edition }: { edition: 'mecenat' | 'glory' }) {
    const [mecenatScope, setMecenatScope] = useState<'strong' | 'cpu'>('strong');

    const rows: ForestDatum[] =
        edition === 'glory'
            ? GLORY_FOREST_DATA
            : mecenatScope === 'strong'
                ? MECENAT_FOREST_STRONG
                : MECENAT_FOREST_CPU;

    const [minX, maxX] =
        edition === 'glory'
            ? [-16, 8]
            : mecenatScope === 'strong'
                ? [-24, 3]
                : [-4, 18];

    const span = maxX - minX;
    const toPct = (v: number) => ((v - minX) / span) * 100;
    const zeroPct = toPct(0);

    const ticks =
        edition === 'glory'
            ? [-15, -10, -5, 0, 5]
            : mecenatScope === 'strong'
                ? [-20, -15, -10, -5, 0]
                : [-2, 0, 5, 10, 15];

    return (
        <div className="g-chart-card">
            <div className="g-chart-head">
                <div>
                    <div className="g-chart-kicker">
                        <span className="g-badge g-badge--causal">因果検証（同一配牌介入）</span>
                        <span className="g-meta-chip">95% CI エラーバー</span>
                    </div>
                    <h3 className="g-chart-title">
                        {edition === 'glory'
                            ? 'グローリー（r4）因果介入インパクト一覧（1位按分差）'
                            : 'メセナ（m1）因果介入インパクト一覧（1位按分差）'}
                    </h3>
                    <p className="g-chart-desc">
                        {edition === 'glory'
                            ? '未使用400配牌（Rule #1）および5条件分解（神殿）の配牌単位95% CI。片側と両側・人形有無での符号逆転が一目でわかる。'
                            : mecenatScope === 'strong'
                                ? '強方策（Bronze / Copper, 512〜1,024配牌）での禁止・強制インパクト。0より左は勝率低下（負の損失）。'
                                : '初心者基準（Web CPU strategic, 未使用確認帯 488配牌等）での公開情報セオリー効果。0より右が勝率改善。'}
                    </p>
                </div>

                {edition === 'mecenat' && (
                    <div className="g-seg" role="tablist" aria-label="対象方策の切替">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mecenatScope === 'strong'}
                            className={mecenatScope === 'strong' ? 'is-active' : ''}
                            onClick={() => setMecenatScope('strong')}
                        >
                            強方策 (M8-1/2)
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mecenatScope === 'cpu'}
                            className={mecenatScope === 'cpu' ? 'is-active' : ''}
                            onClick={() => setMecenatScope('cpu')}
                        >
                            初心者基準 (Web CPU)
                        </button>
                    </div>
                )}
            </div>

            <div className="g-forest">
                <div className="g-forest-axis-row" aria-hidden="true">
                    <div className="g-forest-axis-label">介入内容</div>
                    <div className="g-forest-axis-plot">
                        {ticks.map((t) => (
                            <span key={t} className="g-forest-tick" style={{ left: `${toPct(t)}%` }}>
                                {t > 0 ? `+${t}` : t}pt
                            </span>
                        ))}
                    </div>
                    <div className="g-forest-axis-val">Δ勝率 [95% CI]</div>
                </div>

                {rows.map((row) => {
                    const dotPct = toPct(row.delta);
                    const hasCi = row.ciLow !== null && row.ciHigh !== null;
                    const ciLeftPct = hasCi ? toPct(row.ciLow!) : dotPct;
                    const ciWidthPct = hasCi ? Math.max(0.8, toPct(row.ciHigh!) - ciLeftPct) : 0;
                    const tone =
                        row.delta > 0.5
                            ? 'pos'
                            : row.delta < -0.5
                                ? row.tier === 'refuted'
                                    ? 'trap'
                                    : row.tier === 'beginner'
                                        ? 'warn'
                                        : 'neg'
                                : 'neutral';

                    return (
                        <div key={row.id} className="g-forest-row">
                            <div className="g-forest-name">
                                <div className="g-forest-name-top">
                                    <span className={`g-dot-tag g-dot-tag--${row.tier}`} title={EVIDENCE_META[row.tier].label} />
                                    <span className="g-forest-title">{row.label}</span>
                                    {row.provisionalTag && <span className="g-prov-pill">{row.provisionalTag}</span>}
                                </div>
                                <div className="g-forest-sub">
                                    {row.sublabel} <span className="g-forest-src">({row.source})</span>
                                </div>
                            </div>

                            <div className="g-forest-plot" aria-hidden="true">
                                <svg className="g-forest-svg" viewBox="0 0 200 26" preserveAspectRatio="none">
                                    <line
                                        x1={(zeroPct / 100) * 200}
                                        x2={(zeroPct / 100) * 200}
                                        y1={0}
                                        y2={26}
                                        stroke="#9e7a3c"
                                        strokeWidth="1.2"
                                        strokeDasharray="3 2"
                                    />
                                    <line x1={0} x2={200} y1={13} y2={13} stroke="#ece6da" strokeWidth="1" />
                                </svg>
                                {hasCi && (
                                    <span
                                        className={`g-forest-ci g-forest-ci--${tone}`}
                                        style={{ left: `${ciLeftPct}%`, width: `${ciWidthPct}%` }}
                                    />
                                )}
                                <span
                                    className={`g-forest-point g-forest-point--${tone}`}
                                    style={{ left: `${dotPct}%` }}
                                />
                            </div>

                            <div className="g-forest-stat">
                                <span className={`g-forest-delta g-forest-delta--${tone}`}>
                                    {row.delta > 0 ? '+' : ''}
                                    {row.delta.toFixed(Math.abs(row.delta) >= 10 || edition === 'glory' ? 1 : 2)}pt
                                </span>
                                <span className="g-forest-ci-text">
                                    {hasCi
                                        ? (() => {
                                              const digits = edition === 'glory' || Math.abs(row.delta) >= 3 ? 1 : 2;
                                              return `[${row.ciLow! > 0 ? '+' : ''}${row.ciLow!.toFixed(digits)}, ${row.ciHigh! > 0 ? '+' : ''}${row.ciHigh!.toFixed(digits)}]`;
                                          })()
                                        : row.pText}
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="g-chart-callout">
                ※ 95% CI は配牌単位ブートストラップ（未調整）。主判定は配牌単位の対の Student-t 検定＋群内 Holm 5% 補正。禁止による負の値は「その選択肢を失ったときの損失」であり、無条件の積極推奨を意味しない。
            </div>
        </div>
    );
}
