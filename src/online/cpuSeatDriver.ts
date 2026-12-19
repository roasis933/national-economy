// ============================================================
// cpuSeatDriver.ts — オンライン対戦の CPU 席（ホストの端末の中で動かす）
// CPU は自分の席のクライアントが受け取る見え方（playerView で他人の手札・山札が隠れた状態）
// だけで手を決め、その席のクライアントから手を送る。人の席と同じくホストのゲームが手番を検証する。
// ============================================================
import type { AIDifficulty } from '../bots';
import { decideCPUMove } from '../bots';
import { chooseTokyoBotMove } from '../modes/tokyo/tokyoBot';
import type { TokyoGameState } from '../modes/tokyo/tokyoTypes';
import { isTokyoState } from '../uiCardResolver';
import type { GameState } from '../types';

type SeatClient = {
    getState: () => { G: unknown; ctx: { currentPlayer: string; gameover?: unknown } } | null;
    subscribe: (fn: (state: unknown) => void) => () => void;
    moves: Record<string, ((...args: unknown[]) => void) | undefined>;
};

export type CpuMove = { moveName: string; args: unknown[] };

/** この CPU 席が、いま操作する番か（給料日・手札整理は、トウキョウ以外は全員が同時に処理する） */
export function isCpuSeatToAct(G: GameState, currentPlayer: string, pid: string): boolean {
    if (G.phase === 'gameEnd') return false;
    if (!isTokyoState(G)) {
        if (G.phase === 'payday' && G.paydayState) {
            const ps = G.paydayState.playerStates[pid];
            return !!ps && !ps.confirmed && ps.step !== 'done';
        }
        if (G.phase === 'cleanup' && G.cleanupState) {
            const cs = G.cleanupState.playerStates[pid];
            return !!cs && !cs.confirmed && cs.excessCount > 0;
        }
    }
    return currentPlayer === pid;
}

/** CPU 席の次の一手（席の見え方だけで決める） */
export function decideCpuSeatMove(G: GameState, pid: string, difficulty: AIDifficulty): CpuMove | null {
    if (isTokyoState(G)) return chooseTokyoBotMove(G as unknown as TokyoGameState, pid);
    return decideCPUMove(G, pid, difficulty);
}

/**
 * CPU 席を動かし始める。戻り値で止める。
 * paceMs：労働者を置くなど人が目で追う手の間隔。カード選びの続きは短い間隔で打つ。
 */
export function startCpuSeat(
    client: SeatClient,
    pid: string,
    difficulty: AIDifficulty,
    pace: { mainMs: number; subMs: number } = { mainMs: 900, subMs: 220 },
): () => void {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let lastTried: unknown = null;

    const schedule = (delay: number) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(step, delay);
    };

    function step() {
        timer = null;
        if (stopped) return;
        const state = client.getState();
        if (!state || state.ctx.gameover) return;
        const G = state.G as GameState;
        if (!isCpuSeatToAct(G, state.ctx.currentPlayer, pid)) return;
        // 同じ局面で同じ手を何度も送らない（手が通らなかったときは、見張りの時計でもう一度考える）
        if (lastTried === state.G) {
            schedule(1500);
            lastTried = null;
            return;
        }
        let move: CpuMove | null = null;
        try {
            move = decideCpuSeatMove(G, pid, difficulty);
        } catch (error) {
            console.error('[cpu seat]', pid, error);
        }
        const fn = move ? client.moves[move.moveName] : undefined;
        if (!move || !fn) {
            schedule(1500);
            return;
        }
        lastTried = state.G;
        fn(...move.args);
        // 手が通れば購読側（onState）が次の手を予約している。局面が変わらなかったとき（手が通らなかった）だけ、少し待って見直す
        if (client.getState()?.G === state.G) schedule(1500);
    }

    const onState = () => {
        if (stopped) return;
        const state = client.getState();
        if (!state) return;
        const G = state.G as GameState;
        if (!isCpuSeatToAct(G, state.ctx.currentPlayer, pid)) {
            if (timer) clearTimeout(timer);
            timer = null;
            return;
        }
        // 労働者を置く手は人が目で追えるように間をあけ、カード選びの続きや給料日は短く打つ
        const sub = G.phase !== 'work' || !!(G.discardState || G.buildState || G.designOfficeState || G.dualConstructionState);
        const delay = sub ? pace.subMs : pace.mainMs;
        schedule(delay);
    };

    const unsubscribe = client.subscribe(onState);
    onState();
    return () => {
        stopped = true;
        if (timer) clearTimeout(timer);
        unsubscribe();
    };
}
