// ============================================================
// tutorialSteps.ts — チュートリアル（4人戦・あなた＋CPU3人）の案内を、いまの局面から決める
// 配りに左右されないよう、台本ではなく局面（手番・職場の空き・手札・給料日）を見て案内を選ぶ。
// ゲームの状態は読むだけで、書き換えない。
// ============================================================
import { getCardDef } from '../cards';
import {
    canPlaceOwnedWorkplace, canPlacePublicWorkplace, getConstructionCost, getWagePerWorker, isConsumable,
} from '../game';
import type { GameState } from '../types';

export type TutorialStepId =
    | 'welcome' | 'tour-workplaces' | 'tour-hand' | 'tour-status'
    | 'wait-first' | 'wait'
    | 'place-build' | 'place-draw' | 'place-school' | 'place-own'
    | 'build-select' | 'build-discard' | 'discard'
    | 'payday' | 'payday-info' | 'cleanup'
    | 'finish';

/** 「次へ」で進める説明。押すまで同じ案内を出し続ける */
export const MANUAL_STEPS: readonly TutorialStepId[] = ['welcome', 'tour-workplaces', 'tour-hand', 'tour-status', 'payday-info', 'finish'];
/** 最初に続けて出す説明（「1 / 4」のように番号を振る） */
export const TOUR_STEPS: readonly TutorialStepId[] = ['welcome', 'tour-workplaces', 'tour-hand', 'tour-status'];

export interface TutorialView {
    id: TutorialStepId;
    title: string;
    body: string;
    /** 光らせる場所（CSS セレクタ。カンマ区切りで、最初に見えたものを使う） */
    target?: string;
    /** 枠の意味：action＝ここを触る（ミントの縁）、area＝説明しているだけの場所（淡い細線） */
    focus: 'action' | 'area';
    /** 「次へ」で進める説明か */
    manual: boolean;
}

/** 案内が終わるラウンド（このラウンドの労働フェーズに入ったら「ここからは自由に」） */
export const TUTORIAL_FREE_ROUND = 4;

const SEL = {
    workplaces: '.workplaces-area',
    hand: '.hand-fan',
    status: '.ph-topbar-right, .my-status-panel',
    round: '.ph-topbar-left, .my-status-panel',
};

/** いま置ける公共職場（ゲーム側の判定をそのまま使う） */
function placeablePublic(G: GameState, pid: string, effect: string) {
    const p = G.players[pid];
    return G.publicWorkplaces.find(w => w.specialEffect === effect && canPlacePublicWorkplace(G, p, w)) ?? null;
}

/** 大工で建てられる建物（コスト＝ほかの手札を捨てる枚数） */
export function buildableCards(G: GameState, pid: string, costReduction = 0): string[] {
    const p = G.players[pid];
    if (!p) return [];
    const names = p.hand
        .filter(c => !isConsumable(c) && c.defId !== 'HIDDEN')
        .filter(c => getConstructionCost(p, c.defId, costReduction) <= p.hand.length - 1)
        .map(c => getCardDef(c.defId).name);
    return [...new Set(names)];
}

/** 自分の建物のうち、いま労働者を置けるもの */
function usableOwnBuilding(G: GameState, pid: string): { uid: string; name: string } | null {
    const p = G.players[pid];
    const slot = p?.buildings.find(b => canPlaceOwnedWorkplace(G, p, b));
    return slot ? { uid: slot.card.uid, name: getCardDef(slot.card.defId).name } : null;
}

const wpSel = (id: string) => `[data-workplace-id="${id.replace(/"/g, '\\"')}"]`;

/**
 * いまの局面で出す案内。acked は「次へ」を押した説明の一覧。
 * 案内を閉じた・ゲームが終わったときは null。
 */
