// メセナの学習AI戦（相手が Copper・Bronze）の手の記録。上達モードの先読みは、配りの番号とこの記録から局面を
// 最初から打ち直して作る（研究の決定化は、捨て札の混ぜ直しを最初からの手の履歴で追うため）。
// 判定に使うファイル（types.ts・game.ts）は変えず、Web 専用の型として G に足す。
import type { Game } from 'boardgame.io';
import { INVALID_MOVE } from 'boardgame.io/core';
import { NationalEconomy } from './game';
import type { GameState } from './types';

export interface MecenatRecordedAction { round: number; player: string; move: string; args: (string | number)[] }

export interface MecenatMatchRecord {
    seed: number;
    /** 上達モード（ヒント・判定あり）で遊んだ対局 */
    assist: boolean;
    actions: MecenatRecordedAction[];
}

export type MecenatRecordedState = GameState & { mecenatMatch?: MecenatMatchRecord };

export const mecenatRecord = (G: GameState): MecenatMatchRecord | undefined => (G as MecenatRecordedState).mecenatMatch;

/** メセナの学習AI戦のゲーム定義。受け付けた手を順に記録する（Glory の createLearnedGame と同じ作り） */
export function createMecenatRecordedGame(seed: number, assist: boolean, firstLog: string): Game<GameState> {
    const moves = Object.fromEntries(Object.entries(NationalEconomy.moves!)
        .filter(([name]) => !name.startsWith('debug_'))
        .map(([name, move]) => [name, ((context, ...args) => {
            const { G, ctx, playerID } = context;
            const round = G.round;
            const player = playerID ?? ctx.currentPlayer;
            const result = move(context, ...args);
            if (result !== INVALID_MOVE) {
                (G as MecenatRecordedState).mecenatMatch!.actions.push({ round, player, move: name, args });
            }
            return result;
        }) satisfies NonNullable<Game<GameState>['moves']>[string]]));
    return {
        ...NationalEconomy,
        setup(api) {
            const G = NationalEconomy.setup!(api, { version: 'mecenat', dealSeed: seed }) as MecenatRecordedState;
            G.log.unshift({ round: G.round, text: firstLog });
            G.mecenatMatch = { seed, assist, actions: [] };
            return G;
        },
        moves,
    };
}
