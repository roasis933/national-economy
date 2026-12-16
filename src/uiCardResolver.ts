// ============================================================
// uiCardResolver.ts — 既存3作品 + TOKYO のUI層統一アダプタ
// 既存コア8ファイル（src/cards.ts, src/game.ts 等）に一切触れずに
// Board.tsx / ResultScreen / BoardEffectsLayer / themeUtils を共通化する
// ============================================================
import { CONSUMABLE_DEF_ID, getCardDef } from './cards';
import {
    calculateScores,
    canPlaceOwnedWorkplace,
    canPlacePublicWorkplace,
    getConstructionCost,
    getPaydaySale,
} from './game';
import { getMecenatEarthConstructionTotalCost } from './mecenat_rules';
import type { BuildingSlot, CardDef, GameState, PaydayPlayerState, PlayerState, Workplace } from './types';
import { getTokyoCardDef, getTokyoConstructionCost } from './modes/tokyo/tokyoCards';
import {
    calculateTokyoScores,
    canPlaceTokyoOwnBuilding,
    canPlaceTokyoPublicWorkplace,
    getMarunouchiPairCost,
    getTokyoPaydaySale,
} from './modes/tokyo/tokyoGame';
import type { TokyoGameState, TokyoPaydayPlayerState, TokyoPlayerState, TokyoWorkplace } from './modes/tokyo/tokyoTypes';

export function isTokyoState(G: unknown): boolean {
    return typeof G === 'object' && G !== null && (G as { version?: string }).version === 'tokyo';
}

export function asTokyoState(G: unknown): TokyoGameState | null {
    return isTokyoState(G) ? (G as TokyoGameState) : null;
}

export function resolveUiCardDef(defId: string): CardDef {
    if (defId.startsWith('tk_')) {
        const tk = getTokyoCardDef(defId);
        return {
            id: tk.id,
            name: tk.name,
            cost: tk.cost,
            vp: tk.vp,
            copies: tk.copies,
            tags: tk.tags,
            unsellable: tk.unsellable,
            consumeOnUse: false,
            effectText: tk.effectText,
            image: tk.image,
        };
    }
    if (defId === CONSUMABLE_DEF_ID) {
        return getCardDef(CONSUMABLE_DEF_ID);
    }
    return getCardDef(defId);
}

export function resolveConstructionCost(
    G: GameState | TokyoGameState,
    p: PlayerState | TokyoPlayerState,
    defId: string,
    costReduction: number,
): number {
    if (isTokyoState(G) || defId.startsWith('tk_')) {
        return getTokyoConstructionCost(p as TokyoPlayerState, defId, costReduction);
    }
    return getConstructionCost(p as PlayerState, defId, costReduction);
}

export function resolveCanPlacePublicWorkplace(
    G: GameState | TokyoGameState,
    pid: string,
    wp: Workplace | TokyoWorkplace,
): boolean {
    const tkG = asTokyoState(G);
    if (tkG) {
        return canPlaceTokyoPublicWorkplace(tkG, pid, wp as TokyoWorkplace);
    }
    const p = (G as GameState).players[pid];
    if (!p) return false;
    return canPlacePublicWorkplace(G as GameState, p, wp as Workplace);
}

export function resolveCanPlaceOwnBuilding(
    G: GameState | TokyoGameState,
    pid: string,
    slot: BuildingSlot,
): boolean {
    const tkG = asTokyoState(G);
    if (tkG) {
        const p = tkG.players[pid];
        if (!p) return false;
        const idx = p.buildings.findIndex(b => b.card.uid === slot.card.uid);
        if (idx < 0) return false;
        return canPlaceTokyoOwnBuilding(tkG, pid, idx);
    }
    const p = (G as GameState).players[pid];
    if (!p) return false;
    return canPlaceOwnedWorkplace(G as GameState, p, slot);
}

export function resolvePaydaySale(
    G: GameState | TokyoGameState,
    p: PlayerState | TokyoPlayerState,
    pps: PaydayPlayerState | TokyoPaydayPlayerState,
) {
    if (isTokyoState(G)) {
        return getTokyoPaydaySale(p as TokyoPlayerState, pps as TokyoPaydayPlayerState);
    }
    return getPaydaySale(p as PlayerState, pps as PaydayPlayerState);
}

export function resolveCalculateScores(G: GameState | TokyoGameState) {
    const tkG = asTokyoState(G);
    if (tkG) {
        return calculateTokyoScores(tkG).map(r => ({
            playerIndex: r.playerIndex,
            score: r.score,
            breakdown: {
                ...r.breakdown,
                hasLawOffice: r.breakdown.hasNagatacho,
            },
        }));
    }
    return calculateScores(G as GameState);
}

export function resolveDualPairCost(
    G: GameState | TokyoGameState,
    p: PlayerState | TokyoPlayerState,
    idx1: number,
    idx2: number,
): number {
    if (isTokyoState(G)) {
        return getMarunouchiPairCost(p as TokyoPlayerState, idx1, idx2);
    }
    return getMecenatEarthConstructionTotalCost(p as PlayerState, idx1, idx2);
}
