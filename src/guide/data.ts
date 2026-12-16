// ============================================================
// src/guide/data.ts
// 正本出典:
//   - メセナ (m1): glory-rl/runs/home-analysis/m1/NOTES.md,
//                  step1-state-taxonomy.md, surplus-sell-divergence.md,
//                  docs/research-log.md (M4b, M5-1, M5-2, M8-0, M8-1, M8-2, M9),
//                  docs/mecenat-card-spec.json
//   - グローリー (r4): glory-rl/runs/home-analysis/r4/NOTES.md,
//                      docs/card-spec.json
// ※ メセナ (m1) と グローリー (r4) のデータ・モデル・seed帯は厳密に分離して管理
// ============================================================

export type GuideEdition = 'mecenat' | 'glory';

export type EvidenceTier = 'causal' | 'beginner' | 'refuted' | 'observed';

export interface EvidenceMeta {
    tier: EvidenceTier;
    label: string;
    shortLabel: string;
    description: string;
}

export const EVIDENCE_META: Record<EvidenceTier, EvidenceMeta> = {
    causal: {
        tier: 'causal',
        label: '因果検証済み',
        shortLabel: '因果検証',
        description: '同一配牌の介入実験で統計基準（Holm 補正 / 95% CI）を通過した因果効果。',
    },
    beginner: {
        tier: 'beginner',
        label: '初心者向け補助',
        shortLabel: '初心者補助',
        description: 'Web CPU（初〜中級基準）では大きく改善するが、強方策へ一律適用すると逆転・悪化する規則。',
    },
    refuted: {
        tier: 'refuted',
        label: '反証済み（やりがちな罠）',
        shortLabel: '反証・罠',
        description: '直感や観察では有望に見えたが、同一配牌の介入実験で悪化または不発と判明した行動。',
    },
    observed: {
        tier: 'observed',
        label: '観察・有力ヒント（未検証）',
        shortLabel: '観察・未検証',
        description: '最強AIの行動傾向・局面探索・終局相関に基づくヒント。因果効果とは断定しない。',
    },
};

export interface StrategyRule {
    id: string;
    edition: GuideEdition;
    kind: 'tenet' | 'trap';
    tier: EvidenceTier;
    secondaryTier?: EvidenceTier;
    provisionalTag?: string;
    title: string;
    headlineStat: string;
    actionSummary: string;
    detail: string;
    caution?: string;
    evidenceNote: string;
}

export interface SeatWinDatum {
    seatLabel: string;
    distance: number;
    initialMoney: number;
    plainWin: number;      // Bronze x4 (M5-1, 256配牌x4席)
    searchWin: number;     // Bronze+探索 x1 vs Bronze x3 (M5-1)
    gain: number;
    gainCi: [number, number];
    search64Win: number;   // M4b 64世界 (512配牌) 参考
}

export interface RoundActionDatum {
    round: number;
    buildSearch: number;
    buildCpu: number;
    sellSearch: number;
    sellCpu: number;
    drawBldSearch: number;
    drawBldCpu: number;
    hireSearch: number;
    hireCpu: number;
}

export interface HireScheduleDatum {
    state: string;
    label: string;
    n: number;
    search: number;
    cpu: number;
    diff: number;
    ci: [number, number];
    note?: string;
}

export interface SellRateDatum {
    band: string;
    wl3Search: number;
    wl3Cpu: number;
    wl2Search: number;
    wl2Cpu: number;
    wl1Search: number;
    wl1Cpu: number;
}

export interface ForestDatum {
    id: string;
    label: string;
    sublabel: string;
    tier: EvidenceTier;
    provisionalTag?: string;
    delta: number;             // 1位按分差 (pt)
    ciLow: number | null;
    ciHigh: number | null;
    pText: string;
    source: string;
}

export interface GuideCardEntry {
    id: string;
    edition: GuideEdition;
    name: string;
    category: 'core_causal' | 'high_impact' | 'public_workplace';
    tier: EvidenceTier;
    provisionalTag?: string;
    imagePath: string; // public/ からの相対パス
    costLabel: string;
    vpLabel: string;
    tags: string[];
    effectText: string;
    keyMetric: string;
    aiInsight: string;
    playTip: string;
}

export interface ProvisionalRuling {
    code: string;
    title: string;
    detail: string;
}

// ------------------------------------------------------------
// アセット URL 解決（Vite BASE_URL `/national-economy/` 対応）
// ------------------------------------------------------------
export function assetUrl(relativePath: string): string {
    const base = import.meta.env.BASE_URL || '/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    const clean = relativePath.replace(/^\/+/, '');
    return `${normalizedBase}${clean}`;
}

