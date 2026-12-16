// ============================================================
// TokyoSession.tsx — TOKYO 対局クライアント（本家 Board.tsx 共通UI利用）
// 親コンポーネントの再描画で boardgame.io Client が初期化されないよう固定
// ============================================================
import { useMemo, useRef } from 'react';
import { Client } from 'boardgame.io/react';
import type { CPUConfig } from '../../App';
import { Board } from '../../Board';
import { createTokyoGame } from './tokyoGame';

interface TokyoSessionProps {
    seed: number;
    numPlayers: number;
    cpuConfig: CPUConfig;
    onRematch: () => void;
    onExit: () => void;
}

export function TokyoSession({ seed, numPlayers, cpuConfig, onRematch, onExit }: TokyoSessionProps) {
    const cpuConfigRef = useRef(cpuConfig);
    const onRematchRef = useRef(onRematch);
    const onExitRef = useRef(onExit);
    cpuConfigRef.current = cpuConfig;
    onRematchRef.current = onRematch;
    onExitRef.current = onExit;

    const TokyoClient = useMemo(() => {
        const BoardWrapper = (props: any) => (
            <Board
                {...props}
                cpuConfig={cpuConfigRef.current}
                onRematch={() => onRematchRef.current()}
                onExit={() => onExitRef.current()}
            />
        );
        return Client({
            game: createTokyoGame(seed),
            board: BoardWrapper,
            numPlayers,
            debug: false,
        });
    }, [seed, numPlayers]);

    return <TokyoClient />;
}
