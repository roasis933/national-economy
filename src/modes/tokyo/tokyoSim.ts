// ============================================================
// tokyoSim.ts — TOKYO 200戦バランス自動計測シミュレーション
// ============================================================
import { Client } from 'boardgame.io/client';
import { TOKYO_CARD_DEFS } from './tokyoCards';
import { createTokyoGame } from './tokyoGame';
import { chooseTokyoBotMove } from './tokyoBot';
import type { TokyoGameState } from './tokyoTypes';

export interface TokyoSimSummary {
    games: number;
    failures: number;
    avgScoreAll: number;
    avgWinnerScore: number;
    maxWinnerScore: number;
    minWinnerScore: number;
    seatWinRatesByStartDist: [number, number, number, number];
    publicSoldRatePct: number;
    universityR6PerGame: number;
    universityR7PlusPerGame: number;
    shinjukuPerGame: number;
    kasumigasekiPerGame: number;
    yamanotePerGame: number;
    roppongiBuyoutsPerGame: number;
    roppongiAvgNetVP: number;
    roppongiFallbacksPerGame: number;
    towamanPerGame: number;
    towamanAvgGainVP: number;
    shibuyaScramblePerGame: number;
    infoLeakPerGame: number;
    minHouseholdGlobal: number;
    cardStats: {
        id: string;
        name: string;
        ownedAtEndCount: number;
        ownerWinRatePct: number;
        ownerAvgScore: number;
    }[];
}

