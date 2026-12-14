// ============================================================
// メセナの学習AI（Copper）用の観測と合法手
// 研究側 glory-rl の mecenat/match.ts（a397fe5、ルール版 m1・観測 m1）の移植。
// 研究側の対局の枠（MecenatMatch）の prospective・describe・features と同じ順番・同じ値を、
// Web の状態 G から作る。一致は scripts/check-mecenat-parity.mjs で1手ごとに確かめる。
// 研究側の関門の対象（learnedObservation.ts など）とは別のファイルにし、グローリーの経路には触れない。
// ============================================================
import { INVALID_MOVE } from 'boardgame.io/core';
import { NationalEconomy, isConsumable, canPlacePublicWorkplace, canPlaceOwnedWorkplace, calculateScores,
    getWagePerWorker } from './game';
import { getCardDef, getDeckDefs } from './cards';
import { getMecenatEarthConstructionTotalCost } from './mecenat_rules';
import { decide, type Net } from './learnedPolicy';
import type { GameState } from './types';

export type MecenatMove = [name: string, arg?: string | number];
export interface MecenatCandidate { move: MecenatMove; feature: number[] }

export const MECENAT_RULESET = 'm1';
export const MECENAT_OBSERVATION = 'm1';

/** カードの辞書（観測と候補の特徴の順番）。 */
export const MECENAT_CARDS: readonly string[] = ['__consumable__', ...getDeckDefs('mecenat').map(d => d.id)];
/** 公共の職場（建物由来でないもの）。carpenter_2・carpenter_3 は carpenter に寄せる。 */
const PUBLIC_WORKPLACES: readonly string[] = ['quarry', 'mine', 'school', 'carpenter', 'stall', 'market',
    'high_school', 'supermarket', 'university', 'dept_store', 'vocational', 'expo'];
const MOVE_NAMES: readonly string[] = [
    'placeWorker', 'placeWorkerOnBuilding', 'selectBuildCard', 'confirmBuildSelection',
    'toggleDiscard', 'confirmDiscard', 'togglePaydaySell', 'confirmPaydaySell',
    'confirmPayday', 'toggleDualCard', 'confirmDualConstruction',
];
const ACTION_TARGETS: readonly string[] = [...MECENAT_CARDS, ...PUBLIC_WORKPLACES];
const PHASES = ['work', 'build', 'discard', 'payday', 'cleanup', 'dualConstruction'];
const DISCARD_ACTIONS = ['build_cost', 'dual_build_cost', 'draw', 'mc_discard_money', 'sell'];
const BUILD_ACTIONS = ['build', 'mc_shrine_carpenter', 'mc_architecture_firm', 'mc_prefab_builder', 'mc_earth_construction'];
const MOVES = NationalEconomy.moves as Record<string, (context: any, arg?: string | number) => unknown>;

/** 観測の長さ（m1）。モデルの入力の大きさと照合する。 */
export const MECENAT_OBSERVATION_SIZE = (() => {
    const C = MECENAT_CARDS.length;
    return 7 + PHASES.length + 2 * C + 4 * (10 + 2 * C) + 1 + 2 * C + PUBLIC_WORKPLACES.length * 5 + C
        + 2 + DISCARD_ACTIONS.length + C + BUILD_ACTIONS.length + 2 + 5 + C + 1 + 7;
})();

/** Web の大工の2・3枠の ID は末尾に空白を含む（'carpenter_2 '）。 */
function workplaceKey(id: string): string { return id.trim().replace(/_\d+$/, ''); }

function pushCounts(x: number[], ids: readonly string[]): void {
    const start = x.length;
    for (let i = 0; i < MECENAT_CARDS.length; i++) x.push(0);
    for (const id of ids) {
        const index = MECENAT_CARDS.indexOf(id);
        if (index === -1) throw new Error('Unknown card ' + id);
        x[start + index] += 0.25;
    }
}

function clonePlain<T>(value: T): T {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(clonePlain) as T;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as object)) out[key] = clonePlain((value as Record<string, unknown>)[key]);
    return out as T;
}

