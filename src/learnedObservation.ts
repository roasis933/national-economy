import { INVALID_MOVE } from 'boardgame.io/core';
import { NationalEconomy, canPlaceOwnedWorkplace, canPlacePublicWorkplace, isConsumable } from './game';
import { getCardDef, getDeckDefs } from './cards';
import type { GameState } from './types';

// Move encoding and candidate order follow glory-rl/environment.ts (4c8382c), observation v3.
export type Move = [name: string, arg?: string | number];
export interface Candidate {
    move: Move;
    feature: number[];
}

const MOVE_NAMES = [
    'placeWorker', 'placeWorkerOnBuilding', 'selectBuildCard', 'confirmBuildSelection',
    'toggleDiscard', 'confirmDiscard', 'togglePaydaySell', 'confirmPaydaySell',
    'confirmPayday', 'selectVillageOption', 'selectDesignOfficeCard', 'toggleDualCard',
    'confirmDualConstruction',
];
const PHASES = ['work', 'build', 'discard', 'payday', 'cleanup', 'choice_village', 'designOffice', 'dualConstruction'];
const CARDS = [...new Set([
    '__consumable__', ...getDeckDefs('base').map(x => x.id), ...getDeckDefs('glory').map(x => x.id),
])];
const ACTION_TARGETS = [...CARDS, 'start_player_draw', 'draw1', 'hire_worker', 'build', 'ruins',
    'expand4', 'expand5', 'sell', 'hire_immediate', 'draw_consumable', 'draw_building'];
const PUBLIC_WORKPLACES = ['quarry', 'mine', 'school', 'carpenter', 'ruins', 'stall', 'market', 'high_school',
    'supermarket', 'university', 'dept_store', 'vocational', 'expo'];

const counts = (ids: string[]) => {
    const result = Array<number>(CARDS.length).fill(0);
    for (const id of ids) {
        const index = CARDS.indexOf(id);
        if (index !== -1) result[index] += 0.25;
    }
    return result;
};

function seatView(state: GameState, actor: number): GameState {
    // Probes may resolve a move, but only the acting seat's private cards are real.
    const placeholder = (index: number) => ({ uid: 'hidden-' + index, defId: 'gl_village' });
    return {
        ...state,
        deck: state.deck.map((_, index) => placeholder(index)),
        players: Object.fromEntries(Object.entries(state.players).map(([pid, player]) => [
            pid, Number(pid) === actor ? player : { ...player, hand: player.hand.map((_, index) => placeholder(index)) },
        ])),
        log: [],
        stats: undefined,
        dealRuntime: { rng: 0, uid: 0 },
        learnedMatch: undefined,
    };
}

class Decision {
    readonly state: GameState;
    constructor(state: GameState, readonly actor: number, readonly currentPlayer: string) {
        this.state = seatView(state, actor);
    }

    private allows([name, arg]: Move): boolean {
        const G = structuredClone(this.state);
        const ctx = { numPlayers: 4, currentPlayer: this.currentPlayer, playOrderPos: Number(this.currentPlayer) };
        const events = { endTurn: () => {}, setActivePlayers: () => {} };
        return NationalEconomy.moves![name]({ G, ctx, events, playerID: String(this.actor) }, arg) !== INVALID_MOVE;
    }

