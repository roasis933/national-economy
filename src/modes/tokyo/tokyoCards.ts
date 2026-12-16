// ============================================================
// tokyoCards.ts — ナショナルエコノミー：TOKYO 全28種・72枚カード定義
// GPT-6.3 Astra Medium レビュー反映済み
// ============================================================
import type { TokyoCard, TokyoCardDef, TokyoPlayerState } from './tokyoTypes';

export const TOKYO_CONSUMABLE_DEF_ID = '__consumable__';
export const TOKYO_CONSUMABLE_NAME = '消費財';
export const TOKYO_CARD_BACK_IMAGE = '/cards/tokyo/tokyo_back.png';
export const TOKYO_SHINJUKU_IMAGE = '/cards/tokyo/shinjuku_station.png';

/** 霞が関でコピー不可のカードID */
export const KASUMIGASEKI_FORBIDDEN_IDS = new Set<string>([
    'tk_kasumigaseki',
    'tk_yamanote',
    'tk_roppongi',
    'tk_towaman',
]);

export const TOKYO_CARD_DEFS: TokyoCardDef[] = [
    // ============================================================
    // コスト 1 (計18枚)
    // ============================================================
    {
        id: 'tk_nerima_farm',
        name: '練馬の畑',
        cost: 1,
        vp: 6,
        copies: 5,
        tags: ['farm'],
        unsellable: false,
        effectText: '消費財を2枚引く',
        flavorTag: '都内農園',
        image: '/cards/tokyo/nerima_farm.png',
    },
    {
        id: 'tk_jiro',
        name: 'ラーメン二郎',
        cost: 1,
        vp: 8,
        copies: 4,
        tags: ['farm'],
        unsellable: false,
        effectText: '消費財を2枚引く（解決前に手札が0枚なら4枚引く）',
        flavorTag: '空腹マシマシ',
        featured: true,
        image: '/cards/tokyo/ramen_jiro.png',
    },
    {
        id: 'tk_soba',
        name: '立ち食いそば',
        cost: 1,
        vp: 8,
        copies: 2,
        tags: [],
        unsellable: false,
        effectText: '手札を1枚捨て、家計から$8を得る',
        flavorTag: '駅前ファスト',
        image: '/cards/tokyo/tachigui_soba.png',
    },
    {
        id: 'tk_shimokitazawa',
        name: '下北沢の古着屋',
        shortName: '下北沢古着屋',
        cost: 1,
        vp: 6,
        copies: 5,
        tags: [],
        unsellable: false,
        effectText: '建物を1つ建てる。その後、消費財を1枚引く',
        flavorTag: 'サブカル拠点',
        image: '/cards/tokyo/shimokitazawa.png',
    },
    {
        id: 'tk_info_leak',
        name: '情報流出',
        cost: 1,
        vp: 8,
        copies: 2,
        tags: [],
        unsellable: false,
        effectText: '建物カードを3枚引く。その後、自分の手札をすべて公開し、1枚捨てる',
        flavorTag: 'USB紛失',
        featured: true,
        image: '/cards/tokyo/info_leak.png',
    },

    // ============================================================
    // コスト 2 (計17枚)
    // ============================================================
    {
        id: 'tk_ota_factory',
        name: '大田区の町工場',
        shortName: '大田区町工場',
        cost: 2,
        vp: 12,
        copies: 7,
        tags: ['factory'],
        unsellable: false,
        effectText: '【建設時】農業の建物を所有しているなら建設コスト-1 / 【職場】手札を2枚捨て、建物カードを4枚引く',
        flavorTag: '下町モノづくり',
        image: '/cards/tokyo/ota_factory.png',
    },
    {
        id: 'tk_toyosu',
        name: '豊洲市場',
        cost: 2,
        vp: 12,
        copies: 4,
        tags: ['farm'],
        unsellable: false,
        effectText: '手札に消費財があるなら消費財を3枚引く / 無いなら2枚引く',
        flavorTag: '東京の台所',
        image: '/cards/tokyo/toyosu_market.png',
    },
    {
        id: 'tk_shibuya_scramble',
        name: '渋谷スクランブル',
        shortName: '渋谷スクランブル',
        cost: 2,
        vp: 10,
        copies: 2,
        tags: [],
        unsellable: false,
        effectText: '手札を1枚捨て、家計から$16を得る。未払い賃金トークンを1枚受ける',
        flavorTag: '炎上商法',
        featured: true,
        image: '/cards/tokyo/shibuya_scramble.png',
    },
    {
        id: 'tk_nagatacho',
        name: '永田町',
        cost: 2,
        vp: 8,
        copies: 2,
        tags: [],
        unsellable: true,
        effectText: '終了時:未払い賃金を最大5枚まで免除（複数所有しても合計5枚まで）',
        flavorTag: '謝罪会見',
        featured: true,
        image: '/cards/tokyo/nagatacho.png',
    },
    {
        id: 'tk_akihabara',
        name: '秋葉原電気街',
        shortName: '秋葉原',
        cost: 2,
        vp: 10,
        copies: 2,
        tags: ['factory'],
        unsellable: false,
        effectText: '建物カードを1枚引き、消費財を1枚引く（解決前に手札が0枚なら消費財を2枚引く）',
        flavorTag: 'パーツ買い出し',
        image: '/cards/tokyo/akihabara.png',
    },

    // ============================================================
    // コスト 3 (計14枚)
    // ============================================================
    {
        id: 'tk_kasumigaseki',
        name: '霞が関',
        cost: 3,
        vp: 12,
        copies: 2,
        tags: [],
        unsellable: false,
        effectText: '他プレイヤーが所有する印刷コスト4以下の職場1つの配置効果を実行（使用済み可。霞が関・山手線・六本木ヒルズ・タワマン再開発は不可）',
        flavorTag: '省庁リーク',
        featured: true,
        image: '/cards/tokyo/kasumigaseki.png',
    },
    {
        id: 'tk_yamanote',
        name: '山手線',
        cost: 3,
        vp: 14,
        copies: 3,
        tags: ['factory'],
        unsellable: false,
        effectText: '自分の他の職場に置かれた労働者1体を手元に戻し再使用可＋建物カードを1枚引く（各プレイヤー1Rに1回まで）',
        flavorTag: '環状2連射',
        featured: true,
        image: '/cards/tokyo/yamanote_line.png',
    },
    {
        id: 'tk_roppongi',
        name: '六本木ヒルズ',
        cost: 3,
        vp: 14,
        copies: 2,
        tags: [],
        unsellable: false,
        effectText: '未使用の売却済み職場1つ（六本木ヒルズ除く）を資産価値の半額（切上）を銀行に払い買収（当R使用不可。対象なしなら家計から$8）',
        flavorTag: '敵対的TOB',
        featured: true,
        image: '/cards/tokyo/roppongi_hills.png',
    },
    {
        id: 'tk_towaman',
        name: 'タワマン再開発',
        shortName: 'タワマン再開発',
        cost: 3,
        vp: 12,
        copies: 3,
        tags: [],
        unsellable: false,
        effectText: '未使用の自分の売却可能建物1つを解体（捨て札）し、解体元の印刷コスト+3以下の建物を手札から無料で1つ建設する',
        flavorTag: 'スクラップ＆ビルド',
        featured: true,
        image: '/cards/tokyo/towaman.png',
    },
    {
        id: 'tk_yoyogi',
        name: '代々木公園',
        cost: 3,
        vp: 14,
        copies: 2,
        tags: ['farm'],
        unsellable: false,
        effectText: '手札が5枚になるまで消費財を引く',
        flavorTag: '都心のオアシス',
        image: '/cards/tokyo/yoyogi_park.png',
    },
    {
        id: 'tk_tsukiji',
        name: '築地場外',
        cost: 3,
        vp: 14,
        copies: 2,
        tags: ['farm'],
        unsellable: false,
        effectText: '手札の消費財1枚につき家計から$4を得る（最大$20）',
        flavorTag: 'インバウンド飯',
        image: '/cards/tokyo/tsukiji.png',
    },

    // ============================================================
    // コスト 4 (計11枚)
    // ============================================================
    {
        id: 'tk_keihin',
        name: '京浜工業地帯',
        cost: 4,
        vp: 20,
        copies: 3,
        tags: ['factory'],
        unsellable: false,
        effectText: '手札を3枚捨て、建物カードを6枚引く',
        flavorTag: '臨海重工業',
        image: '/cards/tokyo/keihin_industrial.png',
    },
    {
        id: 'tk_marunouchi',
        name: '丸の内オフィス',
        shortName: '丸の内',
        cost: 4,
        vp: 16,
        copies: 2,
        tags: [],
        unsellable: false,
        effectText: '建物を2つ同時に建てる（手札が無くなったら建物カードを3枚引く）',
        flavorTag: '大手デベロッパー',
        featured: true,
        image: '/cards/tokyo/marunouchi.png',
    },
    {
        id: 'tk_kabukicho',
        name: '歌舞伎町',
        cost: 4,
        vp: 20,
        copies: 2,
        tags: [],
        unsellable: false,
        effectText: '手札を2枚捨て、家計から$22を得る（解決後に手札が0枚なら消費財を2枚引く）',
        flavorTag: '眠らない街',
        image: '/cards/tokyo/kabukicho.png',
    },
    {
        id: 'tk_shibuya_startup',
        name: '渋谷スタートアップ',
        shortName: 'スタートアップ',
        cost: 4,
        vp: 18,
        copies: 2,
        tags: ['factory'],
        unsellable: false,
        effectText: '建物カードを2枚引く。このRの自分の賃金総額を-$6軽減（各プレイヤー1R最大$6まで）',
        flavorTag: '業務自動化',
        image: '/cards/tokyo/shibuya_startup.png',
    },
    {
        id: 'tk_bigsight',
        name: 'ビッグサイト',
        cost: 4,
        vp: 20,
        copies: 2,
        tags: [],
        unsellable: true,
        effectText: '終了時:手札に消費財が4枚以上あるなら+22点',
        flavorTag: '戦利品帰還',
        image: '/cards/tokyo/bigsight.png',
    },

    // ============================================================
    // コスト 5〜9 (計12枚)
    // ============================================================
    {
        id: 'tk_ginza',
        name: '銀座',
        cost: 5,
        vp: 24,
        copies: 2,
        tags: [],
        unsellable: false,
        effectText: '手札を2枚捨て、家計から$26を得る',
        flavorTag: '最高峰の商業地',
        image: '/cards/tokyo/ginza.png',
    },
    {
        id: 'tk_haneda',
        name: '羽田空港',
        cost: 6,
        vp: 26,
        copies: 2,
        tags: ['factory'],
        unsellable: false,
        effectText: '【建設時】所有する工業の建物1つにつき建設コスト-1（最低2） / 【職場】建物カードを4枚引く',
        flavorTag: '空の玄関口',
        featured: true,
        image: '/cards/tokyo/haneda_airport.png',
    },
    {
        id: 'tk_ueno_zoo',
        name: '上野動物園',
        cost: 5,
        vp: 22,
        copies: 1,
        tags: [],
        unsellable: true,
        effectText: '終了時:所有する農業の建物が3つ以上あるなら+24点',
        flavorTag: 'パンダ特需',
        image: '/cards/tokyo/ueno_zoo.png',
    },
    {
        id: 'tk_shutoko',
        name: '首都高',
        cost: 5,
        vp: 24,
        copies: 1,
        tags: [],
        unsellable: true,
        effectText: '終了時:所有する工業の建物が3つ以上あるなら+24点',
        flavorTag: '都市動脈',
        image: '/cards/tokyo/shutoko.png',
    },
    {
        id: 'tk_azabudai',
        name: '麻布台ヒルズ',
        cost: 5,
        vp: 22,
        copies: 2,
        tags: [],
        unsellable: true,
        effectText: '終了時:労働者が5人なら+18点（さらにR6終了時点で5人だったなら+10点）',
        flavorTag: '大学救済ルート',
        featured: true,
        image: '/cards/tokyo/azabudai_hills.png',
    },
    {
        id: 'tk_skytree',
        name: '東京スカイツリー',
        shortName: 'スカイツリー',
        cost: 9,
        vp: 48,
        copies: 2,
        tags: [],
        unsellable: true,
        noFreeBuild: true,
        effectText: '【建設時】自分の所有する建物1つにつき建設コスト-1（最低1・無料建設不可）',
        flavorTag: '634mの覇権',
        featured: true,
        image: '/cards/tokyo/skytree.png',
    },
    {
        id: 'tk_tokyo_tower',
        name: '東京タワー',
        cost: 5,
        vp: 32,
        copies: 2,
        tags: [],
        unsellable: true,
        effectText: '得点のみで特に機能はありません',
        flavorTag: '王道ランドマーク',
        image: '/cards/tokyo/tokyo_tower.png',
    },
];