// ============================================================
// 1. メセナ (m1) 勝つための鉄則 & やりがちな罠
// ============================================================
export const MECENAT_RULES: StrategyRule[] = [
    {
        id: 'm-r69-nohire',
        edition: 'mecenat',
        kind: 'tenet',
        tier: 'causal',
        provisionalTag: '公開盤面のみ',
        title: 'R6以降の雇用は打ち切る（大学・専門学校を追わない）',
        headlineStat: '初心者基準 +4.35pt / 強方策ではほぼ中立',
        actionSummary: '第6ラウンドに入ったら、学校・高校・大学での増員を止め、建設・ドロー・換金にワーカーを集中させる。',
        detail:
            'R6以降の増員は残りラウンド数が少なく、賃金負担（R6-7は$4、R8-9は$5）に対して投資回収が間に合いにくい。最強AIも「大学」は全12,651合法局面で選択率 0.0%、R6のW3/W4雇用率も 1.9% / 0.6% まで落ち込む。',
        caution:
            '【正確な適用範囲】初心者基準（Web CPU）で +4.35pt（未使用確認2帯とも Holm p<0.001、負債 −0.17〜−0.19枚）。一方、強方策では Copper +0.05pt [−0.39, +0.49]・Bronze +0.05pt [−0.15, +0.24]（変更 0.05〜0.08回/局）であり、有意な悪化は検出されずほぼ中立（非劣性の証明ではない）。',
        evidenceNote: 'Step 3 独立確認1(512配牌) +4.35pt [+3.22, +5.57] / 確認2(488配牌) +4.35pt [+3.07, +5.69] / 強方策再検証(512配牌)',
    },
    {
        id: 'm-build-all-rounds',
        edition: 'mecenat',
        kind: 'tenet',
        tier: 'causal',
        title: '建設機会は序盤・中盤・終盤すべてで手放さない',
        headlineStat: '時期別禁止損 −18.0pt 〜 −21.9pt',
        actionSummary: '「序盤は建てない」「終盤は現金だけ」と決めつけず、R1〜R9を通して建設できる手札と手番を維持する。',
        detail:
            '建設禁止の介入実験では R1〜3 で −18.0pt、R4〜6 で −19.1pt、R7〜9 で −21.9pt と全期間で致命的な損失が出た。直接比較でも終盤（R7〜9）の建設損失が中盤より +2.7pt 有意に大きい（Holm p<0.001）。',
        caution:
            '逆に R4〜6 の無条件建設強制も −16.2pt [−17.4, −15.1] と大悪化する。建設そのものを機械的に連打するのではなく、「建てられる選択肢を保ち、好機を逃さない」ことが本質。',
        evidenceNote: 'M8-1（Bronze, 512配牌×4席, Holm p<0.001）: R1-3 [−19.0, −16.9] / R4-6 [−20.1, −18.2] / R7-9 [−22.6, −21.1]',
    },
    {
        id: 'm-surplus-sell-noban',
        edition: 'mecenat',
        kind: 'tenet',
        tier: 'causal',
        title: '賃金が足りていても「公共売却」を一律に選択肢から消さない',
        headlineStat: '充足時・残り2人以上で禁止 → −1.56pt',
        actionSummary: '当ラウンドの賃金が確保できていても、残りワーカー2人以上の局面で市場・スーパー等の換金を頭ごなしに除外しない。',
        detail:
            '手札整理（上限5枚への調整）、翌ラウンドの賃金先行確保、終盤の現金VP化として公共売却が最善になる局面が確実に存在する。最強AIも賃金充足時に 14.2%（残り1人時は 19.4%）で売却を選んでいる。',
        caution:
            '【解釈上の注意】「賃金充足（shortfall <= 0）かつ残りワーカー2人以上」で公共売却を禁止したときの悪化（代替行動：Copper が残りの合法手へフォールバック）であり、売却を積極的に推奨する根拠ではない。',
        evidenceNote: 'M8-2 主検証（Copper同士, 1,024配牌×4席）: −1.56pt [−2.47, −0.63], Holm p=0.008, 得点 −1.57',
    },
    {
        id: 'm-quarry-sp-noban',
        edition: 'mecenat',
        kind: 'tenet',
        tier: 'causal',
        title: '既に先手（スタートプレイヤー）でも採石場を完全除外しない',
        headlineStat: 'R1〜8・既先手・残り2人以上で禁止 → −0.81pt（副次）',
        actionSummary: 'R1〜8 で自分が既にスタートプレイヤーかつ残りワーカー2人以上のときも、先手防衛や1枚ドローの手段として採石場を残す。',
        detail:
            'メセナは開始席の有利が非常に大きい（1番手 34.8% vs 2番手 15.6%）。既に先手でも相手に奪われない防衛や手札補充を兼ねて採石場が有効に働く局面がある。',
        caution:
            '【主検証・副次検証の区別】副次B（Bronze同士, 1,024配牌）で −0.81pt（Holm p=0.020）の悪化を検出。主検証（Copper同士）では −0.49pt [−1.10, +0.15] で非有意。積極的推奨の根拠ではない。',
        evidenceNote: 'M8-2 副次B（Bronze同士, 1,024配牌）: −0.81pt, Holm p=0.020（主検証 Copper は −0.49pt n.s.）',
    },
    {
        id: 'm-beginner-surplus-sell',
        edition: 'mecenat',
        kind: 'tenet',
        tier: 'beginner',
        title: '【初〜中級者向け】賃金充足＆残り2手以下で余剰手札を高単価換金する',
        headlineStat: 'Web CPU 最大 +14.70pt / 強方策では −1.95〜−7.23pt 逆転',
        actionSummary: 'まず勝ち越しを目指す段階では、「賃金充足・残り2人以下・手札5枚以上なら $12+ 換金（または R7〜9 で $18+ 換金）」＋「R6以降雇用打ち切り」の2本柱が極めて強力。',
        detail:
            'Web CPU にこの2規則を同時適用すると、勝率が 25.0% → 38.1%（+13.06pt, 公開盤面のみ）／39.7%（+14.70pt, 手札枚数込み）へ跳ね上がり、未払い負債も −0.55〜−1.59枚減少した。',
        caution:
            '【上級者への重大注意】強方策（Copper / Bronze）へ一律強制すると −1.95pt〜−7.23pt（Holm p<0.001）悪化する。最強AIは①「遊園地」が使えるとき（回避97〜100%）、②最高換金が $12 止まりのとき（回避79.6%）、③R4〜6や残り2手で建設・雇用できるとき（回避73〜77%）、④R7〜8より R9/$30万博を優先、の4条件で公共換金を避けている（観察・探索）。',
        evidenceNote: 'Step 3 確認2(488配牌) Web CPU: 複合 +13.06pt [+11.37, +14.86] / +14.70pt [+12.81, +16.60] vs Bronze再検証 −1.95 / −7.23pt',
    },
    {
        id: 'm-early-mid-reversal',
        edition: 'mecenat',
        kind: 'tenet',
        tier: 'observed',
        title: '序盤（R1〜3）は鉱山で質を上げ、中盤（R4〜6）から建設を加速する',
        headlineStat: 'R1建設率：最強AI 24.3% vs 弱いCPU 70.5%',
        actionSummary: 'R1から手札を空にして弱い建物を連打せず、鉱山（建物ドロー 40.0%）や R2雇用（99.2%）で基盤を作り、R4〜6 に建設率を伸ばす。',
        detail:
            'R1〜3 で弱いCPUが建設を選んだ 3,072局面のうち、最強AIが建設に同意したのは 37.7% のみ（残りは鉱山 33.5%・採石場 10.8%・売却 9.0%・学校 5.6%）。結果として R4〜6 で CPU は建設 6.7〜8.6% に失速して売却（31.7%）に追われる一方、最強AIは 14.3% → 16.9% → 20.4% と建設を伸ばす。',
        caution: '観察に基づく構造差であり、序盤の建設を一律に抑えると −18.0pt で大損するため、手札の強い建物は序盤でも躊躇なく建てる。',
        evidenceNote: 'Step 1 / M8-0（256配牌・28,628決定局面, 64世界探索 vs Web CPU）',
    },
    {
        id: 'm-shrine-vs-carpenter',
        edition: 'mecenat',
        kind: 'tenet',
        tier: 'observed',
        title: '限定例外手：「自分の宮大工」より「公共の大工」を先に踏む共有枠戦術',
        headlineStat: '探索覆し平均 +0.93位（残り2+手）/ +0.54位（残り1手）',
        actionSummary: '自分の宮大工が残っていても、残り2手以上で共有の「大工」を先取りして宮大工を温存する、あるいは終盤残り1手で相手の建設枠をカットする局面がある。',
        detail:
            '64世界探索が Bronze の手を覆した例外局面のうち、「自分:宮大工 → 公共:大工」は残り2手以上（n=8）で平均 reGain +0.619（+0.928位）、残り1手（n=5、主にR8〜9）で +0.360（+0.541位）と突出した改善を示した。',
        caution:
            '【一般化厳禁】両方合法な残り2手以上の全局面（1,739局面）で最強AIが公共:大工を選んだのはわずか 0.5%（宮大工 17.9%）。基本は宮大工（+VP1）が圧倒的に強く、共有枠の先取り・カットが刺さる限定場面のみの応用手。',
        evidenceNote: 'Step 1 / M6-1a（独立128世界再評価 reGain）＋ M8-0 両方合法局面集計',
    },
    // ---------------- やりがちな罠（反証済み） ----------------
    {
        id: 'm-trap-shortfall-sell',
        edition: 'mecenat',
        kind: 'trap',
        tier: 'refuted',
        title: '罠①：「賃金が $6以上足りないから機械的に売る」',
        headlineStat: '介入結果 −18.8pt（平均得点 −30.7点）',
        actionSummary: '不足額が大きいからといって、残りワーカーが多いうちから機械的に売却職場へ飛びつかない。',
        detail:
            '不足6+での売却強制は −18.8pt [−19.7, −17.7]（平均順位 +0.84 悪化）と壊滅的。最強AIは不足6〜11でも残り3人以上の段階では売却率 15.3%（CPU 46.2%）、不足12+でも 16.9%（CPU 53.2%）に抑え、まずドローや建設を優先して残り1〜2手で帳尻を合わせる。',
        caution:
            '一方、不足6+での売却「禁止」も −7.9pt [−9.3, −6.4] 悪化し、不足時 wl>=3 の売却完全禁止も負債 +4.50枚急増のギャンブル化で却下された。早売り強制も完全禁止もNG。',
        evidenceNote: 'M8-1（Bronze, 512配牌, Holm p<0.001）＋ Step 3 開発帯 `m3_short_wl3_nosell` 却下',
    },
    {
        id: 'm-trap-r9-quarry',
        edition: 'mecenat',
        kind: 'trap',
        tier: 'refuted',
        title: '罠②：「R9の最終ワーカーはとりあえず採石場（先手取り）」',
        headlineStat: 'R9最終手強制 −10.6pt（R7〜9全体強制 −12.8pt）',
        actionSummary: '終盤・特に最終第9ラウンドの最後の1手で、明確なタイブレーク勝負でもないのに安易に採石場を踏まない。',
        detail:
            '行動観察（M8-0）では「終盤残り1人で採石場」が有望候補に見えたが、因果介入（M8-1）で一律推奨は完全棄却された。終盤 wl1 の採石場禁止は −0.1pt [−0.7, +0.5]（n.s.）で影響ゼロ、逆に強制は −12.8pt、次ラウンドのない R9 強制は −10.6pt [−11.8, −9.6] の大損。',
        caution: 'R7〜8 強制（−2.8pt）との直接比較でも R9 強制は −7.9pt 有意に悪化（Holm p<0.001）。R9 の採石場は同点タイブレーク＋1枚ドローのみ。',
        evidenceNote: 'M8-1 主検証・副次検証（Bronze, 512配牌, Holm p<0.001）',
    },
    {
        id: 'm-trap-r3-hs-jump',
        edition: 'mecenat',
        kind: 'trap',
        tier: 'refuted',
        title: '罠③：「R3学校を見送って R4〜5高等学校で一気に4人ジャンプ」',
        headlineStat: '2×2 相互作用 +0.44pt（n.s.・負債 +0.93〜+1.04枚）',
        actionSummary: '資金と展開の裏付けなしに、形だけ「R3見送り→R4〜5高校」を機械的に狙わない。',
        detail:
            '最強AIは R3_W2 の学校選択率が 19.0%（CPU 70.5%）で、見送った席の 78.7% が R4〜5 で高校に到達する。しかし Step 3 の 2×2 介入実験では、R4〜5 高校強制が −0.68pt（負債 +0.93枚急増）、R3見送り×R4〜5高校の複合も −0.05pt（負債 +1.04枚）、相互作用 +0.44pt [−0.54, +1.42]（Holm p=0.77）と完全不発だった。',
        caution: '強いAIが高校を活かせるのは「代替行動（市場・研究所等）と資金繰りが噛み合った結果」であり、ジャンプ自体を強制しても賃金増に押し潰される。',
        evidenceNote: 'Step 3 開発帯（Web CPU, 512配牌）`m1_r45w2_hs`, `m1_r3skip_r45hs`, W3置換 +0.05pt (n.s.)',
    },
    {
        id: 'm-trap-surplus-ban',
        edition: 'mecenat',
        kind: 'trap',
        tier: 'refuted',
        title: '罠④：「賃金が足りているなら公共売却は無駄なので一律禁止」',
        headlineStat: '禁止介入 −1.56pt（Holm p=0.008）',
        actionSummary: '「賃金が足りている＝売却は損」と思い込んで、手札過多や高単価換金（スーパー・百貨店・万博）の好機を捨てない。',
        detail:
            'M8-2 主検証（1,024配牌）で、賃金充足（shortfall <= 0）かつ残りワーカー2人以上で公共売却を禁止すると −1.56pt [−2.47, −0.63] の明確な悪化が確認された。',
        evidenceNote: 'M8-2 主検証（Copper同士, 1,024配牌, Holm p=0.008, 改善149配牌 vs 悪化217配牌）',
    },
];

