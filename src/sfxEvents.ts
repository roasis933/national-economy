// ============================================================
// sfxEvents.ts – ゲームの状態（G）を前回と比べて、鳴らす効果音を決める
// 画面側だけで使う。G は読むだけで変えない。
// ============================================================
import type { GameState } from './types';
import type { SFXType } from './SoundManager';
import { cardSfxFamily, workplaceSfxFamily, type CardSfxFamily } from './sfxMap';

interface PlayerSnap {
    money: number;
    hand: number;
    debts: number;
    available: number;
    buildings: Map<string, string>; // uid → defId
}

export interface SfxSnapshot {
    round: number;
    phase: GameState['phase'];
    placementSeq: number;
    startPlayer: number;
    soldWorkplaces: Set<string>;
    players: Record<string, PlayerSnap>;
}

export interface SfxPlan {
    /** 鳴らす共通の音（鳴らす順。少しずつずらして鳴らす） */
    common: SFXType[];
    /** 重ねるカードの音（無ければ null） */
    card: CardSfxFamily | null;
    /** 主に動いたプレイヤー（CPU なら小さく鳴らすため） */
    actor: string | null;
}

export function takeSfxSnapshot(G: GameState): SfxSnapshot {
    const players: Record<string, PlayerSnap> = {};
    for (const [pid, p] of Object.entries(G.players)) {
        players[pid] = {
            money: p.money,
            hand: p.hand.length,
            debts: p.unpaidDebts,
            available: p.availableWorkers,
            buildings: new Map(p.buildings.map(b => [b.card.uid, b.card.defId])),
        };
    }
    return {
        round: G.round,
        phase: G.phase,
        placementSeq: G.lastPlacementEvent?.seq ?? 0,
        startPlayer: G.startPlayer,
        soldWorkplaces: new Set(G.publicWorkplaces.filter(w => w.fromBuilding).map(w => w.id)),
        players,
    };
}

/** 優先順位（前ほど大事、起きた順にも近い）。1回の変化で鳴らす共通の音は上位3つまで。
 *  自分が今した操作の手ごたえ（建てた・置いた）を先に鳴らす。
 *  ラウンド開始はこの数に含めず、いつも最後に鳴らす。 */
const MAX_COMMON = 3;
const PRIORITY: SFXType[] = [
    'build', 'place', 'sell', 'payday', 'debt', 'marker',
    'coin_many', 'coin_get', 'coin_pay', 'draw', 'discard', 'cancel',
];

/** 取り消し（cancelAction）ができる、選択中のフェーズ */
const CANCELABLE_PHASES: GameState['phase'][] = ['build', 'discard', 'designOffice', 'dualConstruction'];

export function planSfx(prev: SfxSnapshot | null, cur: GameState): SfxPlan {
    const none: SfxPlan = { common: [], card: null, actor: null };
    // 最初の表示・作り直し（再戦など）では鳴らさない
    if (!prev || cur.round < prev.round) return none;
    if (Object.keys(prev.players).length !== Object.keys(cur.players).length) return none;

    const found = new Set<SFXType>();
    let card: CardSfxFamily | null = null;
    let actor: string | null = null;
    const touch = (pid: string) => { if (actor === null) actor = pid; };

    const roundAdvanced = cur.round > prev.round;
    // 給料日：給料日の画面に入ったとき。全員が自動で払えて画面を通らずに次のラウンドへ進んだときも鳴らす
    if ((cur.phase === 'payday' && prev.phase !== 'payday') || (roundAdvanced && prev.phase !== 'payday')) {
        found.add('payday');
    }

    // 労働者を置いた
    const ev = cur.lastPlacementEvent;
    const seq = ev?.seq ?? 0;
    if (ev && seq > prev.placementSeq) {
        found.add('place');
        actor = ev.playerId;
        if (ev.moveName === 'placeWorker') {
            card = workplaceSfxFamily(cur.publicWorkplaces.find(w => w.id === ev.targetId));
        } else {
            // 使うと無くなる建物もあるので、見つからなければ前回の記録から引く
            const slot = cur.players[ev.playerId]?.buildings.find(b => b.card.uid === ev.targetId);
            card = cardSfxFamily(slot?.card.defId ?? prev.players[ev.playerId]?.buildings.get(ev.targetId));
        }
    }

    // 売却された建物（公共職場に増えた）
    for (const w of cur.publicWorkplaces) {
        if (w.fromBuilding && !prev.soldWorkplaces.has(w.id)) found.add('sell');
    }

    for (const [pid, p] of Object.entries(cur.players)) {
        const before = prev.players[pid];
        if (!before) continue;
        // 建てた建物（建物の音を優先して重ねる）
        let built = false;
        for (const b of p.buildings) {
            if (!before.buildings.has(b.card.uid)) {
                built = true;
                found.add('build');
                touch(pid);
                const fam = cardSfxFamily(b.card.defId);
                if (fam) card = fam;
            }
        }
        if (p.unpaidDebts > before.debts) { found.add('debt'); touch(pid); }
        const dm = p.money - before.money;
        if (dm >= 10) { found.add('coin_many'); touch(pid); }
        else if (dm > 0) { found.add('coin_get'); touch(pid); }
        else if (dm < 0) { found.add('coin_pay'); touch(pid); }
        const dh = p.hand.length - before.hand;
        if (dh > 0) { found.add('draw'); touch(pid); }
        else if (dh < 0 && !built) { found.add('discard'); touch(pid); }
        // 置いた労働者が戻った（選択中の画面で取り消した）
        if (cur.round === prev.round && seq === prev.placementSeq && p.availableWorkers > before.available
            && CANCELABLE_PHASES.includes(prev.phase) && cur.phase === 'work') {
            found.add('cancel');
            touch(pid);
        }
    }

    // 先手が移った（ラウンドの切り替わりで移る場合も、駒を動かす音として鳴らす）
    if (cur.startPlayer !== prev.startPlayer) found.add('marker');

    // 同じ出来事の重複を省く：給料の支払いは「給料日」、売却で入るお金は「レジ」で表す
    if (found.has('payday')) found.delete('coin_pay');
    if (found.has('sell')) { found.delete('coin_get'); found.delete('coin_many'); }

    const common = PRIORITY.filter(t => found.has(t)).slice(0, MAX_COMMON);
    if (roundAdvanced) common.push('round_start');
    // カードの音は、元になった「置いた」「建てた」の音が鳴るときだけ重ねる
    if (!common.includes('place') && !common.includes('build')) card = null;
    return { common, card, actor };
}
