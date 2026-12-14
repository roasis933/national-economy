import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INVALID_MOVE } from 'boardgame.io/core';
import { decideCPUMove } from './bots';
import { NationalEconomy } from './game';
import { loadNet } from './learnedPolicy';
import { chooseMecenatMove, mecenatFrame } from './mecenatObservation';
import { checkMecenatSpec, MECENAT_MODELS, mecenatModelLogText, type MecenatModelId } from './mecenatModel';

describe.each(['copper', 'bronze'] as MecenatModelId[])('メセナの学習AI（%s）', (id) => {
    const info = MECENAT_MODELS[id];
    const spec = JSON.parse(readFileSync(new URL(`../public/${info.file}`, import.meta.url), 'utf8'));
    const other: MecenatModelId = id === 'copper' ? 'bronze' : 'copper';

    it('書き出したモデルは、名前・ハッシュ・観測の大きさが対戦設定と一致する', () => {
        expect(spec.sha256).toBe(info.sha256);
        expect(spec.nickname).toBe(info.nickname);
        expect(() => checkMecenatSpec(spec, id)).not.toThrow();
        expect(() => checkMecenatSpec(spec, other)).toThrow();
        expect(() => checkMecenatSpec({ ...spec, sha256: '0'.repeat(64) }, id)).toThrow();
        expect(mecenatModelLogText(5, id)).toContain(`対戦AI: ${info.nickname}（${info.model}`);
    });

    it.each([11, 12345])('P2〜P4 を学習AI、P1 を従来の CPU にして、合法手だけで最後まで打つ（配り %i）', (seed) => {
        const net = loadNet(checkMecenatSpec(spec, id));
        const G = NationalEconomy.setup!({ ctx: { numPlayers: 4 } } as any, { version: 'mecenat', dealSeed: seed });
        const ctx = { numPlayers: 4, currentPlayer: String(G.startPlayer), playOrderPos: G.startPlayer };
        const events = {
            endTurn: ({ next }: { next?: string } = {}) => {
                ctx.currentPlayer = next ?? String((Number(ctx.currentPlayer) + 1) % 4);
                ctx.playOrderPos = Number(ctx.currentPlayer);
            },
            setActivePlayers: () => undefined,
        };
        const moves = NationalEconomy.moves as any;
        let copperMoves = 0;
        for (let step = 0; step < 3000 && G.phase !== 'gameEnd'; step++) {
            const actor = ctx.currentPlayer;
            const action = actor === '0' ? decideCPUMove(G, actor, 'heuristic') : chooseMecenatMove(net, G, actor);
            expect(action).not.toBeNull();
            if (actor !== '0') {
                const legal = mecenatFrame(G, Number(actor)).candidates.map(c => [c.move[0], ...(c.move[1] === undefined ? [] : [c.move[1]])]);
                expect(legal).toContainEqual([action!.moveName, ...action!.args]);
                copperMoves++;
            }
            const result = moves[action!.moveName]({ G, ctx, events, playerID: actor }, ...action!.args);
            expect(result).not.toBe(INVALID_MOVE);
            Object.assign(G, structuredClone(G));
        }
        expect(G.phase).toBe('gameEnd');
        expect(G.round).toBe(9);
        expect(copperMoves).toBeGreaterThan(100);
    });
});
