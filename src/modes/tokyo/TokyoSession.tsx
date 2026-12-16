// ============================================================
// TokyoSession.tsx — TOKYO 対局クライアントの安定マウントラッパー
// 親コンポーネントの再描画で boardgame.io Client が初期化されないよう固定
// ============================================================
import { useMemo, useRef } from 'react';
import { Client } from 'boardgame.io/react';
import { createTokyoGame } from './tokyoGame';
import { TokyoBoard } from './TokyoBoard';

interface TokyoSessionProps {
    seed: number;
    numPlayers: number;
    onRematch: () => void;
    onExit: () => void;
}

export function TokyoSession({ seed, numPlayers, onRematch, onExit }: TokyoSessionProps) {
    const onRematchRef = useRef(onRematch);
    const onExitRef = useRef(onExit);
    onRematchRef.current = onRematch;
    onExitRef.current = onExit;

    const TokyoClient = useMemo(() => {
        const BoardWrapper = (props: any) => (
            <TokyoBoard
                {...props}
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