// ============================================================
// 2. グローリー (r4) 勝つための鉄則 & やりがちな罠
// ============================================================
export const GLORY_RULES: StrategyRule[] = [
    {
        id: 'g-rule1-hi',
        edition: 'glory',
        kind: 'tenet',
        tier: 'beginner',
        provisionalTag: '暫定: 給料未照合',
        title: '【初〜中級者向け】劇場($20)・百貨店($24)・万博($30)が使えるなら優先して取る',
        headlineStat: '単純CPU +4.5pt / 給料日売却率 −30.6pt（強方策では −2.6pt 逆転）',
        actionSummary: '公開情報だけで判断できる Rule #1。$20以上の高額換金が合法なら積極的に確保し、給料日の建物売却（−30.6pt減）を防ぐ。',
        detail:
            'グローリー r4 の3段階実証（特徴抽出→同局面分岐→未使用400配牌検証）で最初に実証された公開情報ルール。自然無作為100配牌での探索教師への損失重み一致率は 82.1%（平均1位率損失 2.00pt）。単純 CPU 卓では 25.0% → 29.5%（+4.5pt [+3.3, +5.8]）と明確に改善した。',
        caution:
            '【上級者への注意】強方策（Garnet）へ無条件強制すると 25.0% → 22.4%（−2.6pt [−3.8, −1.3]）悪化する。$20以上が合法でも探索教師の 40% は高価値建物の建設等を選ぶため、「今すぐ建てるべき主力札が手札にないときのデフォルト行動」として使うのが実戦的。',
        evidenceNote: 'r4 Rule #1 未使用検証帯（seed 96200000..96200399, 400配牌×4席, 単純CPU +4.5pt / Garnet −2.6pt）',
    },
    {
        id: 'g-temple-opportunistic',
        edition: 'glory',
        kind: 'tenet',
        tier: 'causal',
        provisionalTag: '暫定: 給料未照合',
        title: '「浄火の神殿（+30点）」狙いで他の売却不可（記念碑・象牙の塔・機械人形）を縛らない',
        headlineStat: '人形あり席での神殿固執 −10.8pt / 人形なし席でも −0.8pt（n.s.）',
        actionSummary: '神殿の条件（唯一の売却不可建物）を守るために、機械人形や記念碑・象牙の塔といった強力な売却不可建物を無理に避けない。',
        detail:
            'r4 の5条件分解実験（R5開始時点で層別）では、R5時点で人形なしの席でも3介入同時（人形制限＋他売却不可制限＋神殿強制）は −0.8pt [−2.6, +0.8]。損の主因は他の売却不可建物を封じる機会費用（−1.2pt [−2.6, +0.1], 得点 −2.16）。神殿強制単体は +0.4pt [−0.2, +1.0] の微プラスに留まる。',
        caution: '既に機械人形を持っている席（627席）で神殿条件に固執すると −10.8pt [−13.9, −7.8] と大崩壊する。',
        evidenceNote: 'r4 study-01 神殿5条件分解（Garnet 探索なし, seed 96100000..96100399, 400配牌×4席）',
    },
    {
        id: 'g-trap-rule1-both',
        edition: 'glory',
        kind: 'trap',
        tier: 'refuted',
        provisionalTag: '暫定: 給料未照合',
        title: '罠①：「$18以下の換金（露店・市場・スーパー等）を一律禁止する」',
        headlineStat: '単純CPU −7.0pt / Garnet −12.4pt（負債激増で崩壊）',
        actionSummary: '高額換金が強いからといって、$18以下の換金を機械的に縛ってはいけない。',
        detail:
            '1手単位の分岐比較では「$18以下は非換金」が平均 −6.9pt [−10.4, −3.7] と非換金寄りだが、通局で両側規則（$18以下一律禁止）を適用すると序中盤の資金繰りが断たれ、単純CPUは負債 1.41→8.45枚・売却率 79%→100% で −7.0pt [−8.9, −4.9]、Garnet でも −12.4pt [−13.9, −10.8]（負債 1.14→3.66枚）と崩壊した。',
        caution: '「1手単位の再現率が高い規則」をそのまま両側禁止にすると通局で破綻する典型例。片側（$20+優先）と両側（$18以下禁止）は厳密に区別する。',
        evidenceNote: 'r4 Rule #1 Step 3-B（未使用400配牌×4席）: 単純CPU [−8.9, −4.9] / Garnet [−13.9, −10.8]',
    },
    {
        id: 'g-trap-temple-with-doll',
        edition: 'glory',
        kind: 'trap',
        tier: 'refuted',
        provisionalTag: '暫定: 給料未照合',
        title: '罠②：機械人形を持っている状態で他の売却不可建物を制限・神殿へ寄せる',
        headlineStat: '他売却不可制限 −7.3pt / 3介入同時 −10.8pt',
        actionSummary: '機械人形は売却不可アイコンを持つ。既に人形を建てた後は、神殿ボーナスに未練を残さず記念碑・象牙の塔・2体目人形を伸び伸び建てる。',
        detail:
            'R5開始時に人形あり（627席）の介入では、2体目以降の人形制限で −2.1pt [−3.7, −0.5]、他売却不可制限だけで −7.3pt [−10.0, −4.5]、神殿強制単体でも −1.1pt [−1.9, −0.3]、3介入同時で −10.8pt [−13.9, −7.8] と全要素が明確に悪化した。',
        evidenceNote: 'r4 study-01 神殿5条件分解（人形あり 627席 / 364配牌, Garnet 探索なし）',
    },
];