/** 試しの状態の上で手を打ち、エンジンが受け付けるかを見る（本物の状態は変えない）。 */
function allows(G: GameState, actor: number, move: MecenatMove): boolean {
    const trial = clonePlain({ ...G, log: [], stats: undefined });
    const ctx = { numPlayers: 4, currentPlayer: String(actor), playOrderPos: actor };
    const events = { endTurn: () => undefined, setActivePlayers: () => undefined };
    const fn = MOVES[move[0]];
    if (!fn) throw new Error('Unknown move ' + move[0]);
    return fn({ G: trial, ctx, events, playerID: String(actor) }, move[1]) !== INVALID_MOVE;
}

function prospective(G: GameState, actor: number): MecenatMove[] {
    const g = G;
    const p = g.players[actor];
    const hand = p.hand.map((_, i) => i);
    if (g.phase === 'work') {
        const publicMoves: MecenatMove[] = g.publicWorkplaces
            .filter(w => canPlacePublicWorkplace(g, p, w))
            .map(w => ['placeWorker', w.id]);
        return publicMoves.concat(p.buildings.filter(b => canPlaceOwnedWorkplace(g, p, b))
            .map(b => ['placeWorkerOnBuilding', b.card.uid]));
    }
    if (g.phase === 'build') {
        if (g.buildState?.action === 'pioneer' && g.buildState.selectedCardIndex != null)
            return [['confirmBuildSelection']];
        return hand.filter(i => !isConsumable(p.hand[i])).map(i => ['selectBuildCard', i]);
    }
    if (g.phase === 'dualConstruction') {
        if (g.buildState?.action !== 'mc_earth_construction') throw new Error('dualConstruction outside Earth Construction');
        const chosen = g.dualConstructionState!.selectedCardIndices;
        if (chosen.length === 2) return [['confirmDualConstruction']];
        const payable = (a: number, b: number) =>
            a !== b && !isConsumable(p.hand[a]) && !isConsumable(p.hand[b]) &&
            p.hand.length - 2 >= getMecenatEarthConstructionTotalCost(p, a, b);
        return hand.filter(i => !chosen.includes(i) && !isConsumable(p.hand[i]) &&
            (chosen.length ? payable(chosen[0], i) : hand.some(j => payable(i, j))))
            .map(i => ['toggleDualCard', i]);
    }
    const payday = g.paydayState?.playerStates[actor];
    if (g.phase === 'payday' && payday?.step === 'payday') {
        if (!payday.needsSelling) return [['confirmPayday']];
        if (allows(G, actor, ['confirmPaydaySell'])) return [['confirmPaydaySell']];
        const assets = p.buildings.map(b => getCardDef(b.card.defId));
        const selected = payday.selectedBuildingIndices.map(i => assets[i].vp);
        const available = assets.flatMap((def, i) =>
            !def.unsellable && !payday.selectedBuildingIndices.includes(i) ? [[i, def.vp]] : []);
        const goal = payday.totalWage - p.money;
        const selectedTotal = selected.reduce((sum, vp) => sum + vp, 0);
        const availableTotal = available.reduce((sum, [, vp]) => sum + vp, 0);
        const canComplete = (rest: number[], total: number, least: number): boolean => {
            if (total >= goal) return total - least < goal;
            return rest.some((vp, i) => canComplete(rest.slice(i + 1), total + vp, Math.min(least, vp)));
        };
        return available.flatMap(([i, vp], j): MecenatMove[] =>
            selectedTotal + availableTotal < goal || canComplete(
                available.filter((_, k) => k !== j).map(([, value]) => value),
                selectedTotal + vp, Math.min(vp, ...selected))
                ? [['togglePaydaySell', i]] : []);
    }
    const cleanup = payday?.step === 'cleanup' ? payday : g.cleanupState?.playerStates[actor];
    const discarding = g.discardState;
    if (cleanup || discarding) {
        if (allows(G, actor, ['confirmDiscard'])) return [['confirmDiscard']];
        const selected = cleanup?.selectedIndices ?? discarding!.selectedIndices;
        const excluded = cleanup ? [] : [discarding!.excludeCardUid, discarding!.callbackData.buildCardUid2,
            ...(discarding!.excludeCardUids ?? [])];
        return hand.filter(i => !selected.includes(i) && !excluded.includes(p.hand[i].uid))
            .map(i => ['toggleDiscard', i]);
    }
    throw new Error('Unhandled phase ' + g.phase);
}

