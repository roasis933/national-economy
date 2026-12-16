import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Desk, Sheet } from './Desk';
import {
    CardArt,
    CardDetailModal,
    EDITION_CARDS,
    EDITION_LABELS,
    EDITION_ORDER,
    type GalleryCard,
    type GalleryEdition,
} from './CardGallery';
import { getResolvedDeckFaceAssetPath, getResolvedWorkplaceImagePath } from './themeUtils';
import { Coin, DebtCard, Meeple, Robot, SEAT_COLORS, Shovel, VpCard } from './phone/PhoneIcons';
import { IconSearch, TagFactory, TagFarm, TagLock } from './components/Icons';
import { soundManager } from './SoundManager';
import './Guide.css';

type TopicId =
    | 'overview'
    | 'round-flow'
    | 'workplaces'
    | 'build'
    | 'rounds-table'
    | 'payday'
    | 'edition-rules'
    | 'scoring';

type TopicMeta = {
    id: TopicId;
    title: string;
    shortTitle: string;
    related: TopicId[];
    searchText: (edition: GalleryEdition) => string;
};

type RoundEntry = {
    round: number;
    wage: number;
    name: string;
    effect: string;
    image: string | null;
};

function getRounds(edition: GalleryEdition): readonly RoundEntry[] {
    const r1Effect =
        edition === 'glory'
            ? '採石場・鉱山・学校・大工・遺跡'
            : edition === 'tokyo'
                ? '採石場・鉱山・学校・大工・新宿駅'
                : '採石場・鉱山・学校・大工';
    return [
        { round: 1, wage: 2, name: '初期職場のみ', effect: r1Effect, image: null },
        { round: 2, wage: 2, name: '露店', effect: '手札1枚捨て → 家計から$6', image: 'cards/stall.png' },
        { round: 3, wage: 3, name: '市場', effect: '手札2枚捨て → 家計から$12', image: 'cards/market.png' },
        { round: 4, wage: 3, name: '高等学校', effect: '労働者を4人に増やす（次ラウンドから）', image: 'cards/highschool.png' },
        { round: 5, wage: 3, name: 'スーパーマーケット', effect: '手札3枚捨て → 家計から$18', image: 'cards/supermarket.png' },
        { round: 6, wage: 4, name: '大学', effect: '労働者を5人に増やす（次ラウンドから）', image: 'cards/university.png' },
        { round: 7, wage: 4, name: '百貨店', effect: '手札4枚捨て → 家計から$24', image: 'cards/department_store.png' },
        { round: 8, wage: 5, name: '専門学校', effect: '労働者+1（このラウンドから即使用可）', image: 'cards/vocational_school.png' },
        { round: 9, wage: 5, name: '万博', effect: '手札5枚捨て → 家計から$30', image: 'cards/world_expo.png' },
    ];
}

const EDITION_LEAD: Record<GalleryEdition, { summary: string }> = {
    base: {
        summary: '労働者を職場に置き、建物を建てて資産を増やします。給料日に払ったお金は、商品を売ると家計から戻ってきます。',
    },
    mecenat: {
        summary: '勝利点カードと条件付きの変動コスト（*）が加わった第2作。農業・工業・施設の組み合わせで大きな得点を狙えます。',
    },
    glory: {
        summary: '初期職場「遺跡」、勝利点カードによる建設コスト割引、賃金不要の「機械人形」、労働者2体配置の強力な職場が登場する第3作です。',
    },
    tokyo: {
        summary: '初期職場「新宿駅」が加わるオリジナル第4作です。労働者を手元に戻したり、売却された職場を買い取ったりできます。',
    },
};

