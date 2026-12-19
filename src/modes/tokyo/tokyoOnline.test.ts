// ============================================================
// tokyoOnline.test.ts — トウキョウのオンライン対戦（席ごとの見え方・ホスト経由の操作）
// オンライン対戦のホストと同じく、boardgame.io の Local マルチプレイで席ごとのクライアントを立て、
// 各席には自分の見え方（playerView）だけで判断させて最後まで打ち切る。
// ============================================================
import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import { TOKYO_CONSUMABLE_DEF_ID } from './tokyoCards';
import { createTokyoGame, tokyoPlayerView } from './tokyoGame';
import { chooseTokyoBotMove } from './tokyoBot';
import type { TokyoGameState } from './tokyoTypes';

const SPECIAL_PHASES = ['shinjuku', 'kasumigaseki', 'yamanote', 'roppongi', 'towaman'] as const;
const PRIVATE_STATES = ['discardState', 'buildState', 'dualConstructionState', 'kasumigasekiState', 'yamanoteState', 'roppongiState', 'towamanState'] as const;

function assertSeatView(view: TokyoGameState, truth: TokyoGameState, seat: string, currentPlayer: string) {
    expect(view.seed).toBeUndefined();
    expect(view.dealRuntime).toBeUndefined();
    expect(view.deck.length).toBe(truth.deck.length);
    expect(view.deck.every(c => c.defId === 'HIDDEN')).toBe(true);
    for (const pid of Object.keys(truth.players)) {
        const real = truth.players[pid].hand;
        const seen = view.players[pid].hand;
        expect(seen.length).toBe(real.length);
        if (pid === seat) {
            expect(seen).toEqual(real);
            continue;
        }
        const revealed = new Set(truth.players[pid].revealedHandUids);
        real.forEach((card, i) => {
            if (revealed.has(card.uid) || card.defId === TOKYO_CONSUMABLE_DEF_ID) expect(seen[i]).toEqual(card);
            else expect(seen[i].defId).toBe('HIDDEN');
        });
    }
    if (seat !== currentPlayer) {
        for (const key of PRIVATE_STATES) expect(view[key]).toBeNull();
    }
}

describe('トウキョウ：オンライン対戦の席ごとの見え方', () => {
    it('playerID なし（ローカル対戦）では状態をそのまま返す', () => {
        const client = Client({ game: createTokyoGame(3), numPlayers: 4 });
        client.start();
        const { G, ctx } = client.getState()!;
        expect(tokyoPlayerView(G as TokyoGameState, ctx, null)).toBe(G);
    });

    it('情報流出で公開中のカードだけは他の席にも見え、それ以外の手札は隠れる', () => {
        const client = Client({ game: createTokyoGame(5), numPlayers: 4 });
        client.start();
        const { G, ctx } = client.getState()!;
        const truth = JSON.parse(JSON.stringify(G)) as TokyoGameState;
        const p1 = truth.players['1'];
        p1.hand.push({ uid: 'c-extra', defId: TOKYO_CONSUMABLE_DEF_ID });
        p1.revealedHandUids = [p1.hand[0].uid];
        const view = tokyoPlayerView(truth, ctx, '0');
        expect(view.players['1'].hand[0]).toEqual(p1.hand[0]);
        expect(view.players['1'].hand.slice(1, 3).every(c => c.defId === 'HIDDEN')).toBe(true);
        expect(view.players['1'].hand.at(-1)!.defId).toBe(TOKYO_CONSUMABLE_DEF_ID);
        expect(view.players['0'].hand).toEqual(truth.players['0'].hand);
        // 元の状態は書き換えない
        expect(truth.players['1'].hand[1].defId).not.toBe('HIDDEN');
    });

    for (const [seed, numPlayers] of [[11, 4], [27, 3], [58, 2]] as const) {
        it(`${numPlayers}人・配り${seed}：各席は自分の見え方だけで最後まで打て、他人の非公開情報は届かず、特殊モーダルの入力もホスト経由で反映される`, () => {
            const game = createTokyoGame(seed, { '0': 'はる', '1': 'そら', '2': 'うみ', '3': 'りく' }, { isOnline: true });
            const multiplayer = Local();
            const seats = Array.from({ length: numPlayers }, (_, i) => {
                const c = Client({ game, numPlayers, playerID: String(i), multiplayer });
                c.start();
                return c;
            });
            // 真の状態（ホスト内部）の写し：同じ配り・同じ手を打つ、席の指定がないクライアント
            const spectator = Client({ game, numPlayers });
            spectator.start();

            const specialSeen = new Set<string>();
            let steps = 0;
            for (; steps < 3000; steps++) {
                const truth = spectator.getState()!.G as TokyoGameState;
                const currentPlayer = spectator.getState()!.ctx.currentPlayer;
                for (let i = 0; i < numPlayers; i++) {
                    assertSeatView(seats[i].getState()!.G as TokyoGameState, truth, String(i), currentPlayer);
                }
                if (truth.phase === 'gameEnd') break;
                const seat = seats[Number(currentPlayer)];
                const own = seat.getState()!.G as TokyoGameState;
                if ((SPECIAL_PHASES as readonly string[]).includes(own.phase)) specialSeen.add(own.phase);
                const move = chooseTokyoBotMove(own, currentPlayer);
                expect(move, `round ${own.round} phase ${own.phase}`).not.toBeNull();
                const before = JSON.stringify(seats[0].getState()!.G);
                const beforeTruth = JSON.stringify(spectator.getState()!.G);
                (seat.moves as any)[move!.moveName](...move!.args);
                (spectator.moves as any)[move!.moveName](...move!.args);
                expect(JSON.stringify(spectator.getState()!.G)).not.toBe(beforeTruth);
                expect(spectator.getState()!.ctx.currentPlayer).toBe(seat.getState()!.ctx.currentPlayer);
                // 手番でない席の操作は受け付けない（ホストが手番を検証している）
                const nowPlayer = seat.getState()!.ctx.currentPlayer;
                const otherIdx = (Number(nowPlayer) + 1) % numPlayers;
                if ((seat.getState()!.G as TokyoGameState).phase !== 'gameEnd') {
                    const afterOther = JSON.stringify(seats[otherIdx].getState()!.G);
                    (seats[otherIdx].moves as any).cancelAction?.();
                    (seats[otherIdx].moves as any).placeWorker?.('mine');
                    expect(JSON.stringify(seats[otherIdx].getState()!.G)).toBe(afterOther);
                }
                void before;
            }
            const final = spectator.getState()!.G as TokyoGameState;
            expect(final.phase).toBe('gameEnd');
            expect(final.finalScores?.length).toBe(numPlayers);
            for (const s of seats) expect(JSON.stringify((s.getState()!.G as TokyoGameState).finalScores)).toBe(JSON.stringify(final.finalScores));
            expect(final.isOnline).toBe(true);
            expect(final.playerNames['0']).toBe('はる');
            // 少なくとも1つの特殊モーダル（新宿駅など）を席の入力で解決している
            expect(specialSeen.size).toBeGreaterThan(0);
        });
    }
});
