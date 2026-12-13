import type { Move } from './learnedObservation';
import type { NetSpec } from './learnedPolicy';

type Runtime = { rng: number; uid: number };
type SearchOptions = { worlds: number; phases: string[]; margin: number; minWorlds: number; stages: number[]; threads: number };
type SearchDecision = { index: number; searched: boolean; gains?: (number | null)[]; gainSe?: (number | null)[]; gainN?: number[]; rollouts?: number };
export class Match {
    constructor(seed: number, keepLog: boolean, version: 'glory', observationVersion: 3, ruleset: 'r1' | 'r2' | 'r3');
    readonly state: { round: number; phase: string };
    readonly runtime: Runtime;
    readonly actor: number;
    observation(): { x: number[]; a: number[][] };
    legal(): { move: Move }[];
    replayAcceptedMove(move: Move): void;
}

export function loadNet(spec: NetSpec): unknown;
export function searchDecide(match: Match, net: unknown, options: SearchOptions, rng: Runtime): SearchDecision;