const TOPICS: readonly TopicMeta[] = [
    {
        id: 'overview',
        title: 'ゲームの目的と準備',
        shortTitle: '目的と準備',
        related: ['round-flow', 'workplaces', 'scoring'],
        searchText: () => '目的 準備 セットアップ 9ラウンド 労働者 2人 最大5人 初期手札 3枚 初期資金 5 6 7 8 スタートプレイヤー シャベル 消費財',
    },
    {
        id: 'round-flow',
        title: '1ラウンドの流れ',
        shortTitle: '1ラウンドの流れ',
        related: ['workplaces', 'payday', 'rounds-table'],
        searchText: () => '流れ 手番 労働フェーズ 配置 効果 時計回り 給料日 手札整理 上限 5枚 ラウンド終了 次のラウンド',
    },
    {
        id: 'workplaces',
        title: '初期の公共職場',
        shortTitle: '初期の公共職場',
        related: ['round-flow', 'build', 'edition-rules'],
        searchText: ed =>
            '初期 公共職場 採石場 スタートプレイヤー 鉱山 複数配置 学校 労働者 大工 建設 人数' +
            (ed === 'glory' ? ' 遺跡 消費財 勝利点カード VPトークン' : '') +
            (ed === 'tokyo' ? ' 新宿駅 山札 3枚 公開' : ''),
    },
    {
        id: 'build',
        title: 'カードの読み方と建設',
        shortTitle: 'カードと建設',
        related: ['workplaces', 'payday', 'edition-rules'],
        searchText: ed =>
            'カード 読み方 建設 コスト 資産価値 勝利点 農業 工業 売却不可 消費財 自分専用 捨て札 山札 尽きた シャッフル' +
            (ed === 'mecenat' ? ' 施設 変動コスト' : '') +
            (ed === 'glory' ? ' 変動コスト 勝利点カード割引' : '') +
            (ed === 'tokyo' ? ' 変動コスト 大田区の町工場 羽田空港 東京スカイツリー' : ''),
    },
    {
        id: 'rounds-table',
        title: '9ラウンドの賃金と追加職場',
        shortTitle: '9ラウンド早見表',
        related: ['round-flow', 'payday'],
        searchText: () => 'ラウンド 賃金 2 3 4 5 露店 市場 高等学校 スーパーマーケット 大学 百貨店 専門学校 万博 2人戦 1回限り 追加職場',
    },
    {
        id: 'payday',
        title: '家計・給料日・建物の売却',
        shortTitle: '家計と給料日',
        related: ['rounds-table', 'scoring', 'build'],
        searchText: () => '家計 給料日 賃金 支払い 売却 公共職場 サプライ 任意売却 禁止 過剰売却 未払い賃金 負債 -3点 手札上限 5枚',
    },
    {
        id: 'edition-rules',
        title: '作品ごとの固有ルール',
        shortTitle: '作品ごとの特徴',
        related: ['build', 'scoring', 'workplaces'],
        searchText: ed => {
            if (ed === 'base') {
                return '基本版 倉庫 手札上限 社宅 労働者上限 法律事務所 負債 免除 焼畑 使い捨て 二胡市建設 同時建設 農園 開拓民 邸宅';
            }
            if (ed === 'mecenat') {
                return 'メセナ 勝利点カード 3枚 10点 会計事務所 2倍 変動コスト 食品工場 工業団地 大聖堂 地球建設 同時建設 施設 売却不可 配置不可 旧市街 3カテゴリ 建築会社 プレハブ工務店';
            }
            if (ed === 'tokyo') {
                return 'トウキョウ 新宿駅 山手線 霞が関 六本木ヒルズ タワマン再開発 情報流出 渋谷スクランブル 永田町 丸の内オフィス 渋谷スタートアップ ラーメン二郎 大田区の町工場 羽田空港 東京スカイツリー 変動コスト ビッグサイト 上野動物園 首都高 麻布台ヒルズ 東京タワー';
            }
            return 'グローリー 遺跡 勝利点カード VPトークン 3枚 10点 割引 蒸気工場 精錬所 温室 機関車工場 機械人形 オートマトン ロボット 賃金不要 上限外 2体配置 綿花農場 炭鉱 転送装置 遺物 建設時 モダニズム建設 消費財 2枚分 ゲームカフェ';
        },
    },
    {
        id: 'scoring',
        title: '最終得点計算と勝敗',
        shortTitle: '得点計算と勝敗',
        related: ['payday', 'edition-rules', 'overview'],
        searchText: ed =>
            '最終得点 得点計算 勝敗 同点 タイブレーク スタートプレイヤー 資産価値 終了時ボーナス 所持金 未払い賃金 -3点' +
            (ed === 'base' ? ' 法律事務所 免除' : '') +
            (ed === 'mecenat' ? ' 勝利点カード 3枚 10点 会計事務所 2倍' : '') +
            (ed === 'glory' ? ' 勝利点カード VPトークン 3枚 10点' : '') +
            (ed === 'tokyo' ? ' 永田町 免除 ビッグサイト 上野動物園 首都高 麻布台ヒルズ' : ''),
    },
];

function playClick() {
    try {
        soundManager.playSFX('click');
    } catch {
        // 音声再生できない環境でも操作は継続する
    }
}