export function runTokyoBalanceSimulation(numGames = 200, seedStart = 1000): TokyoSimSummary {
    const distWins = [0, 0, 0, 0];
    let totalScoreSum = 0;
    let totalPlayersCount = 0;
    let winnerScoreSum = 0;
    let maxWinnerScore = -Infinity;
    let minWinnerScore = Infinity;

    let totalActions = 0;
    let publicSoldUses = 0;
    let uniR6 = 0;
    let uniR7 = 0;
    let shinjuku = 0;
    let kasumigaseki = 0;
    let yamanote = 0;
    let ropBuyouts = 0;
    let ropVP = 0;
    let ropPaid = 0;
    let ropFallback = 0;
    let towaman = 0;
    let towBefore = 0;
    let towAfter = 0;
    let shibuya = 0;
    let infoLeak = 0;
    let minHousehold = Infinity;
    let failures = 0;

    const cardOwned = new Map<string, number>();
    const cardWins = new Map<string, number>();
    const cardScoreSum = new Map<string, number>();

    for (let g = 0; g < numGames; g++) {
        const seed = seedStart + g;
        const client = Client({ game: createTokyoGame(seed), numPlayers: 4 });
        client.start();
        let steps = 0;
        let finished = false;
        while (steps < 2500) {
            const st = client.getState();
            if (!st) break;
            const G = st.G as TokyoGameState;
            if (G.phase === 'gameEnd') {
                finished = true;
                break;
            }
            const move = chooseTokyoBotMove(G, st.ctx.currentPlayer);
            if (!move) break;
            (client.moves as any)[move.moveName](...move.args);
            steps++;
        }
        const finalG = client.getState()?.G as TokyoGameState | undefined;
        if (!finished || !finalG || !finalG.finalScores) {
            failures++;
            continue;
        }

        const winner = finalG.finalScores[0];
        const dist = (winner.playerIndex - finalG.initialStartPlayer + 4) % 4;
        distWins[dist]++;
        winnerScoreSum += winner.score;
        maxWinnerScore = Math.max(maxWinnerScore, winner.score);
        minWinnerScore = Math.min(minWinnerScore, winner.score);

        for (const s of finalG.finalScores) {
            totalScoreSum += s.score;
            totalPlayersCount++;
            const p = finalG.players[String(s.playerIndex)];
            const seenInPlayer = new Set<string>();
            for (const b of p.buildings) {
                if (seenInPlayer.has(b.card.defId)) continue;
                seenInPlayer.add(b.card.defId);
                cardOwned.set(b.card.defId, (cardOwned.get(b.card.defId) ?? 0) + 1);
                cardScoreSum.set(b.card.defId, (cardScoreSum.get(b.card.defId) ?? 0) + s.score);
                if (s.playerIndex === winner.playerIndex) {
                    cardWins.set(b.card.defId, (cardWins.get(b.card.defId) ?? 0) + 1);
                }
            }
        }

        const t = finalG.telemetry;
        totalActions += t.totalActions;
        publicSoldUses += t.publicSoldUses;
        uniR6 += t.universityUsesR6;
        uniR7 += t.universityUsesR7Plus;
        shinjuku += t.shinjukuUses;
        kasumigaseki += t.kasumigasekiUses;
        yamanote += t.yamanoteUses;
        ropBuyouts += t.roppongiBuyouts;
        ropVP += t.roppongiTotalVP;
        ropPaid += t.roppongiTotalPaid;
        ropFallback += t.roppongiFallbacks;
        towaman += t.towamanUses;
        towBefore += t.towamanTotalBeforeVP;
        towAfter += t.towamanTotalAfterVP;
        shibuya += t.shibuyaScrambleUses;
        infoLeak += t.infoLeakUses;
        minHousehold = Math.min(minHousehold, t.minHouseholdSeen);
    }

    const valid = Math.max(1, numGames - failures);
    const cardStats = TOKYO_CARD_DEFS.map(def => {
        const cnt = cardOwned.get(def.id) ?? 0;
        const wins = cardWins.get(def.id) ?? 0;
        const sc = cardScoreSum.get(def.id) ?? 0;
        return {
            id: def.id,
            name: def.name,
            ownedAtEndCount: cnt,
            ownerWinRatePct: cnt > 0 ? Math.round((wins / cnt) * 1000) / 10 : 0,
            ownerAvgScore: cnt > 0 ? Math.round((sc / cnt) * 10) / 10 : 0,
        };
    }).sort((a, b) => b.ownerWinRatePct - a.ownerWinRatePct);

    return {
        games: numGames,
        failures,
        avgScoreAll: Math.round((totalScoreSum / Math.max(1, totalPlayersCount)) * 10) / 10,
        avgWinnerScore: Math.round((winnerScoreSum / valid) * 10) / 10,
        maxWinnerScore,
        minWinnerScore,
        seatWinRatesByStartDist: [
            Math.round((distWins[0] / valid) * 1000) / 10,
            Math.round((distWins[1] / valid) * 1000) / 10,
            Math.round((distWins[2] / valid) * 1000) / 10,
            Math.round((distWins[3] / valid) * 1000) / 10,
        ],
        publicSoldRatePct: Math.round((publicSoldUses / Math.max(1, totalActions)) * 1000) / 10,
        universityR6PerGame: Math.round((uniR6 / valid) * 100) / 100,
        universityR7PlusPerGame: Math.round((uniR7 / valid) * 100) / 100,
        shinjukuPerGame: Math.round((shinjuku / valid) * 100) / 100,
        kasumigasekiPerGame: Math.round((kasumigaseki / valid) * 100) / 100,
        yamanotePerGame: Math.round((yamanote / valid) * 100) / 100,
        roppongiBuyoutsPerGame: Math.round((ropBuyouts / valid) * 100) / 100,
        roppongiAvgNetVP: ropBuyouts > 0 ? Math.round(((ropVP - ropPaid) / ropBuyouts) * 10) / 10 : 0,
        roppongiFallbacksPerGame: Math.round((ropFallback / valid) * 100) / 100,
        towamanPerGame: Math.round((towaman / valid) * 100) / 100,
        towamanAvgGainVP: towaman > 0 ? Math.round(((towAfter - towBefore) / towaman) * 10) / 10 : 0,
        shibuyaScramblePerGame: Math.round((shibuya / valid) * 100) / 100,
        infoLeakPerGame: Math.round((infoLeak / valid) * 100) / 100,
        minHouseholdGlobal: minHousehold,
        cardStats,
    };
}
