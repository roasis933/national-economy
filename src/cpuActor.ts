import type { GameState, PaydayPlayerState } from './types';

/**
 * CPU の自動操作で、いまどの席の手を打つかを決める。
 *
 * オフライン（1台の端末）の対局では、boardgame.io のクライアントは手を
 * ctx.currentPlayer の操作として適用する。給料日・精算でも、ゲーム側が
 * ctx.currentPlayer を未確認の席に合わせて進めるので、ここでも currentPlayer を使う。
 * 未確認の CPU を探して先に打たせると、その手が currentPlayer（人間の席など）の
 * 操作として適用されてしまう。
 *
 * オンラインでは給料日に全員が同時に手を送れて、手は自分の playerID で適用されるので、
 * 未確認の CPU の席を探す。
 */
export function chooseCpuActor(
    G: GameState,
    currentPlayer: string,
    cpuPlayers: string[],
    options: { learned: boolean; online: boolean },
): string {
    if (options.learned) {
        return String(G.paydayState?.currentPlayerIndex ?? G.cleanupState?.currentPlayerIndex ?? currentPlayer);
    }
    if (options.online && G.phase === 'payday' && G.paydayState) {
        const unconfirmedPid = Object.keys(G.paydayState.playerStates)
            .find((pid) => {
                const ps = G.paydayState!.playerStates[pid] as PaydayPlayerState | undefined;
                return !!ps && !ps.confirmed && ps.step !== 'done' && cpuPlayers.includes(pid);
            });
        return unconfirmedPid ?? String(G.paydayState.currentPlayerIndex);
    }
    return currentPlayer;
}