// ============================================================
// 3. チャート用データ（すべて正本と完全一致）
// ============================================================

// メセナ席順勝率（M5-1: 256配牌×4席 + M4b: 64世界参考）
export const MECENAT_SEAT_DATA: SeatWinDatum[] = [
    { seatLabel: '1番手', distance: 0, initialMoney: 5, plainWin: 34.8, searchWin: 59.8, gain: 25.0, gainCi: [18.4, 32.0], search64Win: 65.6 },
    { seatLabel: '2番手', distance: 1, initialMoney: 6, plainWin: 15.6, searchWin: 34.4, gain: 18.8, gainCi: [12.5, 25.0], search64Win: 44.1 },
    { seatLabel: '3番手', distance: 2, initialMoney: 7, plainWin: 21.1, searchWin: 35.2, gain: 14.1, gainCi: [8.6, 20.3], search64Win: 40.4 },
    { seatLabel: '4番手', distance: 3, initialMoney: 8, plainWin: 28.5, searchWin: 47.3, gain: 18.8, gainCi: [12.9, 24.6], search64Win: 49.4 },
];

// メセナ ラウンド別行動選択率（M8-0: 256配牌・28,628決定局面, Search vs Web CPU）
export const MECENAT_ROUND_ACTIONS: RoundActionDatum[] = [
    { round: 1, buildSearch: 24.3, buildCpu: 70.5, sellSearch: 0.0, sellCpu: 0.0, drawBldSearch: 40.0, drawBldCpu: 2.4, hireSearch: 12.9, hireCpu: 12.9 },
    { round: 2, buildSearch: 19.4, buildCpu: 39.6, sellSearch: 18.6, sellCpu: 6.8, drawBldSearch: 17.9, drawBldCpu: 14.6, hireSearch: 11.3, hireCpu: 5.3 },
    { round: 3, buildSearch: 13.4, buildCpu: 31.9, sellSearch: 21.2, sellCpu: 9.4, drawBldSearch: 22.2, drawBldCpu: 7.3, hireSearch: 11.3, hireCpu: 19.5 },
    { round: 4, buildSearch: 14.3, buildCpu: 6.9, sellSearch: 16.1, sellCpu: 24.7, drawBldSearch: 21.4, drawBldCpu: 14.8, hireSearch: 18.7, hireCpu: 25.0 },
    { round: 5, buildSearch: 16.9, buildCpu: 8.6, sellSearch: 15.3, sellCpu: 29.9, drawBldSearch: 26.3, drawBldCpu: 15.3, hireSearch: 9.6, hireCpu: 6.1 },
    { round: 6, buildSearch: 20.4, buildCpu: 6.7, sellSearch: 13.2, sellCpu: 28.1, drawBldSearch: 30.7, drawBldCpu: 23.5, hireSearch: 1.0, hireCpu: 7.1 },
    { round: 7, buildSearch: 19.4, buildCpu: 18.2, sellSearch: 12.6, sellCpu: 21.5, drawBldSearch: 31.7, drawBldCpu: 30.9, hireSearch: 0.1, hireCpu: 0.2 },
    { round: 8, buildSearch: 19.9, buildCpu: 21.2, sellSearch: 10.4, sellCpu: 21.2, drawBldSearch: 32.1, drawBldCpu: 32.5, hireSearch: 0.1, hireCpu: 0.1 },
    { round: 9, buildSearch: 27.0, buildCpu: 24.8, sellSearch: 13.0, sellCpu: 16.2, drawBldSearch: 34.1, drawBldCpu: 41.2, hireSearch: 0.4, hireCpu: 0.0 },
];

// メセナ 雇用スケジュール比較（M8-0, 雇用合法時）
export const MECENAT_HIRE_SCHEDULE: HireScheduleDatum[] = [
    { state: 'R1_W2', label: 'R1・現在2人', n: 256, search: 100.0, cpu: 100.0, diff: 0.0, ci: [0.0, 0.0] },
    { state: 'R2_W2', label: 'R2・現在2人', n: 254, search: 99.2, cpu: 46.9, diff: 52.4, ci: [46.1, 58.6], note: '最強AIはほぼ確実に増員' },
    { state: 'R3_W2', label: 'R3・現在2人', n: 474, search: 19.0, cpu: 70.5, diff: -51.5, ci: [-56.9, -46.1], note: '見送り多いが強制ジャンプは不発' },
    { state: 'R3_W3', label: 'R3・現在3人', n: 406, search: 45.8, cpu: 34.5, diff: 11.3, ci: [5.3, 17.4] },
    { state: 'R4_W2', label: 'R4・現在2人', n: 548, search: 52.9, cpu: 84.1, diff: -31.2, ci: [-36.0, -26.5], note: '両方合法時は高校88% vs CPU学校79%' },
    { state: 'R5_W2', label: 'R5・現在2人', n: 216, search: 51.4, cpu: 8.8, diff: 42.6, ci: [34.7, 50.5] },
    { state: 'R6_W3', label: 'R6・現在3人', n: 742, search: 1.9, cpu: 10.4, diff: -8.5, ci: [-11.1, -5.9], note: 'R6以降は雇用打ち切り' },
    { state: 'R6_W4', label: 'R6・現在4人', n: 2341, search: 0.6, cpu: 8.3, diff: -7.6, ci: [-8.8, -6.5], note: '大学は全12,651合法局面で0.0%' },
];

// メセナ 残りワーカー×不足帯ごとの売却選択率（M8-0, 売却合法時）
export const MECENAT_SELL_BY_WL: SellRateDatum[] = [
    { band: '賃金充足 (<=0)', wl3Search: 6.9, wl3Cpu: 1.0, wl2Search: 16.1, wl2Cpu: 3.4, wl1Search: 19.4, wl1Cpu: 5.6 },
    { band: '不足 $1〜5', wl3Search: 12.4, wl3Cpu: 53.9, wl2Search: 33.4, wl2Cpu: 38.2, wl1Search: 36.8, wl1Cpu: 32.9 },
    { band: '不足 $6〜11', wl3Search: 15.3, wl3Cpu: 46.2, wl2Search: 30.0, wl2Cpu: 32.2, wl1Search: 38.7, wl1Cpu: 46.8 },
    { band: '不足 $12以上', wl3Search: 16.9, wl3Cpu: 53.2, wl2Search: 24.9, wl2Cpu: 38.7, wl1Search: 31.3, wl1Cpu: 34.4 },
];

