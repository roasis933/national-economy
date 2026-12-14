import type { GameState } from '../types';
import { CONSUMABLE_DEF_ID } from '../cards';

export type MoneyEndpoint = 'household' | 'bank' | { pid: number };

export type DisplayEvent =
    | {
        kind: 'worker_place';
        pid: number;
        targetKind: 'workplace' | 'building';
        targetId: string;
        isMultiple: boolean;
        seq: number;
    }
    | {
        kind: 'worker_hire';
        pid: number;
        deltaWorkers: number;
        isRobot: boolean;
    }
    | {
        kind: 'card_draw';
        pid: number;
        count: number;
        buildingCount: number;
        consumableCount: number;
        drawnUids: string[];
        isOwn: boolean;
    }
    | {
        kind: 'card_discard';
        pid: number;
        count: number;
        isOwn: boolean;
    }
    | {
        kind: 'building_build';
        pid: number;
        cardUid: string;
        defId: string;
        isOwn: boolean;
    }
    | {
        kind: 'building_sell';
        pid: number;
        cardUid: string;
        defId: string;
        workplaceId: string;
        moneyGain: number;
    }
    | {
        kind: 'money_transfer';
        from: MoneyEndpoint;
        to: MoneyEndpoint;
        amount: number;
        reason: 'wage' | 'gain' | 'pay' | 'sell';
    }
    | {
        kind: 'vp_gain';
        pid: number;
        delta: number;
    }
    | {
        kind: 'debt_gain';
        pid: number;
        delta: number;
    }
    | {
        kind: 'payday_start';
        round: number;
        payments: { pid: number; amount: number; unpaid: number }[];
    }
    | {
        kind: 'round_start';
        round: number;
        isFinal: boolean;
        newWorkplaceIds: string[];
    };

export interface DisplaySnapshot {
    round: number;
    phase: GameState['phase'];
    household: number;
    placementSeq: number;
    workplaceIds: Set<string>;
    soldWorkplaceIds: Set<string>;
    players: Record<string, {
        money: number;
        handCount: number;
        consumableCount: number;
        handUids: Set<string>;
        workers: number;
        robotWorkers: number;
        vpTokens: number;
        unpaidDebts: number;
        buildings: Map<string, string>; // uid -> defId
    }>;
}

export function takeDisplaySnapshot(G: GameState): DisplaySnapshot {
    const players: DisplaySnapshot['players'] = {};
    for (const [pid, p] of Object.entries(G.players)) {
        let consumableCount = 0;
        const handUids = new Set<string>();
        for (const c of p.hand) {
            handUids.add(c.uid);
            if (c.defId === CONSUMABLE_DEF_ID) consumableCount += 1;
        }
        players[pid] = {
            money: p.money,
            handCount: p.hand.length,
            consumableCount,
            handUids,
            workers: p.workers,
            robotWorkers: p.robotWorkers ?? 0,
            vpTokens: p.vpTokens ?? 0,
            unpaidDebts: p.unpaidDebts,
            buildings: new Map(p.buildings.map(b => [b.card.uid, b.card.defId])),
        };
    }
    return {
        round: G.round,
        phase: G.phase,
        household: G.household,
        placementSeq: G.lastPlacementEvent?.seq ?? 0,
        workplaceIds: new Set(G.publicWorkplaces.map(w => w.id)),
        soldWorkplaceIds: new Set(G.publicWorkplaces.filter(w => w.fromBuilding).map(w => w.id)),
        players,
    };
}

/**
 * Pure diff from consecutive playerView-safe GameState snapshots.
 * Never reads hidden opponent defIds, deck order, or private dealRuntime.
 */
