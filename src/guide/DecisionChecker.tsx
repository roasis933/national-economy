import { useState } from 'react';
import { EVIDENCE_META, type EvidenceTier, type GuideEdition } from './data';

type RoundBand = 'r12' | 'r3' | 'r45' | 'r6' | 'r78' | 'r9';
type WorkersLeft = '3+' | '2' | '1';
type WageStatus = 'ok' | 'short1_5' | 'short6_11' | 'short12+';

interface AdviceItem {
    tier: EvidenceTier;
    provisionalTag?: string;
    title: string;
    body: string;
}

const ROUND_LABELS: Record<RoundBand, string> = {
    r12: 'R1〜2（序盤）',
    r3: 'R3（分岐点）',
    r45: 'R4〜5（中盤・高校）',
    r6: 'R6（増員打切）',
    r78: 'R7〜8（終盤）',
    r9: 'R9（最終R）',
};

const WAGE_LABELS: Record<WageStatus, string> = {
    ok: '賃金足りている（充足）',
    short1_5: '不足 $1〜5',
    short6_11: '不足 $6〜11',
    'short12+': '不足 $12以上',
};

// M8-0 実測売却率（Search / CPU）
const SELL_STATS: Record<WageStatus, Record<WorkersLeft, { search: number; cpu: number }>> = {
    ok: { '3+': { search: 6.9, cpu: 1.0 }, '2': { search: 16.1, cpu: 3.4 }, '1': { search: 19.4, cpu: 5.6 } },
    short1_5: { '3+': { search: 12.4, cpu: 53.9 }, '2': { search: 33.4, cpu: 38.2 }, '1': { search: 36.8, cpu: 32.9 } },
    short6_11: { '3+': { search: 15.3, cpu: 46.2 }, '2': { search: 30.0, cpu: 32.2 }, '1': { search: 38.7, cpu: 46.8 } },
    'short12+': { '3+': { search: 16.9, cpu: 53.2 }, '2': { search: 24.9, cpu: 38.7 }, '1': { search: 31.3, cpu: 34.4 } },
};