function describe(G: GameState, actor: number, move: MecenatMove): number[] {
    const g = G;
    const p = g.players[actor];
    const [name, arg] = move;
    let target = '';
    let value = 0;
    if (name === 'placeWorker') {
        const workplace = g.publicWorkplaces.find(w => w.id === arg)!;
        target = workplace.fromBuildingDefId ?? workplaceKey(workplace.id);
        value = workplace.addedAtRound / 9;
    } else if (name === 'placeWorkerOnBuilding') {
        target = p.buildings.find(b => b.card.uid === arg)!.card.defId;
    } else if (typeof arg === 'number') {
        target = (name === 'togglePaydaySell' ? p.buildings[arg]?.card : p.hand[arg])?.defId ?? '';
    }
    const targetIndex = target ? ACTION_TARGETS.indexOf(target) : -1;
    if (target && targetIndex === -1) throw new Error('Unknown action target ' + target);
    const nameIndex = MOVE_NAMES.indexOf(name);
    if (nameIndex === -1) throw new Error('Unknown move ' + name);
    return [nameIndex + 1, targetIndex + 1, value];
}

/**
 * 観測 m1。手番の席から見える公開情報と自分の手札だけで作る（研究側の features と同じ並び）。
 * 入れないもの：dealRuntime、カードの UID、相手の手札の種類と順番、山札の中身、相手の保留中の選択、ログ。
 */