// メセナ フォレストプロット（強方策：Bronze / Copper）
export const MECENAT_FOREST_STRONG: ForestDatum[] = [
    { id: 'r69-bronze', label: 'R6以降 雇用禁止（Bronze）', sublabel: '変更 0.05回/局・ほぼ中立', tier: 'causal', delta: 0.05, ciLow: -0.15, ciHigh: 0.24, pText: 'n.s.', source: 'Step 3 再検証' },
    { id: 'r69-copper', label: 'R6以降 雇用禁止（Copper）', sublabel: '変更 0.08回/局・ほぼ中立', tier: 'causal', delta: 0.05, ciLow: -0.39, ciHigh: 0.49, pText: 'n.s.', source: 'Step 3 再検証' },
    { id: 'q-r79-ban', label: '終盤 wl1 採石場禁止', sublabel: '禁止しても悪化なし', tier: 'refuted', delta: -0.10, ciLow: -0.70, ciHigh: 0.50, pText: 'p=0.73', source: 'M8-1 Bronze' },
    { id: 'q-sp-ban', label: 'R1-8・既先手・wl2+ 採石場禁止', sublabel: '副次B Bronze（主Copper −0.49 n.s.）', tier: 'causal', delta: -0.81, ciLow: null, ciHigh: null, pText: 'Holm p=0.020', source: 'M8-2 副次B' },
    { id: 'sell-unneeded', label: '賃金充足・wl2+ 公共売却禁止', sublabel: '主検証 Copper（一律禁止は損）', tier: 'causal', delta: -1.56, ciLow: -2.47, ciHigh: -0.63, pText: 'Holm p=0.008', source: 'M8-2 主検証' },
    { id: 'm3-r79-bronze', label: 'R7-9 充足 $18+ 換金強制', sublabel: '強方策では逆転悪化', tier: 'beginner', delta: -1.95, ciLow: -2.98, ciHigh: -0.93, pText: 'Holm p<0.001', source: 'Step 3 Bronze' },
    { id: 'petro-force', label: '石油コンビナート 無条件強制', sublabel: '強いが機械的強制は悪化', tier: 'causal', delta: -3.30, ciLow: -4.40, ciHigh: -2.20, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'fish-ban', label: '養殖場 配置禁止', sublabel: '主力4職場の1つ', tier: 'causal', delta: -7.00, ciLow: -8.40, ciHigh: -5.70, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'm3-h5-bronze', label: '充足 手札5+ $12+ 換金強制', sublabel: '強方策では大幅悪化', tier: 'beginner', delta: -7.23, ciLow: -8.50, ciHigh: -6.01, pText: 'Holm p<0.001', source: 'Step 3 Bronze' },
    { id: 'sell6-ban', label: '不足 $6+ 売却禁止', sublabel: '売却手段を断つと大損', tier: 'causal', delta: -7.90, ciLow: -9.30, ciHigh: -6.40, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'brew-ban', label: '醸造所 配置禁止', sublabel: '主力4職場', tier: 'causal', provisionalTag: '暫定 T2a/T2b', delta: -9.30, ciLow: -10.60, ciHigh: -8.10, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'garden-ban', label: '菜園 配置禁止', sublabel: '消費財2＋VP1の主力', tier: 'causal', delta: -9.70, ciLow: -10.90, ciHigh: -8.50, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'q-r9-force', label: 'R9 最終ワーカー 採石場強制', sublabel: '反証済み：R9強制は大罠', tier: 'refuted', delta: -10.60, ciLow: -11.80, ciHigh: -9.60, pText: 'Holm p<0.001', source: 'M8-1 副次' },
    { id: 'petro-ban', label: '石油コンビナート 配置禁止', sublabel: '4職場中最大の禁止損', tier: 'causal', delta: -12.10, ciLow: -13.20, ciHigh: -10.80, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'build46-force', label: 'R4〜6 建設 無条件強制', sublabel: '機械的な建設強制も大損', tier: 'refuted', delta: -16.20, ciLow: -17.40, ciHigh: -15.10, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'build13-ban', label: 'R1〜3 建設禁止', sublabel: '序盤建設の一律抑制は危険', tier: 'causal', delta: -18.00, ciLow: -19.00, ciHigh: -16.90, pText: 'Holm p<0.001', source: 'M8-1 副次' },
    { id: 'sell6-force', label: '不足 $6+ 売却強制', sublabel: '反証済み：早売り強制は大罠', tier: 'refuted', delta: -18.80, ciLow: -19.70, ciHigh: -17.70, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'build46-ban', label: 'R4〜6 建設禁止', sublabel: '中盤建設の喪失', tier: 'causal', delta: -19.10, ciLow: -20.10, ciHigh: -18.20, pText: 'Holm p<0.001', source: 'M8-1 Bronze' },
    { id: 'build79-ban', label: 'R7〜9 建設禁止', sublabel: '全期間中で最大の損失', tier: 'causal', delta: -21.90, ciLow: -22.60, ciHigh: -21.10, pText: 'Holm p<0.001', source: 'M8-1 副次' },
];

// メセナ フォレストプロット（初心者基準：Web CPU strategic）
export const MECENAT_FOREST_CPU: ForestDatum[] = [
    { id: 'pkg-hand', label: '複合：R6雇用禁止＋充足手札5+$12+換金', sublabel: '25.0% → 39.7% / 負債 −1.59枚', tier: 'beginner', delta: 14.70, ciLow: 12.81, ciHigh: 16.60, pText: 'Holm p<0.001', source: 'Step 3 確認2' },
    { id: 'pkg-board', label: '複合：R6雇用禁止＋R7-9充足$18+換金', sublabel: '25.0% → 38.1% / 公開盤面のみ', tier: 'beginner', delta: 13.06, ciLow: 11.37, ciHigh: 14.86, pText: 'Holm p<0.001', source: 'Step 3 確認2' },
    { id: 'm3-h5-cpu', label: '単体：充足・wl<=2・手札5+ $12+換金', sublabel: '確認1は +9.62pt（強方策では逆転）', tier: 'beginner', delta: 8.09, ciLow: 6.35, ciHigh: 9.84, pText: 'Holm p<0.001', source: 'Step 3 確認2' },
    { id: 'm3-r79-cpu', label: '単体：R7-9 充足・wl<=2 $18+換金', sublabel: '確認1は +7.76pt（強方策では逆転）', tier: 'beginner', delta: 7.22, ciLow: 5.79, ciHigh: 8.61, pText: 'Holm p<0.001', source: 'Step 3 確認2' },
    { id: 'r69-cpu', label: '単体：R6以降 雇用禁止', sublabel: '確認1・確認2とも +4.35pt / 強方策ほぼ中立', tier: 'causal', delta: 4.35, ciLow: 3.07, ciHigh: 5.69, pText: 'Holm p<0.001', source: 'Step 3 確認2' },
    { id: 'r3-hs-int', label: 'R3見送り×R4-5高校 相互作用', sublabel: '2×2 検証で不発（複合 −0.05pt）', tier: 'refuted', delta: 0.44, ciLow: -0.54, ciHigh: 1.42, pText: 'Holm p=0.77 n.s.', source: 'Step 3 開発' },
    { id: 'r45-hs-cpu', label: 'R4-5 W2 高等学校強制', sublabel: '負債 +0.93枚急増で不発', tier: 'refuted', delta: -0.68, ciLow: null, ciHigh: null, pText: 'n.s.', source: 'Step 3 開発' },
];