function assetUrl(path: string): string {
    return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

function workplaceUrl(rawPath: string): string {
    return assetUrl(getResolvedWorkplaceImagePath(rawPath, 'paper'));
}

function findGalleryCard(edition: GalleryEdition, defId: string): GalleryCard | null {
    return EDITION_CARDS[edition].find(c => c.definition.id === defId) ?? null;
}

function ShowcaseCards({
    edition,
    items,
    onInspect,
}: {
    edition: GalleryEdition;
    items: { id: string; sub: string }[];
    onInspect: (cards: GalleryCard[], index: number) => void;
}) {
    const resolved = items
        .map(item => ({ card: findGalleryCard(edition, item.id), sub: item.sub }))
        .filter((entry): entry is { card: GalleryCard; sub: string } => entry.card !== null);
    const cards = resolved.map(r => r.card);

    return (
        <div className="gd-card-showcase">
            {resolved.map((entry, idx) => (
                <div key={entry.card.definition.id} className="gd-showcase-item">
                    <button
                        type="button"
                        className="gd-showcase-btn"
                        aria-label={`${entry.card.definition.name}を拡大して見る`}
                        onClick={() => {
                            playClick();
                            onInspect(cards, idx);
                        }}
                    >
                        <CardArt card={entry.card.definition} />
                    </button>
                    <span className="gd-showcase-name">{entry.card.definition.name}</span>
                    <span className="gd-showcase-sub">{entry.sub}</span>
                </div>
            ))}
        </div>
    );
}

export function Guide({
    onBack,
    onManual,
    initialEdition = 'base',
}: {
    onBack: () => void;
    onManual: () => void;
    initialEdition?: GalleryEdition;
}) {
    const [edition, setEdition] = useState<GalleryEdition>(initialEdition);
    const [query, setQuery] = useState('');
    const [tocOpen, setTocOpen] = useState(false);
    const [highlightId, setHighlightId] = useState<TopicId | null>(null);
    const [modalState, setModalState] = useState<{ cards: GalleryCard[]; index: number } | null>(null);

    const rootRef = useRef<HTMLDivElement>(null);
    const highlightTimerRef = useRef<number | null>(null);

    const queryKey = query.normalize('NFKC').trim().toLowerCase();

    const visibleTopics = useMemo(() => {
        if (!queryKey) return TOPICS;
        return TOPICS.filter(topic => {
            const haystack = `${topic.title} ${topic.shortTitle} ${topic.searchText(edition)}`
                .normalize('NFKC')
                .toLowerCase();
            return haystack.includes(queryKey);
        });
    }, [edition, queryKey]);

    const otherEditionHints = useMemo(() => {
        if (!queryKey) return [];
        const currentIds = new Set(visibleTopics.map(t => t.id));
        return EDITION_ORDER.filter(ed => ed !== edition)
            .map(ed => {
                const matched = TOPICS.filter(topic => {
                    const haystack = `${topic.title} ${topic.shortTitle} ${topic.searchText(ed)}`
                        .normalize('NFKC')
                        .toLowerCase();
                    return haystack.includes(queryKey);
                });
                const hasExtra = matched.some(t => !currentIds.has(t.id)) || (visibleTopics.length === 0 && matched.length > 0);
                return hasExtra ? { edition: ed, count: matched.length } : null;
            })
            .filter((entry): entry is { edition: GalleryEdition; count: number } => entry !== null);
    }, [edition, queryKey, visibleTopics]);

    const jumpToTopic = useCallback((id: TopicId) => {
        playClick();
        setTocOpen(false);
        const scroll = () => {
            const target = rootRef.current?.querySelector<HTMLElement>(`#gd-topic-${id}`);
            if (!target) return;
            target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
            setHighlightId(id);
            if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
            highlightTimerRef.current = window.setTimeout(() => setHighlightId(null), 1200);
        };
        if (queryKey && !visibleTopics.some(t => t.id === id)) {
            setQuery('');
            requestAnimationFrame(() => requestAnimationFrame(scroll));
        } else {
            requestAnimationFrame(scroll);
        }
    }, [queryKey, visibleTopics]);

    const inspectCards = useCallback((cards: GalleryCard[], index: number) => {
        setModalState({ cards, index });
    }, []);

    const deckBackPath = edition === 'tokyo'
        ? '/cards/tokyo/tokyo_back.png'
        : getResolvedDeckFaceAssetPath('building', edition, 'paper');
    const deckBackUrl = deckBackPath ? assetUrl(deckBackPath) : assetUrl('card_back_building.png');
    const consumableUrl = assetUrl('cards/paper_png/consumable.png');

    const sampleCardId = edition === 'base'
        ? 'factory'
        : edition === 'mecenat'
            ? 'mc_food_factory'
            : edition === 'tokyo'
                ? 'tk_ota_factory'
                : 'gl_steam_factory';
    const sampleCard = findGalleryCard(edition, sampleCardId);

    const renderTopicBody = (id: TopicId): ReactNode => {
        switch (id) {
            case 'overview':
                return (
                    <>
                        <p className="gd-p">
                            労働者を職場に配置して資源を集め、建物を建設して会社を育てます。
                            <strong>全9ラウンド</strong>を終えたとき、最も合計得点が高いプレイヤーの勝ちです。
                        </p>
                        <div className="gd-figure">
                            <div className="gd-setup-grid">
                                <div className="gd-setup-item">
                                    <div className="gd-piece-row">
                                        <Meeple color={SEAT_COLORS[0]} size={24} />
                                        <Meeple color={SEAT_COLORS[0]} size={24} />
                                    </div>
                                    <span className="gd-setup-label">労働者 2人</span>
                                    <span className="gd-setup-sub">上限は基本5人</span>
                                </div>
                                <div className="gd-setup-item">
                                    <div className="gd-deck-fan">
                                        <img src={deckBackUrl} alt="" />
                                        <img src={deckBackUrl} alt="" />
                                        <img src={deckBackUrl} alt="" />
                                    </div>
                                    <span className="gd-setup-label">初期手札 3枚</span>
                                    <span className="gd-setup-sub">建物山札から配布</span>
                                </div>
                                <div className="gd-setup-item">
                                    <div className="gd-piece-row">
                                        <img className="gd-eq-img" style={{ width: 28 }} src={consumableUrl} alt="" />
                                    </div>
                                    <span className="gd-setup-label">消費財</span>
                                    <span className="gd-setup-sub">建設費や売却に使用</span>
                                </div>
                            </div>

                            <div className="gd-seat-strip" aria-label="初期資金">
                                {[5, 6, 7, 8].map((money, idx) => (
                                    <div key={money} className="gd-seat-pill">
                                        <span className="gd-piece-row" style={{ minHeight: 24 }}>
                                            <Meeple color={SEAT_COLORS[idx]} size={16} />
                                            {idx === 0 && <Shovel size={16} />}
                                        </span>
                                        <span>{idx === 0 ? '1番手' : `${idx + 1}番手`}</span>
                                        <span className="gd-seat-money">
                                            <Coin size={14} />${money}
                                        </span>
                                    </div>
                                ))}
                            </div>
                            <p className="gd-figure-caption">
                                スタートプレイヤーから時計回りに $5・$6・$7・$8 を持って開始（家計は $0 から）
                            </p>
                        </div>
                    </>
                );

            case 'round-flow':
                return (
                    <>
                        <p className="gd-p">
                            ゲームは9つのラウンドで構成され、各ラウンドは次の3ステップで進みます。
                        </p>
                        <div className="gd-figure">
                            <ol className="gd-steps">
                                <li className="gd-step">
                                    <span className="gd-step-badge"><Meeple color={SEAT_COLORS[0]} size={18} /></span>
                                    <div className="gd-step-body">
                                        <strong>1. 労働フェーズ</strong>
                                        <p>
                                            スタートプレイヤーから時計回りに、手元の労働者を1体ずつ空いている職場へ置き、すぐ効果を実行します。
                                            労働者が尽きた人は飛ばし、全員の労働者がなくなるまで繰り返します。
                                        </p>
                                    </div>
                                </li>
                                <li className="gd-step">
                                    <span className="gd-step-badge"><Coin size={20} /></span>
                                    <div className="gd-step-body">
                                        <strong>2. 給料日と手札の整理</strong>
                                        <p>
                                            全員が「賃金 × 労働者数」のお金を家計に支払います（足りなければ建物を売却）。
                                            手札が上限（基本5枚）を超えていれば、上限まで選んで捨てます。
                                        </p>
                                    </div>
                                </li>
                                <li className="gd-step">
                                    <span className="gd-step-badge"><Shovel size={20} /></span>
                                    <div className="gd-step-body">
                                        <strong>3. 次のラウンドへ</strong>
                                        <p>
                                            新しい公共職場が1枚めくられ、全員の労働者が手元に戻ります。
                                            第9ラウンドの給料日・手札整理が終わるとゲーム終了です。
                                        </p>
                                    </div>
                                </li>
                            </ol>
                        </div>
                    </>
                );

            case 'workplaces':
                return (
                    <>
                        <p className="gd-p">
                            第1ラウンドから全員が使える公共職場です。原則として1ラウンドにつき1人だけ配置できます。
                        </p>
                        <div className="gd-wp-grid">
                            <div className="gd-wp-card">
                                <img className="gd-wp-img" src={workplaceUrl('cards/quarry.png')} alt="採石場" />
                                <div className="gd-wp-text">
                                    <span className="gd-wp-name">採石場 <Shovel size={15} /></span>
                                    <span className="gd-wp-desc">建物カード1枚を引き、次の開始プレイヤーになる</span>
                                </div>
                            </div>
                            <div className="gd-wp-card">
                                <img className="gd-wp-img" src={workplaceUrl('cards/mine.png')} alt="鉱山" />
                                <div className="gd-wp-text">
                                    <span className="gd-wp-name">鉱山</span>
                                    <span className="gd-wp-desc">建物カード1枚を引く。何人でも重複配置できる</span>
                                </div>
                            </div>
                            <div className="gd-wp-card">
                                <img className="gd-wp-img" src={workplaceUrl('cards/school.png')} alt="学校" />
                                <div className="gd-wp-text">
                                    <span className="gd-wp-name">学校 <Meeple color={SEAT_COLORS[1]} size={13} /></span>
                                    <span className="gd-wp-desc">労働者を1人増やす（次のラウンドから働く）</span>
                                </div>
                            </div>
                            <div className="gd-wp-card">
                                <img className="gd-wp-img" src={workplaceUrl('cards/carpenter.png')} alt="大工" />
                                <div className="gd-wp-text">
                                    <span className="gd-wp-name">大工</span>
                                    <span className="gd-wp-desc">手札の建物カードを1つ建設する</span>
                                </div>
                            </div>
                            {edition === 'glory' && (
                                <div className="gd-wp-card">
                                    <img className="gd-wp-img" src={workplaceUrl('cards/ruins.png')} alt="遺跡" />
                                    <div className="gd-wp-text">
                                        <span className="gd-wp-name">遺跡 <VpCard size={14} /></span>
                                        <span className="gd-wp-desc">グローリー固有。消費財1枚と勝利点カード1枚を得る</span>
                                    </div>
                                </div>
                            )}
                            {edition === 'tokyo' && (
                                <div className="gd-wp-card">
                                    <img className="gd-wp-img" src={assetUrl('cards/tokyo/shinjuku_station.png')} alt="新宿駅" />
                                    <div className="gd-wp-text">
                                        <span className="gd-wp-name">新宿駅</span>
                                        <span className="gd-wp-desc">山札から3枚公開し、1枚を手札に加え、残りを捨てる</span>
                                    </div>
                                </div>
                            )}
                        </div>
                        <p className="gd-note">
                            ※ 大工の枚数は人数によって変わります（2人：1枚 / 3人：2枚 / 4人：3枚）。
                        </p>
                    </>
                );

            case 'build':
                return (
                    <>
                        <p className="gd-p">
                            大工などの建設職場に労働者を置くと、手札から建物カードを自分の前に建設できます。
                        </p>
                        {sampleCard && (
                            <div className="gd-figure">
                                <div className="gd-anatomy">
                                    <button
                                        type="button"
                                        className="gd-card-btn"
                                        aria-label={`${sampleCard.definition.name}を拡大して見る`}
                                        onClick={() => {
                                            playClick();
                                            inspectCards([sampleCard], 0);
                                        }}
                                    >
                                        <CardArt card={sampleCard.definition} />
                                    </button>
                                    <ul className="gd-anatomy-list">
                                        <li>
                                            <b>左上の数字：建設コスト</b>
                                            <span>建てる際に一緒に捨てる手札の枚数{edition !== 'base' ? '（*は条件で割引）' : ''}</span>
                                        </li>
                                        <li>
                                            <b>右上の数字：資産価値</b>
                                            <span>終了時の勝利点であり、給料日に売却するときの金額</span>
                                        </li>
                                        <li>
                                            <b>カテゴリの印</b>
                                            <span>
                                                <TagFarm size={13} /> 農業・
                                                <TagFactory size={13} /> 工業・
                                                <TagLock size={13} /> {edition === 'mecenat' ? '施設（売却不可）' : '売却不可'}
                                            </span>
                                        </li>
                                    </ul>
                                </div>

                                <div className="gd-equation" aria-label="建設コストの支払い例">
                                    <div className="gd-eq-unit">
                                        <div className="gd-eq-card">
                                            <CardArt card={sampleCard.definition} />
                                        </div>
                                        <span>建てる1枚</span>
                                    </div>
                                    <span className="gd-eq-op">＋</span>
                                    <div className="gd-eq-unit">
                                        <div className="gd-piece-row" style={{ minHeight: 0, gap: 4 }}>
                                            <img className="gd-eq-img" src={consumableUrl} alt="" />
                                            <img className="gd-eq-img" src={deckBackUrl} alt="" />
                                        </div>
                                        <span>コスト分の手札を捨てる</span>
                                    </div>
                                    <span className="gd-eq-op">→</span>
                                    <div className="gd-eq-unit">
                                        <Meeple color={SEAT_COLORS[0]} size={24} />
                                        <span>自分専用の職場に</span>
                                    </div>
                                </div>
                                <p className="gd-figure-caption">カードをタップすると拡大して詳細を確認できます</p>
                            </div>
                        )}
                        <ul className="gd-bullets">
                            <li>建設コストは、建物カードと消費財のどちらを捨てても支払えます。</li>
                            <li>自分の建物に労働者を配置できるのは自分だけです{edition === 'tokyo' ? '（霞が関は他のプレイヤーの職場の効果を使う例外です）' : ''}。</li>
                            <li>捨てた消費財は建物の捨て札には混ざらず、消費財の山に戻ります。</li>
                            <li>建物山札が尽きたら捨て札をシャッフルします。それでも足りない分は消費財を引きます{edition === 'tokyo' ? '（新宿駅の公開処理では消費財で補いません）' : ''}。</li>
                        </ul>
                    </>
                );

            case 'rounds-table':
                return (
                    <>
                        <p className="gd-p">
                            ラウンドが進むと労働者1人あたりの賃金が上がり、新しい公共職場が1つずつ追加されます。
                        </p>
                        <div className="gd-figure" style={{ padding: '10px 10px 6px' }}>
                            <table className="gd-round-table">
                                <thead>
                                    <tr>
                                        <th>R</th>
                                        <th>賃金</th>
                                        <th>追加される公共職場</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {getRounds(edition).map(row => (
                                        <tr key={row.round}>
                                            <td className="gd-round-num">R{row.round}</td>
                                            <td className="gd-round-wage">${row.wage}</td>
                                            <td>
                                                <div className="gd-round-wp">
                                                    {row.image && (
                                                        <img src={workplaceUrl(row.image)} alt="" loading="lazy" />
                                                    )}
                                                    <div className="gd-round-wp-info">
                                                        <b>{row.name}</b>
                                                        <span>{row.effect}</span>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <ul className="gd-bullets">
                            <li>露店・市場・スーパーマーケット・百貨店・万博は、3〜4人戦では複数人が配置できます（2人戦は1ラウンド1回限り）。</li>
                            <li>高等学校は労働者が4人未満のとき4人に、大学は5人未満のとき5人に増やします（次ラウンドから稼働）。</li>
                            <li>専門学校は労働者が上限未満のとき1人増やし、そのラウンドからすぐ使えます。</li>
                        </ul>
                    </>
                );

            case 'payday':
                return (
                    <>
                        <p className="gd-p">
                            各ラウンドの終わりは給料日です。お金はプレイヤーと<strong>【家計】</strong>の間を循環します。
                        </p>
                        <div className="gd-figure">
                            <div className="gd-flow-row">
                                <div className="gd-flow-box">
                                    <Coin size={20} />
                                    <b>賃金の支払い</b>
                                    <span>賃金×人数を家計へ</span>
                                </div>
                                <div className="gd-flow-box">
                                    <Meeple color={SEAT_COLORS[2]} size={18} />
                                    <b>売却職場など</b>
                                    <span>家計からお金を回収</span>
                                </div>
                                <div className="gd-flow-box">
                                    <DebtCard size={20} />
                                    <b>未払い賃金</b>
                                    <span>不足$1ごとに-3点</span>
                                </div>
                            </div>
                            <p className="gd-figure-caption">
                                家計に必要なお金が足りない職場（{edition === 'tokyo' ? '露店・市場・立ち食いそばなど' : '露店・市場など'}）には配置できません
                            </p>
                        </div>
                        <ul className="gd-bullets">
                            <li>所持金が足りないとき<strong>だけ</strong>、売却可能な建物を売って資産価値と同額を【サプライ】から得ます。</li>
                            <li>支払える状態での任意売却や、必要以上に建物を売りすぎることはできません。</li>
                            <li>売却した建物は中央に並び、<strong>次のラウンドから全員が使える公共職場</strong>になります。</li>
                            <li>売れる建物をすべて売っても足りない場合、所持金をすべて家計へ支払い、不足額 $1 につき未払い賃金カードを1枚受け取ります。</li>
                        </ul>
                    </>
                );

            case 'edition-rules':
                if (edition === 'base') {
                    return (
                        <>
                            <p className="gd-p">
                                基本版には、手札や労働者の上限を伸ばしたり、負債を軽くしたりする特徴的な建物が揃っています。
                            </p>
                            <div className="gd-figure">
                                <ShowcaseCards
                                    edition="base"
                                    onInspect={inspectCards}
                                    items={[
                                        { id: 'warehouse', sub: '手札上限+4（配置不可）' },
                                        { id: 'company_housing', sub: '労働者上限+1（最大6人）' },
                                        { id: 'law_office', sub: '未払い賃金5枚まで免除' },
                                    ]}
                                />
                                <p className="gd-figure-caption">タップしてカードを拡大できます</p>
                            </div>
                            <div className="gd-feature-block">
                                <div className="gd-feature-head">使い捨て・同時建設の建物</div>
                                <ShowcaseCards
                                    edition="base"
                                    onInspect={inspectCards}
                                    items={[
                                        { id: 'slash_burn', sub: '消費財5枚。使用後捨て札' },
                                        { id: 'pioneer', sub: '農業建物を1つ無料建設' },
                                        { id: 'dual_construction', sub: '同コスト2軒を1軒分で建設' },
                                    ]}
                                />
                            </div>
                        </>
                    );
                }

                if (edition === 'mecenat') {
                    return (
                        <>
                            <div className="gd-feature-block" style={{ paddingTop: 0 }}>
                                <div className="gd-feature-head">
                                    <VpCard size={18} />
                                    勝利点カードと会計事務所
                                </div>
                                <p className="gd-p">
                                    宮大工・菜園・研究所などで得る勝利点カードは、ゲーム終了時に
                                    <strong>3枚ごとに10点、端数は1枚1点</strong>になります。
                                    「会計事務所」を所有していると、この得点が<strong>2倍</strong>になります。
                                </p>
                                <div className="gd-figure">
                                    <div className="gd-vp-strip">
                                        <div className="gd-vp-cell"><span>1枚</span><b>1点</b></div>
                                        <div className="gd-vp-cell"><span>2枚</span><b>2点</b></div>
                                        <div className="gd-vp-cell"><span>3枚</span><b>10点</b></div>
                                        <div className="gd-vp-cell"><span>4枚</span><b>11点</b></div>
                                    </div>
                                    <ShowcaseCards
                                        edition="mecenat"
                                        onInspect={inspectCards}
                                        items={[
                                            { id: 'mc_shrine_carpenter', sub: '建設＋勝利点カード1枚' },
                                            { id: 'mc_vegetable_garden', sub: '消費財2＋勝利点カード1枚' },
                                            { id: 'mc_accounting_office', sub: '勝利点カードの得点2倍' },
                                        ]}
                                    />
                                </div>
                            </div>

                            <div className="gd-feature-block">
                                <div className="gd-feature-head">変動コスト（*）と地球建設</div>
                                <p className="gd-p">
                                    コストに「*」が付いた建物は、条件を満たすと建設コストが軽くなります（最小0）。
                                    なお「地球建設」で2軒同時に建てるとき、2軒のコストは建設前の状態で個別に計算するため、一方を他方の割引条件には使えません。
                                </p>
                                <div className="gd-figure">
                                    <ShowcaseCards
                                        edition="mecenat"
                                        onInspect={inspectCards}
                                        items={[
                                            { id: 'mc_food_factory', sub: '農業所有でコスト-1' },
                                            { id: 'mc_industrial_park', sub: '工業1つにつきコスト-1' },
                                            { id: 'mc_cathedral', sub: '勝利点5枚以上でコスト-4' },
                                        ]}
                                    />
                                </div>
                            </div>

                            <div className="gd-feature-block">
                                <div className="gd-feature-head">
                                    <TagLock size={16} />
                                    施設アイコンと旧市街
                                </div>
                                <p className="gd-p">
                                    施設の印（売却不可）を持つ建物は労働者を配置できず、売却もできません。
                                    「旧市街」は農業・工業・施設の3つの印をすべて持つため、各種ボーナスや割引の条件をまとめて満たせます。
                                </p>
                                <div className="gd-figure">
                                    <ShowcaseCards
                                        edition="mecenat"
                                        onInspect={inspectCards}
                                        items={[
                                            { id: 'mc_old_town', sub: '農業・工業・施設の3印' },
                                            { id: 'mc_architecture_firm', sub: '施設を建設＋建物2枚引く' },
                                            { id: 'mc_earth_construction', sub: '2軒同時建設・手札0で3枚引く' },
                                        ]}
                                    />
                                </div>
                            </div>
                        </>
                    );
                }

                if (edition === 'tokyo') {
                    return (
                        <>
                            <div className="gd-feature-block" style={{ paddingTop: 0 }}>
                                <div className="gd-feature-head">新宿駅と職場の使い方</div>
                                <p className="gd-p">
                                    初期の公共職場に<strong>新宿駅</strong>（山札から3枚公開し、1枚を手札に加え残りを捨てる）が加わります。
                                    労働者を手元に戻す<strong>山手線</strong>、他のプレイヤーの職場の効果を使う<strong>霞が関</strong>、売却された職場を買い取る<strong>六本木ヒルズ</strong>など、固有の職場を組み合わせて進めます。
                                </p>
                                <div className="gd-figure">
                                    <ShowcaseCards
                                        edition="tokyo"
                                        onInspect={inspectCards}
                                        items={[
                                            { id: 'tk_yamanote', sub: '労働者を戻し建物1枚（毎ラウンド1回）' },
                                            { id: 'tk_kasumigaseki', sub: '他プレイヤーのコスト4以下職場を使う' },
                                            { id: 'tk_roppongi', sub: '売却職場を半額で買い取る' },
                                        ]}
                                    />
                                </div>
                                <ul className="gd-bullets">
                                    <li>霞が関・タワマン再開発で参照する建設コストは、割引前（カード記載値）です。</li>
                                    <li>六本木ヒルズで家計から$8を得るのは、買い取れる売却済み職場が場に1つもないときだけです（対象があるのに資金が足りない場合は使えません）。</li>
                                    <li>タワマン再開発では、買い取った直後の建物や売却不可の建物は取り壊せません。</li>
                                    <li>山手線で労働者を戻せるのは自分の他の所有職場だけで、各プレイヤー毎ラウンド1回までです。</li>
                                    <li>丸の内オフィスで2軒同時に建てるとき、2軒とも建設前の状態で建設コストを計算します。</li>
                                </ul>
                            </div>

                            <div className="gd-feature-block">
                                <div className="gd-feature-head">建て替え・変動コスト・終了時効果</div>
                                <p className="gd-p">
                                    <strong>タワマン再開発</strong>で未使用の建物を捨ててコスト+3以下の建物を無料で建てたり、
                                    <strong>大田区の町工場・羽田空港・東京スカイツリー</strong>の変動コスト（*）で建設コストを下げたりできます。
                                    また<strong>永田町</strong>は終了時に未払い賃金カードを合計5枚まで免除します。
                                </p>
                                <div className="gd-figure">
                                    <ShowcaseCards
                                        edition="tokyo"
                                        onInspect={inspectCards}
                                        items={[
                                            { id: 'tk_towaman', sub: 'コスト+3以下の建物を無料で建てる' },
                                            { id: 'tk_jiro', sub: '手札が0枚なら消費財を4枚引く' },
                                            { id: 'tk_skytree', sub: '所有建物ごとにコスト-1（最低1）' },
                                        ]}
                                    />
                                </div>
                            </div>
                        </>
                    );
                }

                // Glory
                return (
                    <>
                        <div className="gd-feature-block" style={{ paddingTop: 0 }}>
                            <div className="gd-feature-head">
                                <VpCard size={18} />
                                勝利点カードと建設コスト割引
                            </div>
                            <p className="gd-p">
                                遺跡・工房・遺物などで得る勝利点カードは、終了時に<strong>3枚ごとに10点、端数1点</strong>になるほか、
                                所持枚数に応じて次の4種の建設コストを下げます（消費はしません）。
                            </p>
                            <div className="gd-figure">
                                <div className="gd-vp-strip">
                                    <div className="gd-vp-cell"><span>1枚</span><b>1点</b></div>
                                    <div className="gd-vp-cell"><span>3枚</span><b>10点</b></div>
                                    <div className="gd-vp-cell"><span>5枚</span><b>12点</b></div>
                                    <div className="gd-vp-cell"><span>6枚</span><b>20点</b></div>
                                </div>
                                <ShowcaseCards
                                    edition="glory"
                                    onInspect={inspectCards}
                                    items={[
                                        { id: 'gl_steam_factory', sub: '2枚以上でコスト-1' },
                                        { id: 'gl_refinery', sub: '3枚以上でコスト-2' },
                                        { id: 'gl_locomotive_factory', sub: '5枚以上でコスト-3' },
                                    ]}
                                />
                                <p className="gd-figure-caption">温室も勝利点カード4枚以上でコスト-2になります</p>
                            </div>
                        </div>

                        <div className="gd-feature-block">
                            <div className="gd-feature-head">
                                <Robot size={18} />
                                機械人形
                            </div>
                            <p className="gd-p">
                                「機械人形」を建設すると、その場で機械人形コマを1体得ます。
                                <strong>建てたラウンドからすぐ使え、給料日の賃金もかからず、人間の労働者上限（5人）にも数えません。</strong>
                                機械人形の建物カード自体は売却不可・配置不可です。
                            </p>
                            <div className="gd-figure">
                                <ShowcaseCards
                                    edition="glory"
                                    onInspect={inspectCards}
                                    items={[
                                        { id: 'gl_automaton', sub: '建設時に機械人形+1体' },
                                        { id: 'gl_relic', sub: '建設時に勝利点カード+2枚' },
                                        { id: 'gl_game_cafe', sub: '残労働者0体なら$10、残れば$5' },
                                    ]}
                                />
                            </div>
                        </div>

                        <div className="gd-feature-block">
                            <div className="gd-feature-head">
                                <span className="gd-piece-row" style={{ minHeight: 0, gap: 2 }}>
                                    <Meeple color={SEAT_COLORS[0]} size={15} />
                                    <Meeple color={SEAT_COLORS[0]} size={15} />
                                </span>
                                労働者2体配置とモダニズム建設
                            </div>
                            <p className="gd-p">
                                綿花農場・炭鉱・転送装置は、手元から労働者（機械人形を含む）を<strong>2体同時に配置</strong>して使います。
                                また「モダニズム建設」を職場として使って建物を建てるときは、消費財1枚をコスト2枚分として支払えます（奇数のコストは消費財だけで1枚多く払うことも可）。
                            </p>
                            <div className="gd-figure">
                                <ShowcaseCards
                                    edition="glory"
                                    onInspect={inspectCards}
                                    items={[
                                        { id: 'gl_cotton_farm', sub: '2体配置→消費財5枚' },
                                        { id: 'gl_coal_mine', sub: '2体配置→建物5枚' },
                                        { id: 'gl_modernism_construction', sub: '消費財が2コスト分に' },
                                    ]}
                                />
                            </div>
                        </div>
                    </>
                );

            case 'scoring':
                return (
                    <>
                        <p className="gd-p">
                            第9ラウンド終了後、次の合計が最も高いプレイヤーの勝利です。
                        </p>
                        <div className="gd-figure">
                            <div className="gd-score-grid">
                                <div className="gd-score-item">
                                    <TagFactory size={20} />
                                    <div>
                                        <b>建物の資産価値</b>
                                        <span>所有建物の点数合計</span>
                                    </div>
                                </div>
                                <div className="gd-score-item">
                                    <TagFarm size={20} />
                                    <div>
                                        <b>終了時ボーナス</b>
                                        <span>条件達成建物の加点</span>
                                    </div>
                                </div>
                                <div className="gd-score-item">
                                    <Coin size={20} />
                                    <div>
                                        <b>所持金</b>
                                        <span>$1 ＝ 1点</span>
                                    </div>
                                </div>
                                {(edition === 'mecenat' || edition === 'glory') && (
                                    <div className="gd-score-item">
                                        <VpCard size={20} />
                                        <div>
                                            <b>勝利点カード</b>
                                            <span>
                                                3枚ごとに10点・端数1点
                                                {edition === 'mecenat' ? '（会計事務所で2倍）' : ''}
                                            </span>
                                        </div>
                                    </div>
                                )}
                                <div className="gd-score-item is-minus">
                                    <DebtCard size={20} />
                                    <div>
                                        <b>未払い賃金</b>
                                        <span>
                                            1枚につき -3点
                                            {edition === 'base'
                                                ? '（法律事務所で5枚免除）'
                                                : edition === 'tokyo'
                                                    ? '（永田町で合計5枚まで免除）'
                                                    : ''}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <p className="gd-note">
                            <Shovel size={15} /> 同点の場合は、終了時のスタートプレイヤー（またはスタートプレイヤーから手番順が近いプレイヤー）が上位になります。
                        </p>
                    </>
                );
        }
    };

    return (
        <Desk title="遊び方" onBack={onBack} action={
            <button type="button" className="gd-toc-button" aria-label="目次を開く"
                onClick={()=>{playClick();setTocOpen(true)}}>目次</button>
        }>
            <div className="gd-root" ref={rootRef}>
                <div className="gd-editions" role="group" aria-label="作品を選ぶ">
                    {EDITION_ORDER.map(key => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={edition === key}
                            onClick={() => {
                                if (edition !== key) playClick();
                                setEdition(key);
                            }}
                        >
                            {EDITION_LABELS[key]}
                        </button>
                    ))}
                </div>

                <p className="gd-lead">
                    <strong>{EDITION_LABELS[edition]}（{EDITION_CARDS[edition].length}種・{EDITION_CARDS[edition].reduce((sum,c)=>sum+c.definition.copies,0)}枚）</strong>　{EDITION_LEAD[edition].summary}
                </p>

                <div className="gd-search-wrap">
                    <span className="gd-search-icon" aria-hidden="true">
                        <IconSearch size={18} />
                    </span>
                    <input
                        type="search"
                        className="gd-search"
                        aria-label="遊び方を検索"
                        placeholder="ルール・用語を検索"
                        value={query}
                        onChange={event => setQuery(event.target.value)}
                    />
                    {query && (
                        <button
                            type="button"
                            className="gd-search-clear"
                            aria-label="検索をクリア"
                            onClick={() => {
                                playClick();
                                setQuery('');
                            }}
                        >
                            ×
                        </button>
                    )}
                </div>

                {queryKey && (
                    <div className="gd-search-status" role="status">
                        <span>{visibleTopics.length}件の項目が一致しました</span>
                    </div>
                )}

                {otherEditionHints.length > 0 && (
                    <div className="gd-other-editions">
                        <span>他の作品のルールに一致：</span>
                        {otherEditionHints.map(hint => (
                            <button
                                key={hint.edition}
                                type="button"
                                className="gd-other-btn"
                                onClick={() => {
                                    playClick();
                                    setEdition(hint.edition);
                                }}
                            >
                                {EDITION_LABELS[hint.edition]}へ切替（{hint.count}）
                            </button>
                        ))}
                    </div>
                )}

                {!queryKey && (
                    <nav className="gd-toc" aria-label="目次">
                        <h2 className="desk-section" style={{ marginTop: 4 }}>目次</h2>
                        <ol className="gd-toc-grid">
                            {TOPICS.map((topic, idx) => (
                                <li key={topic.id}>
                                    <button
                                        type="button"
                                        className="gd-toc-btn"
                                        onClick={() => jumpToTopic(topic.id)}
                                    >
                                        <span className="gd-toc-num">{idx + 1}</span>
                                        <span>{topic.shortTitle}</span>
                                    </button>
                                </li>
                            ))}
                        </ol>
                    </nav>
                )}

                {visibleTopics.length === 0 ? (
                    <div className="gd-empty">
                        <p>「{query}」に一致する項目が見つかりませんでした。</p>
                        <button
                            type="button"
                            className="desk-secondary"
                            onClick={() => {
                                playClick();
                                setQuery('');
                            }}
                        >
                            検索をクリア
                        </button>
                    </div>
                ) : (
                    <div className="gd-sections">
                        {visibleTopics.map(topic => {
                            const num = TOPICS.findIndex(t => t.id === topic.id) + 1;
                            const relatedTopics = topic.related
                                .map(relId => TOPICS.find(t => t.id === relId))
                                .filter((t): t is TopicMeta => t !== undefined);

                            return (
                                <section
                                    key={topic.id}
                                    id={`gd-topic-${topic.id}`}
                                    className="gd-topic"
                                    data-highlight={highlightId === topic.id}
                                >
                                    <div className="gd-topic-head">
                                        <span className="gd-topic-num">{num}</span>
                                        <h2>{topic.title}</h2>
                                    </div>

                                    {renderTopicBody(topic.id)}

                                    <div className="gd-related" aria-label="関連項目">
                                        <span className="gd-related-label">関連項目</span>
                                        {relatedTopics.map(rel => (
                                            <button
                                                key={rel.id}
                                                type="button"
                                                className="gd-related-btn"
                                                onClick={() => jumpToTopic(rel.id)}
                                            >
                                                → {rel.shortTitle}
                                            </button>
                                        ))}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                )}

                <section className="gd-manual-box">
                    <h2>紙の説明書</h2>
                    <p className="gd-note">
                        収録している見開き2点を拡大して読めます。
                    </p>
                    <button
                        type="button"
                        className="desk-secondary"
                        onClick={() => {
                            playClick();
                            onManual();
                        }}
                    >
                        紙の説明書を見る
                    </button>
                </section>
            </div>



            {tocOpen && (
                <Sheet title="目次" onClose={() => setTocOpen(false)}>
                    <ol className="gd-sheet-list">
                        {TOPICS.map((topic, idx) => (
                            <li key={topic.id} className="desk-row">
                                <button
                                    type="button"
                                    onClick={() => jumpToTopic(topic.id)}
                                >
                                    {idx + 1}. {topic.title}
                                </button>
                            </li>
                        ))}

                    </ol>
                </Sheet>
            )}

            <CardDetailModal
                cards={modalState?.cards ?? []}
                index={modalState?.index ?? null}
                onChangeIndex={nextIndex =>
                    setModalState(prev => (prev ? { ...prev, index: nextIndex } : null))
                }
                onClose={() => setModalState(null)}
            />
        </Desk>
    );
}
