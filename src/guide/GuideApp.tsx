import { useEffect, useState } from 'react';
import {
    assetUrl,
    EVIDENCE_META,
    GLORY_CARDS,
    GLORY_RULES,
    MECENAT_CARDS,
    MECENAT_PROVISIONAL_RULINGS,
    MECENAT_RULES,
    type EvidenceTier,
    type GuideCardEntry,
    type GuideEdition,
    type StrategyRule,
} from './data';
import { BehaviorComparisonChart, ForestPlotChart, SeatAdvantageChart } from './Charts';
import { DecisionChecker } from './DecisionChecker';

const TIER_ORDER: EvidenceTier[] = ['causal', 'beginner', 'refuted', 'observed'];

export function GuideApp() {
    const [edition, setEdition] = useState<GuideEdition>(() => {
        if (typeof window !== 'undefined') {
            const p = new URLSearchParams(window.location.search).get('edition');
            if (p === 'glory') return 'glory';
        }
        return 'mecenat';
    });
    const [tierFilter, setTierFilter] = useState<'all' | EvidenceTier>('all');
    const [cardCategory, setCardCategory] = useState<'all' | GuideCardEntry['category']>('all');
    const [activeCard, setActiveCard] = useState<GuideCardEntry | null>(null);

    useEffect(() => {
        setTierFilter('all');
        setCardCategory('all');
    }, [edition]);

    useEffect(() => {
        if (!activeCard) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setActiveCard(null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [activeCard]);

    const rules = edition === 'mecenat' ? MECENAT_RULES : GLORY_RULES;
    const filteredRules = tierFilter === 'all' ? rules : rules.filter((r) => r.tier === tierFilter);
    const tenets = filteredRules.filter((r) => r.kind === 'tenet');
    const traps = filteredRules.filter((r) => r.kind === 'trap');

    const cards = edition === 'mecenat' ? MECENAT_CARDS : GLORY_CARDS;
    const filteredCards = cardCategory === 'all' ? cards : cards.filter((c) => c.category === cardCategory);

    return (
        <div className="g-page">
            {/* 上部バー */}
            <header className="g-topbar">
                <div className="g-topbar-inner">
                    <a className="g-back-link" href={assetUrl('')}>
                        <span aria-hidden="true">←</span> ゲームに戻る
                    </a>

                    <div className="g-edition-switch" role="tablist" aria-label="対象作品の切替">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={edition === 'mecenat'}
                            className={edition === 'mecenat' ? 'is-active' : ''}
                            onClick={() => setEdition('mecenat')}
                        >
                            メセナ <span className="g-ed-code">m1</span>
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={edition === 'glory'}
                            className={edition === 'glory' ? 'is-active' : ''}
                            onClick={() => setEdition('glory')}
                        >
                            グローリー <span className="g-ed-code">r4</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="g-main">
                {/* ヒーロー */}
                <section className="g-hero">
                    <div className="g-hero-eyebrow">
                        <span>NATIONAL ECONOMY</span>
                        <span className="g-sep-dot" aria-hidden="true" />
                        <span>AI 実証攻略アーカイブ</span>
                    </div>
                    <h1 className="g-hero-title">
                        {edition === 'mecenat'
                            ? 'ナショナルエコノミー・メセナ 勝つための実証攻略'
                            : 'ナショナルエコノミー・グローリー 勝つための実証攻略'}
                    </h1>
                    <p className="g-hero-lead">
                        {edition === 'mecenat'
                            ? '最強AI（64世界PIMC探索）の行動解析と、9万局超の同一配牌・因果介入実験から「本当に勝率を動かす判断」と「直感に反するやりがちな罠」を厳密に仕分けました。'
                            : 'グローリー（r4）における最強AIと同一配牌の介入実験（Rule #1・神殿5条件分解）から、公開情報だけで使える実践セオリーと破綻する罠をまとめました。'}
                    </p>

                    <div className="g-kpi-strip">
                        {edition === 'mecenat' ? (
                            <>
                                <div className="g-kpi">
                                    <span className="g-kpi-num">90,112+</span>
                                    <span className="g-kpi-lbl">Step 3 介入検証局数</span>
                                </div>
                                <div className="g-kpi">
                                    <span className="g-kpi-num">49.9%</span>
                                    <span className="g-kpi-lbl">64世界探索 勝率 (対強AI×3)</span>
                                </div>
                                <div className="g-kpi">
                                    <span className="g-kpi-num">28,628</span>
                                    <span className="g-kpi-lbl">4者同一局面 比較数</span>
                                </div>
                                <div className="g-kpi">
                                    <span className="g-kpi-num">4区分</span>
                                    <span className="g-kpi-lbl">因果・補助・反証・観察を分離</span>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="g-kpi">
                                    <span className="g-kpi-num">+4.5pt</span>
                                    <span className="g-kpi-lbl">Rule #1 単純CPU改善</span>
                                </div>
                                <div className="g-kpi">
                                    <span className="g-kpi-num">−30.6pt</span>
                                    <span className="g-kpi-lbl">$20+換金時の給料日売却減</span>
                                </div>
                                <div className="g-kpi">
                                    <span className="g-kpi-num">−10.8pt</span>
                                    <span className="g-kpi-lbl">人形あり席での神殿固執</span>
                                </div>
                                <div className="g-kpi">
                                    <span className="g-kpi-num">r4 独立</span>
                                    <span className="g-kpi-lbl">メセナとデータ完全分離</span>
                                </div>
                            </>
                        )}
                    </div>

                    {/* セクション目次 */}
                    <nav className="g-toc" aria-label="ページ内目次">
                        <a href="#sec-rules">01 鉄則と罠</a>
                        <a href="#sec-charts">02 データ可視化</a>
                        <a href="#sec-cards">03 重要カード</a>
                        <a href="#sec-checker">04 判断チェッカー</a>
                        <a href="#sec-notes">05 前提・注記</a>
                    </nav>
                </section>

                {/* 証拠レベルの読み方 */}
                <section className="g-legend-box" aria-label="証拠区分の読み方">
                    <div className="g-legend-box-head">
                        <span className="g-section-num">GUIDE</span>
                        <strong>言えること・言えないことを4つのバッジで厳密に区別しています</strong>
                    </div>
                    <div className="g-legend-grid">
                        {TIER_ORDER.map((t) => {
                            const m = EVIDENCE_META[t];
                            return (
                                <div key={t} className="g-legend-card">
                                    <span className={`g-badge g-badge--${t}`}>{m.label}</span>
                                    <p>{m.description}</p>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* 01 勝つための鉄則＆やりがちな罠 */}
                <section id="sec-rules" className="g-section">
                    <div className="g-section-head">
                        <div>
                            <span className="g-section-num">SECTION 01</span>
                            <h2 className="g-section-title">3分でわかる「勝つための鉄則」と「やりがちな罠」</h2>
                        </div>
                        <div className="g-filter-row" role="group" aria-label="根拠区分フィルタ">
                            <button
                                type="button"
                                className={`g-filter-btn ${tierFilter === 'all' ? 'is-active' : ''}`}
                                onClick={() => setTierFilter('all')}
                            >
                                すべて ({rules.length})
                            </button>
                            {TIER_ORDER.map((t) => {
                                const count = rules.filter((r) => r.tier === t).length;
                                if (count === 0) return null;
                                return (
                                    <button
                                        key={t}
                                        type="button"
                                        className={`g-filter-btn ${tierFilter === t ? 'is-active' : ''}`}
                                        onClick={() => setTierFilter(t)}
                                    >
                                        {EVIDENCE_META[t].shortLabel} ({count})
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {tenets.length > 0 && (
                        <>
                            <h3 className="g-subhead">実戦で押さえるべき鉄則・判断指針</h3>
                            <div className="g-rule-grid">
                                {tenets.map((rule) => (
                                    <RuleCard key={rule.id} rule={rule} />
                                ))}
                            </div>
                        </>
                    )}

                    {traps.length > 0 && (
                        <>
                            <h3 className="g-subhead g-subhead--trap">やりがちな罠（因果介入で反証済み）</h3>
                            <div className="g-rule-grid">
                                {traps.map((rule) => (
                                    <RuleCard key={rule.id} rule={rule} />
                                ))}
                            </div>
                        </>
                    )}
                </section>

                {/* 02 インタラクティブデータ可視化 */}
                <section id="sec-charts" className="g-section">
                    <div className="g-section-head">
                        <div>
                            <span className="g-section-num">SECTION 02</span>
                            <h2 className="g-section-title">データで見る最強AIの思考と介入インパクト</h2>
                        </div>
                    </div>

                    <div className="g-charts-stack">
                        {edition === 'mecenat' && (
                            <>
                                <SeatAdvantageChart />
                                <BehaviorComparisonChart />
                            </>
                        )}
                        <ForestPlotChart edition={edition} />
                    </div>
                </section>

                {/* 03 実カード画像付き 重要カードガイド */}
                <section id="sec-cards" className="g-section">
                    <div className="g-section-head">
                        <div>
                            <span className="g-section-num">SECTION 03</span>
                            <h2 className="g-section-title">主力職場・重要カードガイド（実カード図版）</h2>
                        </div>
                        <div className="g-filter-row" role="group" aria-label="カード区分フィルタ">
                            <button
                                type="button"
                                className={`g-filter-btn ${cardCategory === 'all' ? 'is-active' : ''}`}
                                onClick={() => setCardCategory('all')}
                            >
                                すべて ({cards.length})
                            </button>
                            <button
                                type="button"
                                className={`g-filter-btn ${cardCategory === 'core_causal' ? 'is-active' : ''}`}
                                onClick={() => setCardCategory('core_causal')}
                            >
                                因果検証済み主力
                            </button>
                            <button
                                type="button"
                                className={`g-filter-btn ${cardCategory === 'high_impact' ? 'is-active' : ''}`}
                                onClick={() => setCardCategory('high_impact')}
                            >
                                高勝率・重要建物
                            </button>
                            {edition === 'mecenat' && (
                                <button
                                    type="button"
                                    className={`g-filter-btn ${cardCategory === 'public_workplace' ? 'is-active' : ''}`}
                                    onClick={() => setCardCategory('public_workplace')}
                                >
                                    公共職場・雇用
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="g-card-grid">
                        {filteredCards.map((card) => (
                            <article key={card.id} className="g-card-item">
                                <button
                                    type="button"
                                    className="g-card-art-btn"
                                    onClick={() => setActiveCard(card)}
                                    aria-label={`${card.name}のカード画像を拡大表示`}
                                >
                                    <img
                                        src={assetUrl(card.imagePath)}
                                        alt={card.name}
                                        loading="eager"
                                        decoding="async"
                                        className="g-card-img"
                                    />
                                </button>
                                <div className="g-card-body">
                                    <div className="g-card-badges">
                                        <span className={`g-badge g-badge--${card.tier}`}>{EVIDENCE_META[card.tier].shortLabel}</span>
                                        {card.provisionalTag && <span className="g-prov-pill">{card.provisionalTag}</span>}
                                    </div>
                                    <div className="g-card-title-row">
                                        <h3 className="g-card-name">{card.name}</h3>
                                        <span className="g-card-stats">
                                            {card.costLabel} / {card.vpLabel}
                                        </span>
                                    </div>
                                    <p className="g-card-effect">{card.effectText}</p>
                                    <div className="g-card-metric">{card.keyMetric}</div>
                                    <p className="g-card-insight">{card.aiInsight}</p>
                                    <p className="g-card-tip">
                                        <strong>実戦メモ：</strong>
                                        {card.playTip}
                                    </p>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>

                {/* 04 状況別クイック判断チェッカー */}
                <section id="sec-checker" className="g-section">
                    <div className="g-section-head">
                        <div>
                            <span className="g-section-num">SECTION 04</span>
                            <h2 className="g-section-title">状況別クイック判断チェッカー</h2>
                            <p className="g-section-lead">
                                現在のラウンド・残りワーカー・賃金状況を選ぶと、該当局面で実証済みのセオリーと避けるべき罠、最強AIの実測選択率を即表示します。
                            </p>
                        </div>
                    </div>
                    <DecisionChecker edition={edition} />
                </section>

                {/* 05 研究の前提・暫定裁定・透明性 */}
                <section id="sec-notes" className="g-section g-section--notes">
                    <div className="g-section-head">
                        <div>
                            <span className="g-section-num">SECTION 05</span>
                            <h2 className="g-section-title">検証の前提・暫定裁定・限界について</h2>
                        </div>
                    </div>

                    <div className="g-notice-banner">
                        <strong>重要：人間同士の実戦は未検証です</strong>
                        <p>
                            本サイトの全データは、4人戦のAI自己対局および同一配牌の因果介入実験に基づく実証結果です。人間プレイヤー同士の実戦（読み合い・心理戦・メタゲーム）での勝率効果は別途未検証であり、確証された範囲と観察・ヒントを厳密に分けて記載しています。
                        </p>
                    </div>

                    <div className="g-notes-grid">
                        <div className="g-note-panel">
                            <h3>メセナ（m1）の暫定裁定 T1〜T6</h3>
                            <p className="g-note-intro">
                                以下は紙版・公式裁定の確認前に固定した暫定仕様です。該当カードに関わる攻略結論には<code>[暫定 T*]</code>を併記しています。
                            </p>
                            <dl className="g-ruling-list">
                                {MECENAT_PROVISIONAL_RULINGS.map((r) => (
                                    <div key={r.code} className="g-ruling-item">
                                        <dt>
                                            <span className="g-prov-pill">{r.code}</span> {r.title}
                                        </dt>
                                        <dd>{r.detail}</dd>
                                    </div>
                                ))}
                            </dl>
                        </div>

                        <div className="g-note-panel">
                            <h3>グローリー（r4）の前提と暫定条件</h3>
                            <ul className="g-bullet-list">
                                <li>
                                    <strong>ルール版 r4：</strong>モダニズム建設（職場使用時のみ消費財2枚分）等の仕様修正・照合済み。メセナ（m1）とはモデル・データ・seed帯を一切混合していません。
                                </li>
                                <li>
                                    <strong>給料額の未照合：</strong>ラウンドカードの給料額（R1〜2 $2 / R3〜5 $3 / R6〜7 $4 / R8〜9 $5）は紙版と未照合のため、資金繰り・売却・神殿に関わる結論には<code>[暫定: 給料未照合]</code>を付しています。
                                </li>
                            </ul>

                            <details className="g-details">
                                <summary>AI検証モデル・実験設計の透明性メモ（研究出典）</summary>
                                <div className="g-details-body">
                                    <p>
                                        <strong>メセナ（m1）基準構成：</strong>強方策 Bronze（<code>mecenat-m2-c-s0:800</code>）、比較対象 Copper（<code>mecenat-m1-R-s1:2400</code>）および Web CPU（<code>strategic</code>）。最終教師は <strong>Bronze + 64世界 PIMC</strong>（8/16/32段刈り込み・上位4候補・margin 2 SE、M4b 対 Bronze×3 で 49.9%、固定リーグ v1 M5-2 基準値 45.73% [43.72, 47.69]）。終盤目的関数切替（M9）は不採用。
                                    </p>
                                    <p>
                                        <strong>統計手続き：</strong>介入実験は対象1席のみ介入・4席巡回・配牌単位の対応差（paired Student-t＋配牌ブートストラップ 95% CI＋Holm 5% 補正）。Step 3 は開発帯・独立確認帯（計1,000配牌）・強方策再検証帯（512配牌）を完全分離して実施。
                                    </p>
                                    <p>
                                        <strong>グローリー（r4）基準構成：</strong>Garnet（<code>home-r3-ft-s1:800</code>）＋ 64世界 PIMC。Rule #1 は 2,000局抽出 → 240局面直接分岐 → 未使用 400配牌（1,600席）で3段階実証。
                                    </p>
                                </div>
                            </details>
                        </div>
                    </div>
                </section>
            </main>

            <footer className="g-footer">
                <div className="g-footer-inner">
                    <span>ナショナルエコノミー AI 実証攻略ガイド（m1 / r4）</span>
                    <a href={assetUrl('')}>ゲーム本編へ戻る →</a>
                </div>
            </footer>

            {/* カード拡大モーダル */}
            {activeCard && (
                <div
                    className="g-modal-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${activeCard.name}の詳細`}
                    onClick={() => setActiveCard(null)}
                >
                    <div className="g-modal-box" onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="g-modal-close" onClick={() => setActiveCard(null)} aria-label="閉じる">
                            ×
                        </button>
                        <img src={assetUrl(activeCard.imagePath)} alt={activeCard.name} className="g-modal-img" />
                        <div className="g-modal-info">
                            <div className="g-card-badges">
                                <span className={`g-badge g-badge--${activeCard.tier}`}>{EVIDENCE_META[activeCard.tier].label}</span>
                                {activeCard.provisionalTag && <span className="g-prov-pill">{activeCard.provisionalTag}</span>}
                            </div>
                            <h3>{activeCard.name}</h3>
                            <p className="g-modal-sub">
                                {activeCard.costLabel} / {activeCard.vpLabel} ・ {activeCard.tags.join(' / ')}
                            </p>
                            <p className="g-card-effect">{activeCard.effectText}</p>
                            <div className="g-card-metric">{activeCard.keyMetric}</div>
                            <p className="g-card-insight">{activeCard.aiInsight}</p>
                            <p className="g-card-tip">
                                <strong>実戦メモ：</strong>
                                {activeCard.playTip}
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function RuleCard({ rule }: { rule: StrategyRule }) {
    const meta = EVIDENCE_META[rule.tier];
    return (
        <article className={`g-rule-card g-rule-card--${rule.tier}`}>
            <div className="g-rule-top">
                <span className={`g-badge g-badge--${rule.tier}`}>{meta.label}</span>
                {rule.provisionalTag && <span className="g-prov-pill">{rule.provisionalTag}</span>}
            </div>
            <h4 className="g-rule-title">{rule.title}</h4>
            <div className="g-rule-stat">{rule.headlineStat}</div>
            <p className="g-rule-action">{rule.actionSummary}</p>
            <p className="g-rule-detail">{rule.detail}</p>
            {rule.caution && <div className="g-rule-caution">{rule.caution}</div>}
            <div className="g-rule-evidence">{rule.evidenceNote}</div>
        </article>
    );
}
