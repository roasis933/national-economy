// src/mecenatSearchEngine.mjs（研究の mecenat/match.ts・search.ts・policy.ts の写し）の型。使う分だけ書く。
type Runtime = { rng: number; uid: number };
type Move = [string, (string | number)?];
export type EngineNet = { readonly __engineNet: unique symbol };
export class DeterminizeError extends Error {}
export class MecenatMatch {
    constructor(seed: number, keepLog?: boolean);
    readonly state: { round: number; phase: string; startPlayer: number };
    readonly actor: number;
    readonly done: boolean;
    observation(): { x: number[]; a: number[][] };
    legal(): { move: Move; feature: number[] }[];
    step(index: number): void;
    replayAcceptedMove(move: Move): void;
    determinize(rng: Runtime): MecenatMatch;
    clone(): MecenatMatch;
    result(): { points: number[]; ranks: number[]; winners: boolean[]; rewards: number[] };
}
export function loadNet(spec: unknown): EngineNet;
export function decide(net: EngineNet, x: number[], a: number[][], rng: unknown): { index: number; logProb: number; value: number };
export function forward(net: EngineNet, x: number[], a: number[][]): { logits: number[]; value: number };
export function rollout(world: MecenatMatch, move: number, net: EngineNet, actor: number): number;
export function searchDecide(match: MecenatMatch, net: EngineNet, options: object, rng: Runtime): {
    index: number; searched: boolean; fallback?: string; gains?: (number | null)[]; gainSe?: (number | null)[]; gainN?: number[]; rollouts?: number;
};