export function DecisionChecker({ edition }: { edition: GuideEdition }) {
    // メセナ用状態
    const [roundBand, setRoundBand] = useState<RoundBand>('r45');
    const [wl, setWl] = useState<WorkersLeft>('2');
    const [wage, setWage] = useState<WageStatus>('ok');
    const [totalW2, setTotalW2] = useState(false);
    const [hand5Plus, setHand5Plus] = useState(true);
    const [canAmusement, setCanAmusement] = useState(false);
    const [alreadySp, setAlreadySp] = useState(false);

    // グローリー用状態
    const [gCash20, setGCash20] = useState(true);
    const [gHasDoll, setGHasDoll] = useState(false);
    const [gHasBuildTarget, setGHasBuildTarget] = useState(false);

    if (edition === 'glory') {
        const items: AdviceItem[] = [];
        const warnings: AdviceItem[] = [];

        if (gCash20) {
            items.push({
                tier: 'beginner',
                provisionalTag: '給料未照合',
                title: gHasBuildTarget
                    ? '$20以上換金と主力建設の天秤（強方策は40%で非換金）'
                    : '劇場($20)・百貨店($24)・万博($30)の換金を最優先候補に',
                body: gHasBuildTarget
                    ? '単純CPUでは $20+ 優先が +4.5pt（給料日売却 −30.6pt）と強力ですが、Garnet へ無条件強制すると −2.6pt 悪化します。今すぐ建てるべき主力建物（機械人形・高効率資産等）があるなら建設を優先検討してください。'
                    : '未使用400配牌で単純CPU +4.5pt [+3.3, +5.8]、給料日売却率 −30.6pt が実証された Rule #1 の該当局面です。手札に即建設したい主力札がないなら有力なデフォルト手になります。',
            });
        } else {
            warnings.push({
                tier: 'refuted',
                provisionalTag: '給料未照合',
                title: '罠：$18以下の換金を一律禁止してはいけない（−7.0〜−12.4pt）',
                body: '1手分岐では非換金寄りでも、通局で $18以下換金を封じると資金繰りが詰まり負債が激増して崩壊します。賃金に困っているなら露店・市場・スーパーも柔軟に使ってください。',
            });
        }

        if (gHasDoll) {
            warnings.push({
                tier: 'refuted',
                provisionalTag: '給料未照合',
                title: '浄火の神殿（+30）への未練は完全に断つ（固執で −10.8pt）',
                body: '機械人形は売却不可カードです。R5開始時に人形あり席での神殿ルート固執は −10.8pt [−13.9, −7.8]（他売却不可制限だけで −7.3pt、2体目人形制限 −2.1pt）。記念碑・象牙の塔・2体目人形を迷わず建てましょう。',
            });
        } else {
            items.push({
                tier: 'causal',
                provisionalTag: '給料未照合',
                title: '人形なしでも他の売却不可（記念碑・象牙の塔）を無理に縛らない',
                body: 'R5開始時に人形なし席でも、他売却不可制限は −1.2pt [−2.6, +0.1]（得点 −2.16）の機会費用を生みます。神殿強制単体は +0.4pt に留まるため、良い売却不可札が来たら自然に建てて構いません。',
            });
        }

        return (
            <div className="g-checker">
                <div className="g-checker-controls">
                    <div className="g-checker-group">
                        <span className="g-checker-label">盤面の公開条件（グローリー r4）</span>
                        <div className="g-pill-row">
                            <button type="button" className={`g-pill ${gCash20 ? 'is-active' : ''}`} onClick={() => setGCash20(!gCash20)}>
                                {gCash20 ? '✓ ' : ''}$20以上換金が合法（劇場/百貨店/万博）
                            </button>
                            <button type="button" className={`g-pill ${gHasBuildTarget ? 'is-active' : ''}`} onClick={() => setGHasBuildTarget(!gHasBuildTarget)}>
                                {gHasBuildTarget ? '✓ ' : ''}手札に今すぐ建てたい主力札あり
                            </button>
                            <button type="button" className={`g-pill ${gHasDoll ? 'is-active' : ''}`} onClick={() => setGHasDoll(!gHasDoll)}>
                                {gHasDoll ? '✓ ' : ''}機械人形を所有済み
                            </button>
                        </div>
                    </div>
                </div>

                <div className="g-checker-output">
                    {warnings.map((w, i) => (
                        <AdviceCard key={`w-${i}`} item={w} isTrap />
                    ))}
                    {items.map((it, i) => (
                        <AdviceCard key={`i-${i}`} item={it} />
                    ))}
                </div>
            </div>
        );
    }

    // ---------------- メセナ (m1) 判定ロジック ----------------
    const advices: AdviceItem[] = [];
    const traps: AdviceItem[] = [];
    const sellStat = SELL_STATS[wage][wl];

    // 1. ラウンド別の雇用・行動セオリー
    if (roundBand === 'r6' || roundBand === 'r78' || roundBand === 'r9') {
        advices.push({
            tier: 'causal',
            title: 'R6以降：雇用（学校・高校・大学）は打ち切る',
            body: '初心者基準で +4.35pt（Holm p<0.001、負債減）、強方策（Copper/Bronze）でも +0.05pt と有意な悪化は検出されずほぼ中立。大学は最強AIも選択率 0.0%。ワーカーは建設・ドロー・換金へ回しましょう。',
        });
    } else if (roundBand === 'r12') {
        advices.push({
            tier: 'observed',
            title: totalW2
                ? 'R1〜2・現在2人：学校での増員が最有力（R2は最強AI 99.2%）'
                : '序盤は鉱山等で手札の質を上げ、建設機会を保ちつつ中盤へ繋ぐ',
            body: totalW2
                ? 'R1_W2 は 100%、R2_W2 は 99.2%（CPU 46.9%）で最強AIが増員します。ただし弱い建物をR1から焦って連打せず、鉱山（R1ドロー率 40.0%）で主力候補を探すのも効果的です。'
                : '最強AIはR1の建設率を 24.3%（CPU 70.5%）に抑え、鉱山で良質な建物を引きにいきます。ただし R1〜3 の建設禁止は −18.0pt のため、強い建物は序盤でも建設します。',
        });
    } else if (roundBand === 'r3') {
        if (totalW2) {
            traps.push({
                tier: 'refuted',
                title: '注意：「R3見送り→R4〜5高校ジャンプ」の機械的狙いは不発',
                body: '最強AIは R3_W2 で学校を見送ることが多い（19.0%）ですが、Step 3 の 2×2 介入で機械的に真似すると負債 +0.93〜+1.04枚急増で不発（相互作用 +0.44pt n.s.）。市場・研究所等の強い代替手と資金計画があるときだけ見送りましょう。',
            });
        } else {
            advices.push({
                tier: 'observed',
                title: 'R3は局面格差が大きい分岐点（大差局面率 60.8%）',
                body: 'M6-1a で R3 は候補間の利得差が急増する要所。R3_W3 の雇用率は最強AI 45.8%（CPU 34.5%）ですが、賃金$3×人数を見据えて手札・資金のバランスを取ります。',
            });
        }
    } else if (roundBand === 'r45') {
        advices.push({
            tier: 'causal',
            title: '中盤（R4〜5）：建設の選択肢を絶やさず、主力職場を回す',
            body: 'R4〜6 の建設禁止は −19.1pt（ただし無条件強制も −16.2pt）。最強AIは R4〜6 で建設率を 14.3% → 16.9% → 20.4% と伸ばします。学校と高校が両方空いていて賃金が払えるなら高校が圧倒的優先（R4_W2 で 88% vs 0%）。',
        });
    }

    // 2. R9 最終ワーカー採石場の罠
    if (roundBand === 'r9' && wl === '1') {
        traps.push({
            tier: 'refuted',
            title: '大罠警告：R9 最終ワーカーでの安易な「採石場」は −10.6pt',
            body: 'M8-1 で R9 最終手の採石場強制は −10.6pt [−11.8, −9.6]（R7〜8 強制 −2.8pt より −7.9pt 大損）。次ラウンドが存在しないため、明確な同点タイブレーク勝負以外は建設・高単価換金・VP獲得を優先してください。',
        });
    } else if (roundBand === 'r78' && wl === '1') {
        traps.push({
            tier: 'refuted',
            title: '注意：終盤最終手の採石場一律推奨は棄却（禁止 0.0pt / 強制 −2.8pt）',
            body: 'R7〜8 の残り1人で機械的に採石場を選ぶと −2.8pt 悪化。次R先手の価値と今の得点行動を冷静に比較してください。',
        });
    }

    // 3. 既に先手 & wl>=2 の採石場
    if (alreadySp && roundBand !== 'r9' && (wl === '2' || wl === '3+')) {
        advices.push({
            tier: 'causal',
            title: '既に先手でも「採石場」を頭ごなしに除外しない（副次 −0.81pt）',
            body: 'M8-2 副次B（Bronze）で、R1〜8・既に先手・残り2人以上の採石場禁止は −0.81pt（Holm p=0.020、主検証 Copper は −0.49pt n.s.）。先手防衛や1枚ドローが刺さる局面は残ります。',
        });
    }

    // 4. 資金繰り・売却判断
    if (wage === 'ok') {
        if (wl === '2' || wl === '3+') {
            advices.push({
                tier: 'causal',
                title: '賃金充足・残り2人以上でも公共売却を一律除外しない（禁止 −1.56pt）',
                body: 'M8-2 主検証（Copper, 1,024配牌）で、この条件の公共売却禁止は −1.56pt [−2.47, −0.63]（Holm p=0.008）。手札整理や翌R資金、終盤現金VP化として有効な場面を潰さないこと。',
            });
        }
        if (canAmusement) {
            advices.push({
                tier: 'observed',
                title: '「遊園地」が使えるなら公共売却より遊園地を優先（回避率 97〜100%）',
                body: '最強AIは遊園地（2枚→$25）が合法なとき、97〜100% で公共売却を避けて遊園地を選びます（m6 同一局面差 −0.217）。',
            });
        } else if ((wl === '1' || wl === '2') && (hand5Plus || roundBand === 'r78' || roundBand === 'r9')) {
            advices.push({
                tier: 'beginner',
                title: '【初心者向け補助】余剰手札の高単価換金（Web CPU +7〜+10pt / 強方策では逆転注意）',
                body:
                    roundBand === 'r9'
                        ? 'R9 は次ラウンドがないため現金＝そのまま勝利点。最強AIも R9 や万博($30)では換金優位（m6 +0.043〜+0.079）へ転じます。'
                        : '初心者基準では「充足・残り2人以下・手札5+で$12+換金」または「R7〜9で$18+換金」が大きく効きますが、強方策では一律強制で −1.95〜−7.23pt 悪化。特に $12（市場）止まり・R4〜6の建設可能局面は最強AIの 73〜80% が建設・雇用を優先します。',
            });
        }
    } else if (wage === 'short6_11' || wage === 'short12+') {
        traps.push({
            tier: 'refuted',
            title: '大罠警告：不足 $6以上でも機械的な売却強制は −18.8pt（平均 −30.7点）',
            body:
                wl === '3+'
                    ? `残り3人以上の段階では最強AIの売却率はわずか ${sellStat.search.toFixed(1)}%（CPUは ${sellStat.cpu.toFixed(1)}%）。まずドロー・建設・主力職場を踏み、残り1〜2手で調整するのが強AIのリズムです。`
                    : '不足6+での売却強制（−18.8pt）も売却禁止（−7.9pt）も大損。家計残高と手札の質を見て、本当に今売るべきか・1手待って高単価で売るかを判断します。',
        });
    } else if (wage === 'short1_5' && wl === '3+') {
        advices.push({
            tier: 'observed',
            title: '不足 $1〜5 かつ残り3人以上：慌てて初手で売らない（最強AI 12.4% vs CPU 53.9%）',
            body: '最強AIと弱いCPUで売却率の差が最も大きい帯（−41.5pt）。まだ3手以上あるため、共有枠の先取りやドロー・建設を優先する余裕があります（※完全禁止は負債増で却下）。',
        });
    }

    // 5. R9 醸造所空打ち注意
    if (roundBand === 'r9') {
        advices.push({
            tier: 'observed',
            provisionalTag: '暫定 T2b',
            title: 'R9 注意：醸造所は次ラウンドがないため消費財が加算されない',
            body: 'm1 の暫定裁定 T2b により、R9 に醸造所へ配置しても次ラウンド開始時が存在しないため手札に加わりません。終盤のR9は建設禁止損も −21.9pt と最大なので、手札を確実に得点化しましょう。',
        });
    }

    return (
        <div className="g-checker">
            <div className="g-checker-controls">
                <div className="g-checker-group">
                    <span className="g-checker-label">1. 現在のラウンド</span>
                    <div className="g-pill-row">
                        {(Object.keys(ROUND_LABELS) as RoundBand[]).map((k) => (
                            <button
                                key={k}
                                type="button"
                                className={`g-pill ${roundBand === k ? 'is-active' : ''}`}
                                onClick={() => setRoundBand(k)}
                            >
                                {ROUND_LABELS[k]}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="g-checker-two">
                    <div className="g-checker-group">
                        <span className="g-checker-label">2. 自分の残りワーカー数</span>
                        <div className="g-pill-row">
                            {(['3+', '2', '1'] as WorkersLeft[]).map((k) => (
                                <button
                                    key={k}
                                    type="button"
                                    className={`g-pill ${wl === k ? 'is-active' : ''}`}
                                    onClick={() => setWl(k)}
                                >
                                    {k === '3+' ? '3人以上' : k === '2' ? '2人' : '1人（最終手）'}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="g-checker-group">
                        <span className="g-checker-label">3. 当ラウンドの賃金状況</span>
                        <div className="g-pill-row">
                            {(Object.keys(WAGE_LABELS) as WageStatus[]).map((k) => (
                                <button
                                    key={k}
                                    type="button"
                                    className={`g-pill ${wage === k ? 'is-active' : ''}`}
                                    onClick={() => setWage(k)}
                                >
                                    {WAGE_LABELS[k]}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="g-checker-group">
                    <span className="g-checker-label">4. 追加の公開状況（任意トグル）</span>
                    <div className="g-pill-row">
                        <button type="button" className={`g-pill g-pill--toggle ${totalW2 ? 'is-active' : ''}`} onClick={() => setTotalW2(!totalW2)}>
                            {totalW2 ? '✓ ' : ''}総ワーカー2人
                        </button>
                        <button type="button" className={`g-pill g-pill--toggle ${hand5Plus ? 'is-active' : ''}`} onClick={() => setHand5Plus(!hand5Plus)}>
                            {hand5Plus ? '✓ ' : ''}手札5枚以上
                        </button>
                        <button type="button" className={`g-pill g-pill--toggle ${canAmusement ? 'is-active' : ''}`} onClick={() => setCanAmusement(!canAmusement)}>
                            {canAmusement ? '✓ ' : ''}遊園地が合法
                        </button>
                        <button type="button" className={`g-pill g-pill--toggle ${alreadySp ? 'is-active' : ''}`} onClick={() => setAlreadySp(!alreadySp)}>
                            {alreadySp ? '✓ ' : ''}既に先手（SP）
                        </button>
                    </div>
                </div>
            </div>

            {/* 実測データサマリー */}
            <div className="g-checker-statbar">
                <div className="g-checker-stat">
                    <span className="g-checker-stat-k">この賃金・残りW帯での最強AI売却率</span>
                    <span className="g-checker-stat-v">{sellStat.search.toFixed(1)}%</span>
                </div>
                <div className="g-checker-stat">
                    <span className="g-checker-stat-k">同じ帯での弱いCPU売却率</span>
                    <span className="g-checker-stat-v g-checker-stat-v--muted">{sellStat.cpu.toFixed(1)}%</span>
                </div>
                <div className="g-checker-stat">
                    <span className="g-checker-stat-k">R9/R8の探索改善幅（参考）</span>
                    <span className="g-checker-stat-v">
                        {roundBand === 'r9' ? '+0.46位/変更手' : roundBand === 'r78' ? '+0.37位/変更手' : roundBand === 'r12' ? 'R1最善-次善 0.47位' : '大差局面 55〜62%'}
                    </span>
                </div>
            </div>

            <div className="g-checker-output">
                {traps.map((t, i) => (
                    <AdviceCard key={`t-${i}`} item={t} isTrap />
                ))}
                {advices.map((a, i) => (
                    <AdviceCard key={`a-${i}`} item={a} />
                ))}
            </div>
        </div>
    );
}

function AdviceCard({ item, isTrap = false }: { item: AdviceItem; isTrap?: boolean }) {
    const meta = EVIDENCE_META[item.tier];
    return (
        <div className={`g-advice-card ${isTrap ? 'g-advice-card--trap' : ''}`}>
            <div className="g-advice-head">
                <span className={`g-badge g-badge--${item.tier}`}>{meta.label}</span>
                {item.provisionalTag && <span className="g-prov-pill">{item.provisionalTag}</span>}
            </div>
            <h4 className="g-advice-title">{item.title}</h4>
            <p className="g-advice-body">{item.body}</p>
        </div>
    );
}
