import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decideCPUMove } from './bots';
import { NationalEconomy } from './game';
import { loadNet } from './learnedPolicy';
import { MECENAT_HINT_MODEL, mecenatPolicyHint } from './mecenatHint';
import { chooseMecenatMove } from './mecenatObservation';
import { checkMecenatSpec, MECENAT_MODELS } from './mecenatModel';
import type { GameState } from './types';

const info = MECENAT_MODELS[MECENAT_HINT_MODEL];
const net = loadNet(checkMecenatSpec(JSON.parse(readFileSync(new URL(`../public/${info.file}`, import.meta.url), 'utf8')), MECENAT_HINT_MODEL));

// P1（席0）の手番の局面を、対局を進めながら集める
function humanPositions(seed: number, limit: number): GameState[] {
    const G = NationalEconomy.setup!({ ctx: { numPlayers: 4 } } as any, { version: 'mecenat', dealSeed: seed });
    const ctx = { numPlayers: 4, currentPlayer: String(G.startPlayer), playOrderPos: G.startPlayer };
    const events = {
        endTurn: ({ next }: { next?: string } = {}) => {
            ctx.currentPlayer = next ?? String((Number(ctx.currentPlayer) + 1) % 4);
            ctx.playOrderPos = Number(ctx.currentPlayer);
        },
        setActivePlayers: () => undefined,
    };
    const out: GameState[] = [];
    for (let step = 0; step < 3000 && G.phase !== 'gameEnd' && out.length < limit; step++) {
        const actor = ctx.currentPlayer;
        if (actor === '0') out.push(structuredClone(G));
        const action = actor === '0' ? decideCPUMove(G, actor, 'heuristic') : chooseMecenatMove(net, G, actor);
        (NationalEconomy.moves as any)[action!.moveName]({ G, ctx, events, playerID: actor }, ...action!.args);
        Object.assign(G, structuredClone(G));
    }
    return out;
}

describe('メセナのヒント（AI の直感・第1段階）', () => {
    const positions = humanPositions(31, 40);

    it('ヒントのモデルはメセナの現王者（Bronze）', () => {
        expect(MECENAT_HINT_MODEL).toBe('bronze');
        expect(info.nickname).toBe('Bronze');
    });

    it('推奨度は候補ごとの確率で、合計1。一番高い手はモデル自身が選ぶ手と同じ', () => {
        expect(positions.length).toBeGreaterThan(20);
        const phases = new Set<string>();
        for (const G of positions) {
            phases.add(G.phase);
            const hint = mecenatPolicyHint(net, G, 0);
            expect(hint.prob.length).toBe(hint.moves.length);
            expect(hint.prob.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
            const best = hint.prob.indexOf(Math.max(...hint.prob));
            const [moveName, arg] = hint.moves[best];
            expect(chooseMecenatMove(net, G, '0')).toEqual({ moveName, args: arg === undefined ? [] : [arg] });
        }
        expect(phases.has('work')).toBe(true);
    });

    it('相手の手札・山札の順番・配りの乱数・ログを変えても、ヒントは変わらない（隠れた情報を使わない）', () => {
        for (const G of positions) {
            const hint = mecenatPolicyHint(net, G, 0);
            const unseen = structuredClone(G);
            unseen.deck.reverse();
            if (unseen.dealRuntime) unseen.dealRuntime.rng ^= 0xff15aa;
            unseen.log = [{ round: G.round, text: 'hidden marker' }];
            for (const [seat, player] of Object.entries(unseen.players)) {
                if (seat === '0') continue;
                player.hand.reverse();
                for (const card of player.hand) {
                    if (card.defId === '__consumable__') continue;
                    card.defId = card.defId === 'mc_potato_field' ? 'mc_cathedral' : 'mc_potato_field';
                    card.uid = 'hidden-' + card.uid;
                }
            }
            expect(mecenatPolicyHint(net, unseen, 0)).toEqual(hint);
        }
    });

    it('自分の手札が変わればヒントも変わる（検査が効いていること）', () => {
        const G = positions[0];
        const own = structuredClone(G);
        own.players['0'].hand.push({ uid: 'probe', defId: 'mc_cathedral' } as any);
        expect(mecenatPolicyHint(net, own, 0).prob).not.toEqual(mecenatPolicyHint(net, G, 0).prob);
    });
});