// グローリー (r4) フォレストプロット
export const GLORY_FOREST_DATA: ForestDatum[] = [
    { id: 'g-r1-cpu-hi', label: 'Rule #1 片側：$20+優先（単純CPU卓）', sublabel: '25.0% → 29.5% / 給料日売却 −30.6pt', tier: 'beginner', provisionalTag: '給料未照合', delta: 4.5, ciLow: 3.3, ciHigh: 5.8, pText: '未使用400配牌', source: 'r4 Rule #1' },
    { id: 'g-t-c-nodoll', label: '神殿強制のみ（R5人形なし席）', sublabel: '手変更32席のみ・微プラス', tier: 'causal', provisionalTag: '給料未照合', delta: 0.4, ciLow: -0.2, ciHigh: 1.0, pText: 'n.s.', source: 'r4 study-01' },
    { id: 'g-t-a-nodoll', label: '人形制限のみ（R5人形なし席）', sublabel: '973席 / 398配牌', tier: 'causal', provisionalTag: '給料未照合', delta: -0.4, ciLow: -1.4, ciHigh: 0.6, pText: 'n.s.', source: 'r4 study-01' },
    { id: 'g-t-abc-nodoll', label: '神殿3介入同時（R5人形なし席）', sublabel: 'r3では−2.8pt、r4では0をまたぐ', tier: 'causal', provisionalTag: '給料未照合', delta: -0.8, ciLow: -2.6, ciHigh: 0.8, pText: 'n.s.', source: 'r4 study-01' },
    { id: 'g-t-c-doll', label: '神殿強制のみ（R5人形あり席）', sublabel: '627席 / 364配牌', tier: 'refuted', provisionalTag: '給料未照合', delta: -1.1, ciLow: -1.9, ciHigh: -0.3, pText: 'CI<0', source: 'r4 study-01' },
    { id: 'g-t-b-nodoll', label: '他売却不可制限のみ（R5人形なし席）', sublabel: '記念碑・塔等の機会費用（得点 −2.16）', tier: 'causal', provisionalTag: '給料未照合', delta: -1.2, ciLow: -2.6, ciHigh: 0.1, pText: '機会費用主因', source: 'r4 study-01' },
    { id: 'g-t-a-doll', label: '2体目以降 人形制限（R5人形あり席）', sublabel: '人形あり席での追加人形禁止', tier: 'refuted', provisionalTag: '給料未照合', delta: -2.1, ciLow: -3.7, ciHigh: -0.5, pText: 'CI<0', source: 'r4 study-01' },
    { id: 'g-r1-garnet-hi', label: 'Rule #1 片側：$20+強制（Garnet卓）', sublabel: '強方策への無条件強制は逆転悪化', tier: 'beginner', provisionalTag: '給料未照合', delta: -2.6, ciLow: -3.8, ciHigh: -1.3, pText: 'CI<0', source: 'r4 Rule #1' },
    { id: 'g-r1-cpu-both', label: 'Rule #1 両側：$18以下禁止（単純CPU）', sublabel: '負債 1.41→8.45枚で破綻', tier: 'refuted', provisionalTag: '給料未照合', delta: -7.0, ciLow: -8.9, ciHigh: -4.9, pText: '却下', source: 'r4 Rule #1' },
    { id: 'g-t-b-doll', label: '他売却不可制限のみ（R5人形あり席）', sublabel: '売却不可を縛る大損', tier: 'refuted', provisionalTag: '給料未照合', delta: -7.3, ciLow: -10.0, ciHigh: -4.5, pText: 'CI<0', source: 'r4 study-01' },
    { id: 'g-t-abc-doll', label: '神殿3介入同時（R5人形あり席）', sublabel: '人形所持後の神殿固執は大崩壊', tier: 'refuted', provisionalTag: '給料未照合', delta: -10.8, ciLow: -13.9, ciHigh: -7.8, pText: 'CI<0', source: 'r4 study-01' },
    { id: 'g-r1-garnet-both', label: 'Rule #1 両側：$18以下禁止（Garnet）', sublabel: '25.0% → 12.6% / 負債 1.14→3.66枚', tier: 'refuted', provisionalTag: '給料未照合', delta: -12.4, ciLow: -13.9, ciHigh: -10.8, pText: '却下', source: 'r4 Rule #1' },
];