export function tutorialStep(G: GameState, me: string, isMyTurn: boolean, acked: readonly string[]): TutorialView | null {
    if (acked.includes('finish') || G.phase === 'gameEnd') return null;
    const player = G.players[me];
    if (!player) return null;
    const manual = (id: TutorialStepId, title: string, body: string, target?: string): TutorialView | null =>
        acked.includes(id) ? null : { id, title, body, target, focus: 'area', manual: true };

    const intro = manual('welcome', 'ナショナルエコノミーへようこそ',
        'あなた（いちばん下）と CPU 3人の、4人で遊ぶ練習対戦です。労働者を職場に置いてカードやお金を集め、建物を建てていきます。9ラウンド後に点数がいちばん高い人の勝ちです。')
        ?? manual('tour-workplaces', '職場', 'ここに並んでいるのが[[職場]]です。労働者を1人置くと、その職場に書かれたことができます。1人しか置けない職場は、先に置いた人のものです。', SEL.workplaces)
        ?? manual('tour-hand', '手札', '[[手札]]には建物カードと消費財（建てるときの支払いに使えるカード）があります。建物を建てると点数になり、あなた専用の職場にもなります。', SEL.hand)
        ?? manual('tour-status', 'お金と労働者', `いまの[[所持金]]と[[労働者]]です。ラウンドの終わりには、労働者1人につき給料（いまは $${getWagePerWorker(G.round)}）を払います。`, SEL.status);
    if (intro) return intro;

    const wage = getWagePerWorker(G.round);

    // 自分が答える場面（建てるカード選び・捨て札・給料日・手札整理）
    if (isMyTurn && G.phase === 'build' && G.buildState) {
        const names = buildableCards(G, me, G.buildState.costReduction).slice(0, 3).map(n => `[[${n}]]`).join('・');
        return {
            id: 'build-select', title: '建てる建物を選ぶ',
            body: `手札から建てる建物を1枚選びます。カード左上の数字がコストで、その枚数だけほかの手札を捨てて払います。いまなら${names}が建てられます。`,
            target: SEL.hand, focus: 'area', manual: false,
        };
    }
    if (isMyTurn && G.phase === 'discard' && G.discardState) {
        const ds = G.discardState;
        if (ds.callbackAction === 'build_cost' || ds.callbackAction === 'dual_build_cost') {
            return { id: 'build-discard', title: 'コストを払う', body: `捨てる手札を ${ds.count} 枚選んで確定してください。使わなそうな建物や消費財から捨てるのがおすすめです。`, target: SEL.hand, focus: 'area', manual: false };
        }
        return { id: 'discard', title: '手札を捨てる', body: `${ds.reason || '手札を選んで'}（${ds.count}枚）。選んだら確定してください。`, target: SEL.hand, focus: 'area', manual: false };
    }
    if (G.phase === 'payday' && G.paydayState) {
        const ps = G.paydayState.playerStates[me];
        if (isMyTurn && ps && !ps.confirmed) {
            const total = ps.totalWage || wage * player.workers;
            const short = total > player.money;
            return {
                id: 'payday', title: '給料日',
                body: short
                    ? `給料は $${total}、所持金は $${player.money} で足りません。建物を売ってお金にするか、足りない分は未払い賃金（1枚につき −3点）になります。`
                    : `ラウンドの終わりです。労働者 ${player.workers} 人 × $${G.paydayState.wagePerWorker} = $${total} を払います。払ったお金は「家計」に入り、売る職場の売上になります。`,
                target: SEL.status, focus: 'area', manual: false,
            };
        }
    }
    if (G.phase === 'cleanup' && G.cleanupState && isMyTurn) {
        return { id: 'cleanup', title: '手札の上限', body: `手札は ${player.maxHandSize} 枚までです。多い分を選んで捨ててください。`, target: SEL.hand, focus: 'area', manual: false };
    }

    if (G.phase !== 'work') return null;

    if (G.round >= TUTORIAL_FREE_ROUND) {
        return manual('finish', 'ここからは自由に',
            '基本はこれで全部です。点数は「建物の点（＋一部の建物のボーナス）＋所持金−未払い賃金×3」。ラウンドが進むと給料が上がるので、お金を稼げる建物と労働者の数のバランスを考えてみてください。メニューの「遊び方」でいつでもルールを見られます。');
    }

    // 給料日は、所持金が足りれば操作なしで済むことがある。第2ラウンドの初めに必ず一度説明する
    if (G.round >= 2) {
        const paid = getWagePerWorker(G.round - 1);
        const info = manual('payday-info', '給料日のしくみ',
            `ラウンドの終わりは[[給料日]]。労働者1人につき $${paid}（このラウンドは $${wage}）を払い、そのお金は[[家計]]に入ります。足りないときは建物を売るか、足りない分が未払い賃金（1枚 −3点）になります。`,
            SEL.status);
        if (info) return info;
    }

    if (!isMyTurn) {
        const placedAny = player.availableWorkers < player.workers;
        return placedAny || G.round > 1
            ? { id: 'wait', title: 'ほかの人の番', body: '順番に1人ずつ労働者を置いていきます。ほかの人が先に使った職場には、あなたは置けません。', focus: 'area', manual: false }
            : { id: 'wait-first', title: 'CPUの番', body: 'スタートプレイヤー（シャベルの印）から順に置きます。あなたの番が来るまで待ちましょう。', focus: 'area', manual: false };
    }

    const buildable = buildableCards(G, me);
    const carpenter = placeablePublic(G, me, 'build');
    if (carpenter && buildable.length > 0) {
        return {
            id: 'place-build', title: '大工で建物を建てる',
            body: `大工に置くと建物を1つ建てられます。いまなら「${buildable[0]}」が建てられます。囲んだ[[大工]]を押して[[ここに置く]]を選んでください。`,
            target: wpSel(carpenter.id), focus: 'action', manual: false,
        };
    }
    const own = usableOwnBuilding(G, me);
    if (own) {
        return {
            id: 'place-own', title: '自分の建物を使う',
            body: `建てた建物はあなた専用の職場です。囲んだ[[${own.name}]]に労働者を置いてみましょう（ほかの人は使えません）。`,
            target: `[data-building-uid="${own.uid}"]`, focus: 'action', manual: false,
        };
    }
    const school = placeablePublic(G, me, 'hire_worker');
    if (G.round >= 2 && school && player.money >= wage * (player.workers + 1)) {
        return {
            id: 'place-school', title: '学校で労働者を増やす',
            body: '[[学校]]に置くと、次のラウンドから労働者が1人増えます。置ける回数が増えますが、そのぶん給料も増えます。',
            target: wpSel(school.id), focus: 'action', manual: false,
        };
    }
    const anyCarpenterFree = G.publicWorkplaces.some(w => w.specialEffect === 'build' && w.workers.length === 0);
    return {
        id: 'place-draw', title: '鉱山でカードを引く',
        body: anyCarpenterFree
            ? 'いまは建てられる建物がないので、[[鉱山]]でカードを1枚引きましょう。鉱山は何人でも置けます。'
            : '大工はもう埋まっています。[[鉱山]]でカードを1枚引きましょう。鉱山は何人でも置けます。',
        target: wpSel('mine'), focus: 'action', manual: false,
    };
}