    private prospective(): Move[] {
        const g = this.state;
        const p = g.players[this.actor];
        const hand = p.hand.map((_, i) => i);
        if (g.phase === 'work') {
            const publicMoves: Move[] = g.publicWorkplaces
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
        if (g.phase === 'choice_village') return [
            ['selectVillageOption', 'draw_consumable'], ['selectVillageOption', 'draw_building'],
        ];
        if (g.phase === 'designOffice')
            return g.designOfficeState!.revealedCards.map((_, i) => ['selectDesignOfficeCard', i]);
        if (g.phase === 'dualConstruction') {
            const chosen = g.dualConstructionState!.selectedCardIndices;
            if (chosen.length === 2) return [['confirmDualConstruction']];
            return hand.filter(i => {
                if (chosen.includes(i) || isConsumable(p.hand[i])) return false;
                const cost = getCardDef(p.hand[i].defId).cost;
                return p.hand.length >= cost + 2 && p.hand.some((card, j) =>
                    i !== j && (!chosen.length || j === chosen[0]) &&
                    !isConsumable(card) && getCardDef(card.defId).cost === cost);
            }).map(i => ['toggleDualCard', i]);
        }
        const payday = g.paydayState?.playerStates[this.actor];
        if (g.phase === 'payday' && payday?.step === 'payday') {
            if (!payday.needsSelling) return [['confirmPayday']];
            if (this.allows(['confirmPaydaySell'])) return [['confirmPaydaySell']];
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
            return available.flatMap(([i, vp], j): Move[] =>
                selectedTotal + availableTotal < goal || canComplete(
                    available.filter((_, k) => k !== j).map(([, value]) => value),
                    selectedTotal + vp, Math.min(vp, ...selected))
                    ? [['togglePaydaySell', i]] : []);

        }
        const cleanup = payday?.step === 'cleanup' ? payday : g.cleanupState?.playerStates[this.actor];
        const discarding = g.discardState;
        if (cleanup || discarding) {
            if (this.allows(['confirmDiscard'])) return [['confirmDiscard']];
            const selected = cleanup?.selectedIndices ?? discarding!.selectedIndices;
            const excluded = [discarding?.excludeCardUid, discarding?.callbackData.buildCardUid2];
            const open = hand.filter(i => !selected.includes(i) && !excluded.includes(p.hand[i].uid));
            if (discarding && !cleanup && discarding.callbackAction === 'build_cost' && g.buildState?.action === 'gl_modernism_construction') {
                const worth = (i: number) => isConsumable(p.hand[i]) ? 2 : 1;
                const goal = discarding.count;
                return open.filter(i => {
                    const chosen = [...selected, i];
                    const paid = chosen.reduce((sum, k) => sum + worth(k), 0);
                    const rest = open.filter(k => k !== i);
                    const consumables = rest.filter(k => isConsumable(p.hand[k])).length;
                    const buildings = rest.length - consumables;
                    const need = goal - paid;
                    const pairs = Math.min(consumables, Math.floor(Math.max(need, 0) / 2));
                    const exact = need >= 0 && need - 2 * pairs <= buildings;
                    const over = goal + 1 - paid;
                    const odd = goal % 2 === 1 && chosen.every(k => isConsumable(p.hand[k])) && over >= 0 && over % 2 === 0
                        && over / 2 <= consumables;
                    return exact || odd;
                }).map(i => ['toggleDiscard', i]);
            }
            return open.map(i => ['toggleDiscard', i]);
        }
        throw new Error('Unhandled phase ' + g.phase);
    }

    private describe(move: Move): number[] {
        const g = this.state;
        const p = g.players[this.actor];
        const [name, arg] = move;
        let target = '';
        let value = 0;
        if (name === 'placeWorker') {
            const workplace = g.publicWorkplaces.find(w => w.id === arg)!;
            target = workplace.fromBuildingDefId ??
                (workplace.specialEffect.startsWith('sell') ? 'sell' : workplace.specialEffect);
            value = workplace.addedAtRound / 9;
        } else if (name === 'placeWorkerOnBuilding') {
            target = p.buildings.find(b => b.card.uid === arg)!.card.defId;
        } else if (typeof arg === 'number') {
            target = (name === 'togglePaydaySell' ? p.buildings[arg]?.card :
                name === 'selectDesignOfficeCard' ? g.designOfficeState?.revealedCards[arg] : p.hand[arg])?.defId ?? '';
        } else if (typeof arg === 'string') {
            target = arg;
        }
        return [
            MOVE_NAMES.indexOf(name) + 1,
            ACTION_TARGETS.indexOf(target) + 1,
            value,
        ];
    }

    frame(): { x: number[]; a: number[][]; candidates: Candidate[] } {
        const g = this.state;
        const pid = this.actor;
        const p = g.players[pid];
        const x = [g.round / 9, g.household / 100, g.deck.length / 80,
            ((g.startPlayer - pid + 4) % 4) / 3,
            p.money / 30, p.unpaidDebts / 20, p.maxHandSize / 10,
            ...PHASES.map(v => Number(v === g.phase)),
            ...counts(p.hand.map(card => card.defId)),
            ...counts(p.hand.flatMap((card, i) =>
                (g.paydayState?.playerStates[pid].selectedIndices ?? g.cleanupState?.playerStates[pid].selectedIndices ??
                    g.discardState?.selectedIndices ?? g.dualConstructionState?.selectedCardIndices ?? [])
                    .includes(i) ? [card.defId] : [])),
        ];
        for (let offset = 0; offset < 4; offset++) {
            const seat = g.players[(pid + offset) % 4];
            x.push(seat.hand.length / 10, seat.workers / 6, seat.availableWorkers / 6,
                seat.robotWorkers / 5, seat.vpTokens / 20, ...counts(seat.buildings.map(b => b.card.defId)),
                ...counts(seat.buildings.filter(b => b.workerPlaced).map(b => b.card.defId)));
        }
        x.push(...counts(g.publicWorkplaces.flatMap(w => w.fromBuildingDefId ? [w.fromBuildingDefId] : [])));
        for (let offset = 1; offset < 4; offset++) x.push(g.players[(pid + offset) % 4].money / 30);
        const placed = Array<number>(PUBLIC_WORKPLACES.length * 4).fill(0);
        for (const w of g.publicWorkplaces) {
            if (w.fromBuilding || w.fromBuildingDefId) continue;
            const index = PUBLIC_WORKPLACES.indexOf(w.id.trim().replace(/_\d+$/, ''));
            if (index === -1) throw new Error('Unknown public workplace ' + w.id);
            for (const seat of w.workers) placed[index * 4 + (seat - pid + 4) % 4] += 0.25;
        }
        x.push(...placed);
        x.push(...counts(g.publicWorkplaces.flatMap(w =>
            w.fromBuildingDefId && w.workers.length ? [w.fromBuildingDefId] : [])));
        for (let offset = 1; offset < 4; offset++) x.push(g.players[(pid + offset) % 4].unpaidDebts / 20);
        x.push(...counts(g.discard.map(card => card.defId)));
        const candidates = this.prospective()
            .filter(move => g.phase === 'work' || this.allows(move))
            .map(move => ({ move, feature: this.describe(move) }));
        if (!candidates.length) throw new Error('学習AIの候補手がありません (' + g.phase + ')');
        return { x, a: candidates.map(candidate => candidate.feature), candidates };
    }
}

export function learnedFrame(state: GameState, actor: number, currentPlayer: string) {
    return new Decision(state, actor, currentPlayer).frame();
}