export function diffDisplayEvents(
    prev: DisplaySnapshot | null,
    cur: GameState,
    ownPid: number | null,
): DisplayEvent[] {
    if (!prev || cur.round < prev.round) return [];
    if (Object.keys(prev.players).length !== Object.keys(cur.players).length) return [];

    const events: DisplayEvent[] = [];
    const roundAdvanced = cur.round > prev.round;

    // 1. Worker placement
    const ev = cur.lastPlacementEvent;
    const seq = ev?.seq ?? 0;
    if (ev && seq > prev.placementSeq) {
        const pid = Number(ev.playerId);
        const wp = ev.moveName === 'placeWorker'
            ? cur.publicWorkplaces.find(w => w.id === ev.targetId)
            : undefined;
        events.push({
            kind: 'worker_place',
            pid,
            targetKind: ev.moveName === 'placeWorker' ? 'workplace' : 'building',
            targetId: ev.targetId,
            isMultiple: Boolean(wp?.multipleAllowed),
            seq,
        });
    }

    // 2. Sold buildings (public workplace added with fromBuilding)
    const soldWorkplaces = cur.publicWorkplaces.filter(w => w.fromBuilding && !prev.soldWorkplaceIds.has(w.id));
    const soldByPid = new Map<number, typeof soldWorkplaces>();
    for (const w of soldWorkplaces) {
        // Match against whichever player lost a building with matching defId
        for (const [pidStr, p] of Object.entries(cur.players)) {
            const before = prev.players[pidStr];
            if (!before) continue;
            const curUids = new Set(p.buildings.map(b => b.card.uid));
            for (const [uid, defId] of before.buildings.entries()) {
                if (!curUids.has(uid) && defId === w.fromBuildingDefId) {
                    const pid = Number(pidStr);
                    const arr = soldByPid.get(pid) ?? [];
                    arr.push(w);
                    soldByPid.set(pid, arr);
                    events.push({
                        kind: 'building_sell',
                        pid,
                        cardUid: uid,
                        defId,
                        workplaceId: w.id,
                        moneyGain: Math.max(0, p.money - before.money),
                    });
                    break;
                }
            }
        }
    }

    // 3. Per-player diffs (build, hire, draw, discard, money, VP, debt)
    const householdDelta = cur.household - prev.household;
    const paydayPayments: { pid: number; amount: number; unpaid: number }[] = [];
    const enteredPayday = (cur.phase === 'payday' && prev.phase !== 'payday')
        || (roundAdvanced && prev.phase !== 'payday');

    for (const [pidStr, p] of Object.entries(cur.players)) {
        const before = prev.players[pidStr];
        if (!before) continue;
        const pid = Number(pidStr);
        const isOwn = ownPid !== null && pid === ownPid;

        // Built buildings
        let builtCount = 0;
        for (const b of p.buildings) {
            if (!before.buildings.has(b.card.uid)) {
                builtCount += 1;
                events.push({
                    kind: 'building_build',
                    pid,
                    cardUid: b.card.uid,
                    defId: b.card.defId,
                    isOwn,
                });
            }
        }

        // Hired workers / robots
        const dRobots = (p.robotWorkers ?? 0) - before.robotWorkers;
        const dWorkers = p.workers - before.workers;
        if (dWorkers > 0) {
            events.push({
                kind: 'worker_hire',
                pid,
                deltaWorkers: dWorkers,
                isRobot: dRobots > 0 && dRobots >= dWorkers,
            });
        }

        // Hand draw / discard (public hand count + consumable count; own uids only for ownPid)
        const dHand = p.hand.length - before.handCount;
        let curConsumables = 0;
        const drawnUids: string[] = [];
        for (const c of p.hand) {
            if (c.defId === CONSUMABLE_DEF_ID) curConsumables += 1;
            if (isOwn && !before.handUids.has(c.uid)) drawnUids.push(c.uid);
        }
        const dConsumables = Math.max(0, curConsumables - before.consumableCount);

        if (dHand > 0) {
            const buildingCount = Math.max(0, dHand - dConsumables);
            events.push({
                kind: 'card_draw',
                pid,
                count: dHand,
                buildingCount,
                consumableCount: Math.min(dHand, dConsumables),
                drawnUids: isOwn ? drawnUids : [],
                isOwn,
            });
        } else if (dHand < 0) {
            // Subtract built cards (built cards fly to buildings, not discard)
            const discardCount = Math.max(0, -dHand - builtCount);
            if (discardCount > 0) {
                events.push({
                    kind: 'card_discard',
                    pid,
                    count: discardCount,
                    isOwn,
                });
            }
        }

        // VP tokens
        const dVp = (p.vpTokens ?? 0) - before.vpTokens;
        if (dVp > 0) {
            events.push({ kind: 'vp_gain', pid, delta: dVp });
        }

        // Unpaid debts
        const dDebt = p.unpaidDebts - before.unpaidDebts;
        if (dDebt > 0) {
            events.push({ kind: 'debt_gain', pid, delta: dDebt });
        }

        // Money transfer with accurate source/destination
        const dMoney = p.money - before.money;
        const soldHere = (soldByPid.get(pid)?.length ?? 0) > 0;
        if (dMoney > 0) {
            const from: MoneyEndpoint = householdDelta < 0 ? 'household' : 'bank';
            events.push({
                kind: 'money_transfer',
                from,
                to: { pid },
                amount: dMoney,
                reason: soldHere ? 'sell' : 'gain',
            });
        } else if (dMoney < 0) {
            const isWage = enteredPayday || prev.phase === 'payday' || roundAdvanced;
            const to: MoneyEndpoint = householdDelta > 0 || isWage ? 'household' : 'bank';
            events.push({
                kind: 'money_transfer',
                from: { pid },
                to,
                amount: -dMoney,
                reason: isWage ? 'wage' : 'pay',
            });
            if (isWage) {
                paydayPayments.push({ pid, amount: -dMoney, unpaid: Math.max(0, dDebt) });
            }
        } else if ((enteredPayday || prev.phase === 'payday' || roundAdvanced) && dDebt > 0) {
            paydayPayments.push({ pid, amount: 0, unpaid: dDebt });
        }
    }

    if (enteredPayday || (prev.phase === 'payday' && roundAdvanced && paydayPayments.length > 0)) {
        events.push({
            kind: 'payday_start',
            round: roundAdvanced ? prev.round : cur.round,
            payments: paydayPayments,
        });
    }

    // 4. Round start
    if (roundAdvanced) {
        const newWorkplaceIds = cur.publicWorkplaces
            .filter(w => !w.fromBuilding && !prev.workplaceIds.has(w.id))
            .map(w => w.id);
        events.push({
            kind: 'round_start',
            round: cur.round,
            isFinal: cur.round === 9,
            newWorkplaceIds,
        });
    }

    return events;
}