// ============================================================
// 4. 実カード画像付き「重要カードガイド」
// ============================================================
export const MECENAT_CARDS: GuideCardEntry[] = [
    {
        id: 'mc_petrochemical_complex',
        edition: 'mecenat',
        name: '石油コンビナート',
        category: 'core_causal',
        tier: 'causal',
        imagePath: 'cards/paper_png/mecenat/petrochemical_complex.png',
        costLabel: 'コスト 6',
        vpLabel: '28点',
        tags: ['工場', '2枚'],
        effectText: '建物カードを4枚引く（無条件配置可）',
        keyMetric: '配置禁止 −12.1pt / 終局保有1位率 35.0%',
        aiInsight: 'M8-1 検証4職場のうち禁止損が最大（−12.1pt [−13.2, −10.8]）。合法時の最強AI選択率 57.0%。ただし無条件の配置強制でも −3.3pt 悪化するため、手札過多時の盲目連打は禁物。',
        playTip: '中終盤の手札エンジン兼 28点資産。公共化（売却）されてもタダ乗り先として極めて価値が高い。',
    },
    {
        id: 'mc_vegetable_garden',
        edition: 'mecenat',
        name: '菜園',
        category: 'core_causal',
        tier: 'causal',
        imagePath: 'cards/paper_png/mecenat/vegetable_garden.png',
        costLabel: 'コスト 2',
        vpLabel: '10点',
        tags: ['農園', '4枚'],
        effectText: '消費財を2枚引く / 勝利点カードを1枚得る',
        keyMetric: '配置禁止 −9.7pt / 選択率 32.7% (+4.5pt)',
        aiInsight: 'M8-1 配置禁止で −9.7pt [−10.9, −8.5]。最強AIの選択率は CPU より +4.5pt 高い 32.7%、終局保有1位率も 30.8%。消費財供給とVPカード獲得を1手で兼ねる万能職場。',
        playTip: '手札コスト供給とVP3枚＝10点（会計事務所なら20点）を同時進行できる。序盤〜終盤まで腐らない。',
    },
    {
        id: 'mc_brewery',
        edition: 'mecenat',
        name: '醸造所',
        category: 'core_causal',
        tier: 'causal',
        provisionalTag: '暫定 T2a/T2b',
        imagePath: 'cards/paper_png/mecenat/brewery.png',
        costLabel: 'コスト 4',
        vpLabel: '18点',
        tags: ['農園', '2枚'],
        effectText: '消費財を4枚引きカード上に置く / 次ラウンド開始時に手札へ',
        keyMetric: '配置禁止 −9.3pt / 終局保有1位率 30.9%',
        aiInsight: 'M8-1 配置禁止で −9.3pt [−10.6, −8.1]（強制 −14.4pt）。手札上限5枚をすり抜けて次ラウンドに4枚持ち越せるのが強力。なお R9 の配置は次ラウンド不在のため加算されない（T2b）。',
        playTip: '手札上限チェック後に4枚増えるため、次ラウンドの高コスト建設や大型換金の起爆剤になる。R9の空打ちに注意。',
    },
    {
        id: 'mc_fish_farm',
        edition: 'mecenat',
        name: '養殖場',
        category: 'core_causal',
        tier: 'causal',
        imagePath: 'cards/paper_png/mecenat/fish_farm.png',
        costLabel: 'コスト 2',
        vpLabel: '12点',
        tags: ['農園', '6枚'],
        effectText: '手札に消費財があれば消費財3枚、無ければ2枚引く',
        keyMetric: '配置禁止 −7.0pt / 選択率 16.6% (+2.6pt)',
        aiInsight: 'M8-1 配置禁止で −7.0pt [−8.4, −5.7]（強制 −19.1pt）。枚数が6枚と多く公共にも並びやすい。最強AIは消費財が1枚手元にある状態で3枚引きを連鎖させる。',
        playTip: '手札に消費財を1枚残した状態で踏むと3枚ドロー。売却用の弾薬と建設コストを安定供給できる。',
    },
    {
        id: 'mc_amusement_park',
        edition: 'mecenat',
        name: '遊園地',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/mecenat/amusement_park.png',
        costLabel: 'コスト 5',
        vpLabel: '24点',
        tags: ['現金職場', '2枚'],
        effectText: '手札を2枚捨て、家計から$25を得る',
        keyMetric: '最強AI選択率 68.5%（全職場1位・CPU比 +22.1pt）',
        aiInsight: '合法時の選択率は全職場トップの 68.5%。賃金充足後に公共売却（スーパー・百貨店）が同時に使える場面でも、最強AIは 97〜100% で公共売却を避けて遊園地を優先する（m6 差 −0.217）。',
        playTip: '手札2枚で$25という破格の効率（1枚あたり$12.5）。家計$25以上の場面では最優先級の現金・得点源。',
    },
    {
        id: 'mc_shrine_carpenter',
        edition: 'mecenat',
        name: '宮大工',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/mecenat/shrine_carpenter.png',
        costLabel: 'コスト 1',
        vpLabel: '8点',
        tags: ['建設', '5枚'],
        effectText: '建物を1つ建てる / 勝利点カードを1枚得る',
        keyMetric: '選択率 27.9% / 残り1手時は大工より圧倒優先 (64.8%)',
        aiInsight: '建設と同時にVPトークンを獲得できる中核カード。基本は自分の宮大工を優先するが、残り2手以上での共有大工先取りや終盤カットでは例外的に公共:大工が優る局面もある（0.5%の希少例外）。',
        playTip: 'コスト1で建てやすく、建設のたびにVPトークンが貯まる。会計事務所・大聖堂ルートとの相性が抜群。',
    },
    {
        id: 'mc_museum',
        edition: 'mecenat',
        name: '博物館',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/mecenat/museum.png',
        costLabel: 'コスト 5',
        vpLabel: '34点',
        tags: ['売却不可', '1枚'],
        effectText: '効果なし（純粋な高効率資産：コスト5で34点）',
        keyMetric: '終局保有1位率 39.3%（全建物1位・平均117.2点）',
        aiInsight: '終局保有時の1位率が全建物トップの 39.3% [30.4, 48.2]（n=117席）。※終局保有相関には余裕のある展開で建てやすい生存者バイアスを含むため、因果効果とは区別する。',
        playTip: '条件不要でコスト5＝34点。終盤の得点伸ばしとして手札に来たら優先的に建設したい。',
    },
    {
        id: 'mc_accounting_office',
        edition: 'mecenat',
        name: '会計事務所',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/mecenat/accounting_office.png',
        costLabel: 'コスト 3',
        vpLabel: '12点+',
        tags: ['売却不可', '1枚'],
        effectText: '終了時：勝利点カードの得点2倍（3枚で20点、端数2点）',
        keyMetric: '終局保有1位率 34.8%（全建物3位・平均113.8点）',
        aiInsight: '終局保有1位率 34.8% [27.3, 42.4]（n=155席）。勝者軌道では R2から最終R9まで一貫してVPトークン数が敗者を上回っており（R9で 4.79枚 vs 4.10枚）、その価値を倍増させる。',
        playTip: '宮大工・菜園・研究所でVPカードを6枚集めれば +20点の追加ボーナス。コスト3の軽さも魅力。',
    },
    {
        id: 'mc_cathedral',
        edition: 'mecenat',
        name: '大聖堂',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/mecenat/cathedral.png',
        costLabel: 'コスト 10 (-4)',
        vpLabel: '50点',
        tags: ['売却不可', '3枚'],
        effectText: '勝利点カード5枚以上なら建設コスト−4（実コスト6）',
        keyMetric: '終局平均得点 119.1点（全建物1位）/ 1位率 32.7%',
        aiInsight: '終局保有時の平均得点が 119.1点と全建物中トップ、1位率も 32.7% [27.8, 37.6]（保有率 26.3%）。VPカード5枚達成でコスト6＝50点のフィニッシャーに化ける。',
        playTip: '中盤から宮大工・菜園・研究所でVPカード5枚を意識しておくと、終盤に現実的なコスト6で着地できる。',
    },
    {
        id: 'mc_research_lab',
        edition: 'mecenat',
        name: '研究所',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/mecenat/research_lab.png',
        costLabel: 'コスト 3',
        vpLabel: '16点',
        tags: ['建物ドロー', '2枚'],
        effectText: '建物カードを2枚引く / 勝利点カードを1枚得る',
        keyMetric: '最強AI選択率 45.5%（CPU 30.9%・差 +14.7pt）',
        aiInsight: '最強AIとCPUの選択差が大きい優良ドロー職場（+14.7pt）。R3_W2 で学校を見送ったときの代替先としても市場に次ぐ2位（48回）。',
        playTip: '手札消費なしで建物2枚＋VP1枚。大聖堂や会計事務所への橋渡しとして非常に優秀。',
    },
    {
        id: 'mc_earth_construction',
        edition: 'mecenat',
        name: '地球建設',
        category: 'high_impact',
        tier: 'observed',
        provisionalTag: '暫定 T3',
        imagePath: 'cards/paper_png/mecenat/earth_construction.png',
        costLabel: 'コスト 4',
        vpLabel: '16点',
        tags: ['建設', '3枚'],
        effectText: '建物2つ同時建設 / 手札が無くなったら建物3枚引く',
        keyMetric: '最強AI選択率 45.9%（CPU 29.2%・差 +16.7pt）',
        aiInsight: '終盤（平均R8.09・平均手札7.29枚）に2棟同時着地で爆発的な得点と手番圧縮を生む。最強AIはCPUより +16.7pt 多く活用する。',
        playTip: '手札をちょうど0枚に調整して3枚ドローまで発動させると、次の手番へ綺麗に繋がる。',
    },
    {
        id: 'mc_highschool',
        edition: 'mecenat',
        name: '高等学校',
        category: 'public_workplace',
        tier: 'refuted',
        imagePath: 'cards/paper_png/highschool.png',
        costLabel: 'R4追加 公共',
        vpLabel: '増員→4人',
        tags: ['雇用', '公共職場'],
        effectText: '労働者を4人に増やす（次ラウンドから使用可）',
        keyMetric: 'R4_W2 選択率 88% vs CPU 0% / 強制ジャンプは不発 (−0.68pt)',
        aiInsight: 'R4・R5で学校と両方合法のとき最強AIは 88% / 51% で高校を選ぶ（CPUは 0%）。W3 でも学校より高校を優先。ただし Step 3 で無条件の高校強制は負債 +0.93枚急増で不発（−0.68pt）。',
        playTip: '学校と両方空いていて賃金を払える目処があるなら高校一択。ただし資金の当てがない無理なジャンプは罠。',
    },
    {
        id: 'mc_quarry',
        edition: 'mecenat',
        name: '採石場',
        category: 'public_workplace',
        tier: 'causal',
        imagePath: 'cards/paper_png/quarry.png',
        costLabel: '初期 公共',
        vpLabel: '先手獲得',
        tags: ['1枚引く', '1枠限定'],
        effectText: '建物カードを1枚引き、スタートプレイヤーになる',
        keyMetric: '1番手勝率 34.8% vs 2番手 15.6% / R9最終手強制 −10.6pt',
        aiInsight: '席順差が極めて大きいメセナで先手権を握る重要枠。R1〜8・既先手・残り2+手で禁止すると −0.81pt（副次B）。一方 R9 最終手の強制は −10.6pt の大罠。',
        playTip: '序中盤の次ラウンド先手取りは超強力。ただし R9（次Rなし）の最終手で不用意に踏まない。',
    },
    {
        id: 'mc_mine',
        edition: 'mecenat',
        name: '鉱山',
        category: 'public_workplace',
        tier: 'observed',
        imagePath: 'cards/paper_png/mine.png',
        costLabel: '初期 公共',
        vpLabel: '建物1枚',
        tags: ['複数配置可', '序盤の要'],
        effectText: '建物カードを1枚引く',
        keyMetric: 'R1 建物ドロー率：最強AI 40.0% vs CPU 2.4%',
        aiInsight: 'R1〜3 で CPU が大工へ直行する 3,072局面のうち、33.5% で最強AIが選んだのが鉱山。弱い初期手札のまま無理に建てず、良質な建物を探しにいく。',
        playTip: '初期手札3枚に主力候補がなければ、R1は焦って建てず鉱山で手札の質を上げる。',
    },
];