function features(G: GameState, actor: number): number[] {
    const g = G;
    const pid = actor;
    const p = g.players[pid];
    const seat = (offset: number) => g.players[(pid + offset) % 4];
    const x = [g.round / 9, g.household / 100, g.deck.length / 80, ((g.startPlayer - pid + 4) % 4) / 3,
        p.money / 30, p.unpaidDebts / 20, p.maxHandSize / 10];
    for (const v of PHASES) x.push(Number(v === g.phase));
    pushCounts(x, p.hand.map(c => c.defId));
    const settlement = g.paydayState?.playerStates[pid] ?? g.cleanupState?.playerStates[pid];
    const selected = (g.phase === 'payday' || g.phase === 'cleanup') ? settlement?.selectedIndices ?? []
        : g.phase === 'discard' ? g.discardState?.selectedIndices ?? []
        : g.phase === 'dualConstruction' ? g.dualConstructionState?.selectedCardIndices ?? [] : [];
    pushCounts(x, p.hand.filter((_, i) => selected.includes(i)).map(c => c.defId));
    const scores = new Map(calculateScores(g).map(s => [s.playerIndex, s.score]));
    for (let offset = 0; offset < 4; offset++) {
        const s = seat(offset);
        x.push(s.hand.length / 10, s.hand.filter(isConsumable).length / 10, (s.deferredConsumables ?? 0) / 8,
            s.workers / 6, s.availableWorkers / 6, s.robotWorkers / 5, s.vpTokens / 10,
            s.money / 30, s.unpaidDebts / 20, (scores.get((pid + offset) % 4) ?? 0) / 100);
        pushCounts(x, s.buildings.map(b => b.card.defId));
        pushCounts(x, s.buildings.filter(b => b.workerPlaced).map(b => b.card.defId));
    }
    const score = (offset: number) => scores.get((pid + offset) % 4) ?? 0;
    x.push((score(0) - Math.max(score(1), score(2), score(3))) / 50);
    pushCounts(x, g.publicWorkplaces.filter(w => w.fromBuildingDefId).map(w => w.fromBuildingDefId!));
    pushCounts(x, g.publicWorkplaces.filter(w => w.fromBuildingDefId && w.workers.length).map(w => w.fromBuildingDefId!));
    const start = x.length;
    for (let i = 0; i < PUBLIC_WORKPLACES.length * 4; i++) x.push(0);
    for (const w of g.publicWorkplaces) {
        if (w.fromBuilding || w.fromBuildingDefId) continue;
        const index = PUBLIC_WORKPLACES.indexOf(workplaceKey(w.id));
        if (index === -1) throw new Error('Unknown public workplace ' + w.id);
        for (const s of w.workers) x[start + index * 4 + (s - pid + 4) % 4] += 0.25;
    }
    for (let i = 0; i < PUBLIC_WORKPLACES.length; i++)
        x.push(Number(g.publicWorkplaces.some(w => !w.fromBuildingDefId && workplaceKey(w.id) === PUBLIC_WORKPLACES[i])));
    pushCounts(x, g.discard.map(c => c.defId));
    // 自分の保留中の選択の文脈
    const ds = g.phase === 'discard' ? g.discardState : null;
    x.push(ds ? (ds.count - ds.selectedIndices.length) / 10 : 0, ds ? ds.count / 10 : 0);
    for (const a of DISCARD_ACTIONS) x.push(Number(ds?.callbackAction === a));
    const building = ds ? p.hand.filter(c => c.uid === ds.excludeCardUid || c.uid === ds.callbackData.buildCardUid2
        || ds.excludeCardUids?.includes(c.uid)).map(c => c.defId) : [];
    pushCounts(x, [...new Set(building)]);
    const bs = g.phase === 'build' || g.phase === 'dualConstruction' ? g.buildState : null;
    for (const a of BUILD_ACTIONS) x.push(Number(bs?.action === a));
    x.push(bs ? Math.min(bs.costReduction, 10) / 10 : 0, bs ? bs.drawAfterBuild / 5 : 0);
    const ps = g.phase === 'payday' ? g.paydayState?.playerStates[pid] : undefined;
    x.push(Number(ps?.step === 'payday'), Number(ps?.step === 'cleanup'), Number(ps?.needsSelling ?? false),
        ps ? ps.totalWage / 30 : 0, ps ? Math.max(0, ps.totalWage - p.money) / 30 : 0);
    const sold = (ps?.selectedBuildingIndices ?? []).map(i => p.buildings[i]?.card.defId).filter(Boolean) as string[];
    pushCounts(x, sold);
    x.push(sold.reduce((s, id) => s + getCardDef(id).vp, 0) / 30);
    // 自分の終了時ボーナスへの進み具合（メセナ）
    const defs = p.buildings.map(b => getCardDef(b.card.defId));
    x.push(defs.filter(d => d.tags.includes('farm')).length / 3, defs.filter(d => d.tags.includes('factory')).length / 2,
        defs.filter(d => d.unsellable).length / 4, p.buildings.length / 6, Number(p.hand.length === 0),
        Math.max(0, p.workers - p.robotWorkers) / 5,
        getWagePerWorker(g.round) * Math.max(0, p.workers - p.robotWorkers) / 30);
    return x;
}

/** 手番の席 actor の観測 x、候補の特徴 a、候補の手。メセナの4人戦だけを扱う。 */
export function mecenatFrame(G: GameState, actor: number): { x: number[]; a: number[][]; candidates: MecenatCandidate[] } {
    if (G.version !== 'mecenat' || Object.keys(G.players).length !== 4) throw new Error('Copper はメセナの4人戦だけで打てます');
    if (G.phase === 'gameEnd') throw new Error('Match ended');
    const candidates = prospective(G, actor).filter(move => G.phase === 'work' || allows(G, actor, move))
        .map(move => ({ move, feature: describe(G, actor, move) }));
    if (!candidates.length) throw new Error('No progress action');
    return { x: features(G, actor), a: candidates.map(c => c.feature), candidates };
}

/** Copper の手（方策の最有力の手。先読みはしない）。 */
export function chooseMecenatMove(net: Net, G: GameState, actor: string) {
    const { x, a, candidates } = mecenatFrame(G, Number(actor));
    if (net.inputSize !== x.length) throw new Error('学習AIの入力サイズが一致しません');
    const [moveName, arg] = candidates[decide(net, x, a, null).index].move;
    return { moveName, args: arg === undefined ? [] : [arg] };
}