const TOKYO_CARD_MAP = new Map<string, TokyoCardDef>(
    TOKYO_CARD_DEFS.map(d => [d.id, d]),
);

export function isTokyoConsumable(card: TokyoCard): boolean {
    return card.defId === TOKYO_CONSUMABLE_DEF_ID;
}

export function getTokyoCardDef(defId: string): TokyoCardDef {
    if (defId === TOKYO_CONSUMABLE_DEF_ID) {
        return {
            id: TOKYO_CONSUMABLE_DEF_ID,
            name: TOKYO_CONSUMABLE_NAME,
            cost: 0,
            vp: 0,
            copies: 0,
            tags: [],
            unsellable: false,
            effectText: '消費財',
            image: '/cards/paper_png/consumable.png',
        };
    }
    const def = TOKYO_CARD_MAP.get(defId);
    if (!def) throw new Error(`Unknown TOKYO card defId: ${defId}`);
    return def;
}

/** TOKYOの変動建設コスト計算 */
export function getTokyoConstructionCost(
    p: TokyoPlayerState,
    defId: string,
    costReduction = 0,
): number {
    const def = getTokyoCardDef(defId);
    let base = def.cost;

    if (def.id === 'tk_ota_factory') {
        const hasFarm = p.buildings.some(b => getTokyoCardDef(b.card.defId).tags.includes('farm'));
        if (hasFarm) base -= 1;
    } else if (def.id === 'tk_haneda') {
        const factoryCount = p.buildings.filter(b => getTokyoCardDef(b.card.defId).tags.includes('factory')).length;
        base = Math.max(2, base - factoryCount);
    } else if (def.id === 'tk_skytree') {
        base = Math.max(1, base - p.buildings.length);
    }

    const reduced = base - costReduction;
    if (def.id === 'tk_skytree') return Math.max(1, reduced);
    if (def.id === 'tk_haneda') return Math.max(2 - costReduction, Math.max(0, reduced));
    return Math.max(0, reduced);
}

/** 六本木ヒルズの買収価格（VPの半額・端数切上） */
export function getRoppongiBuyoutPrice(defId: string): number {
    return Math.ceil(getTokyoCardDef(defId).vp / 2);
}

/** 築地場外の獲得金額（消費財1枚につき$4、上限$20） */
export function getTsukijiIncome(p: TokyoPlayerState): number {
    const consumables = p.hand.filter(isTokyoConsumable).length;
    return Math.min(20, consumables * 4);
}

/** 変動コストの説明テキスト（図鑑・UIヒント用） */
export function getTokyoVariableCostText(card: TokyoCardDef): string | null {
    switch (card.id) {
        case 'tk_ota_factory':
            return '農業の建物を所有していれば建設コスト-1（コスト1）';
        case 'tk_haneda':
            return '所有する工業の建物1つにつき建設コスト-1（最低コスト2）';
        case 'tk_skytree':
            return '所有する建物1つにつき建設コスト-1（最低コスト1・無料建設不可）';
        default:
            return null;
    }
}