export const GLORY_CARDS: GuideCardEntry[] = [
    {
        id: 'gl_theater',
        edition: 'glory',
        name: '劇場',
        category: 'core_causal',
        tier: 'beginner',
        provisionalTag: '給料未照合',
        imagePath: 'cards/paper_png/glory/theater.png',
        costLabel: 'コスト 4',
        vpLabel: '20点',
        tags: ['商業', '2枚'],
        effectText: '手札2枚捨てて、家計から$20を得る',
        keyMetric: 'Rule #1 対象（$20+優先：単純CPU +4.5pt / 売却 −30.6pt）',
        aiInsight: '百貨店($24)・万博($30)とともに Rule #1 の $20以上換金ラインを構成。手札2枚で$20は圧倒的効率で、給料日の建物売却を激減させる。ただし Garnet では主力建設が優先される場面が40%ある。',
        playTip: '家計$20以上なら最有力級の換金先。今すぐ建てたい主力札が手札にないなら迷わず確保。',
    },
    {
        id: 'gl_temple_of_purification',
        edition: 'glory',
        name: '浄火の神殿',
        category: 'core_causal',
        tier: 'causal',
        provisionalTag: '給料未照合',
        imagePath: 'cards/paper_png/glory/temple_of_purification.png',
        costLabel: 'コスト 6',
        vpLabel: '30点 (+30)',
        tags: ['売却不可', '1枚'],
        effectText: '終了時、これが唯一の[売却不可]建物なら +30点',
        keyMetric: '人形なし強制 +0.4pt / 人形あり固執 −10.8pt',
        aiInsight: '5条件分解で、神殿のために他の売却不可（記念碑・象牙の塔・機械人形）を縛る機会費用が −1.2pt（人形ありでは −7.3〜−10.8pt）と判明。',
        playTip: '自然に売却不可がゼロのまま引けたら大当たり。最初から神殿ありきで他カードを封じるのは損。',
    },
    {
        id: 'gl_automaton',
        edition: 'glory',
        name: '機械人形',
        category: 'core_causal',
        tier: 'causal',
        provisionalTag: '給料未照合',
        imagePath: 'cards/paper_png/glory/automaton_01.png',
        costLabel: 'コスト 4',
        vpLabel: '2点',
        tags: ['売却不可', '5枚'],
        effectText: '建設時に機械人形1体獲得（即稼働・賃金不要・上限外）',
        keyMetric: '人形あり席で2体目制限 → −2.1pt [−3.7, −0.5]',
        aiInsight: '賃金ゼロかつ労働者上限に含まれない永続アクション増。R5時点で既に人形を持つ席では、2体目以降を制限するだけで −2.1pt 明確に勝率が落ちる。',
        playTip: '序中盤の機械人形は手数と資金繰りを同時に解決する最強クラスのエンジン。売却不可アイコン持ちである点に注意。',
    },
    {
        id: 'gl_modernism_construction',
        edition: 'glory',
        name: 'モダニズム建設',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/glory/modernism_construction.png',
        costLabel: 'コスト 4',
        vpLabel: '18点',
        tags: ['建設', '2枚'],
        effectText: '建物を1つ建てる（この建設では消費財1枚＝2枚分のコスト）',
        keyMetric: 'r4 ルール修正照合済み（職場使用時のみ消費財2枚分）',
        aiInsight: 'r4 でモダニズム建設の職場効果のみ消費財2枚分として厳密化済み。コスト5〜7の大型建物を消費財2〜3枚で軽々着地させられる。',
        playTip: '養鶏場・綿花農場・温室などの消費財エンジンと組むと、高コスト建物を連発できる。',
    },
    {
        id: 'gl_poultry_farm',
        edition: 'glory',
        name: '養鶏場',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/glory/poultry_farm.png',
        costLabel: 'コスト 2',
        vpLabel: '12点',
        tags: ['農園', '4枚'],
        effectText: '消費財2枚引く（手札枚数が奇数なら3枚引く）',
        keyMetric: '序盤の消費財供給の要（r4 再検証候補）',
        aiInsight: '手札奇数調整でコスト2建物から消費財3枚を引ける破格の効率。序盤のテンポ形成に大きく寄与する。',
        playTip: '踏む前に手札枚数の偶奇を意識するだけで、獲得消費財が2枚→3枚へ1.5倍になる。',
    },
    {
        id: 'gl_game_cafe',
        edition: 'glory',
        name: 'ゲームカフェ',
        category: 'high_impact',
        tier: 'observed',
        imagePath: 'cards/paper_png/glory/game_cafe.png',
        costLabel: 'コスト 2',
        vpLabel: '10点',
        tags: ['商業', '3枚'],
        effectText: '配置後に手元の労働者（人形含む）が0なら$10、残っていれば$5',
        keyMetric: 'r2/r4 準拠：自分の最後の行動なら手札消費なしで$10',
        aiInsight: '手札を1枚も捨てずに家計から$10を得られるため、手札を建設に温存しつつ賃金を工面できる。',
        playTip: '必ずそのラウンド最後の1体（機械人形含む）で踏むこと。$5と$10の差は2倍。',
    },
    {
        id: 'gl_monument',
        edition: 'glory',
        name: '記念碑',
        category: 'high_impact',
        tier: 'causal',
        provisionalTag: '給料未照合',
        imagePath: 'cards/paper_png/glory/monument.png',
        costLabel: 'コスト 3',
        vpLabel: '24点',
        tags: ['売却不可', '2枚'],
        effectText: '効果なし（コスト3で24点の高効率資産）',
        keyMetric: '他売却不可制限の機会費用：−1.2pt〜−7.3pt',
        aiInsight: '神殿5条件分解で「他の売却不可建物を封じる損失」の中核を担う1枚。コスト3＝24点（1枚あたり8点）は極めて効率が高い。',
        playTip: '神殿条件を気にしすぎて記念碑を見送るのは明確な損になりやすい。',
    },
    {
        id: 'gl_ivory_tower',
        edition: 'glory',
        name: '象牙の塔',
        category: 'high_impact',
        tier: 'causal',
        provisionalTag: '給料未照合',
        imagePath: 'cards/paper_png/glory/ivory_tower.png',
        costLabel: 'コスト 4',
        vpLabel: '22点 (+22)',
        tags: ['売却不可', '1枚'],
        effectText: '終了時、VPトークン7枚以上で +22点（合計44点）',
        keyMetric: '他売却不可制限の機会費用：−1.2pt〜−7.3pt',
        aiInsight: '遺物や工房でVPトークンを集める展開での大本命フィニッシャー。コスト4で最大44点。',
        playTip: '遺物・工房ルートなら終盤の主軸。記念碑と同様、神殿狙いのために封じるべきではない。',
    },
];

// ============================================================
// 5. 暫定裁定・研究の前提データ
// ============================================================
export const MECENAT_PROVISIONAL_RULINGS: ProvisionalRuling[] = [
    { code: 'T1', title: '観光牧場', detail: '手札に消費財0枚でも家計$0以上を満たすため配置可（$0獲得）とする暫定裁定。' },
    { code: 'T2a', title: '醸造所（予約消費財）', detail: '配置時に本人へ+4を予約記録し、当該Rの手札・建設費には含めず、売却後も保持して次R開始時に手札へ加算。' },
    { code: 'T2b', title: '醸造所（R9配置）', detail: '第9ラウンドの配置は許可するが次ラウンド不在のため手札に加わらず終了（墓地判定にも含めない）。' },
    { code: 'T3', title: '地球建設', detail: '同名2枚含む任意2枚の同時建設を許可。合計コスト0なら即建設し残手札0枚で3枚ドロー（相互の割引は不可）。' },
    { code: 'T4', title: 'プレハブ工務店', detail: '基本資産価値10以下の建物9種（墓地含む）をコスト無視建設の対象とする。' },
    { code: 'T5', title: '個別枚数73枚内訳', detail: '公式総数73枚に対し、27種の個別枚数内訳は補助出典との照合に基づく暫定値。' },
    { code: 'T6', title: 'ラウンド終了処理順', detail: 'Web版共通エンジンの「給料日 → 手札上限（5枚）精算」の順序を維持。' },
];
