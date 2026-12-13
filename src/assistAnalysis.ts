// 上達モード：あなたの手番の局面を Garnet の先読みで調べる（Web Worker の中で動く）
// 隠れた情報（相手の手札・山札の順）は、あなたから見える情報だけで作り直した「ありうる世界」を何通りも作って
// 平均する（Match.determinize）。各候補手を打ったあと、全員が Garnet の最有力の手で最後まで打ち、1位になった割合
// （勝率）と順位の点（1位 +1 / 2位 +1/3 / 3位 −1/3 / 4位 −1）を数える。
import { Match } from './learnedSearchEngine.mjs';
import { forward, type Net } from './learnedPolicy';
import type { Move } from './learnedObservation';
import { LEARNED_MATCH_RULESET } from './learnedSearchProtocol';
import type { GameState } from './types';

type ReplayAction = NonNullable<GameState['learnedMatch']>['actions'][number];

/** 先読みで手を比べるフェーズ。手札の捨て札選びなどの細かい切り替えは差がほぼ出ないので、Garnet の推し度だけ出す */
export const ASSIST_SEARCH_PHASES = ['work', 'build', 'designOffice', 'choice_village'];
/** 先読みする候補の数（Garnet の推し度の高い順）。あなたが選んだ手が外れていたら、あとから足す */
export const ASSIST_TOPK = 6;
/** 第一候補から乗り換えるのに要る、平均順位の差（位）と、ぶれ（標準誤差）の何倍か */
export const ASSIST_SWITCH_MIN_GAIN = 0.25;
export const ASSIST_SWITCH_SE = 2.5;

export interface AssistRequest {
    position: number;
    seed: number;
    actions: ReplayAction[];
    /** Web 版の learnedFrame が出した候補手。エンジン側と食い違えば調べない */
    moves: Move[];
    worlds: number;
}

export interface AssistResult {
    position: number;
    round: number;
    phase: string;
    moves: Move[];
    /** Garnet がその手を選ぶ確率（0〜1） */
    policy: number[];
    /** Garnet の評価値（局面の形勢、−1〜+1 の目安） */
    value: number;
    searched: boolean;
    /** 調べた世界の数 */
    worlds: number;
    target: number;
    /** 候補ごとの勝率（0〜1）。調べていない候補は null */
    win: (number | null)[];
    /** 候補ごとの平均順位（1〜4）。調べていない候補は null */
    rank: (number | null)[];
    /** 一番よい手との平均順位の差の標準誤差（同じ世界どうしで比べた値）。null は比べられない */
    rankSe: (number | null)[];
    /** 候補ごとの平均点差（自分の点 − 自分以外で一番高い人の点）。負けが決まった局面でも手の差が見える */
    margin: (number | null)[];
    /** 候補ごとに調べ終えた世界の数 */
    n: number[];
    best: number | null;
    error?: 'mismatch' | 'failed';
}

type Runtime = { rng: number; uid: number };
type EngineMatch = Match & {
    done: boolean;
    clone(): EngineMatch;
    determinize(rng: Runtime): EngineMatch;
    step(index: number): void;
    stepGreedy(score: (x: number[], a: number[][]) => number[]): void;
    result(): { winners: boolean[]; rewards: number[]; points: number[] };
};

const softmax = (logits: number[]) => {
    const max = Math.max(...logits);
    const exps = logits.map(l => Math.exp(l - max));
    const total = exps.reduce((s, v) => s + v, 0);
    return exps.map(v => v / total);
};

export function replayMatch(seed: number, actions: ReplayAction[]): EngineMatch {
    const match = new Match(seed, false, 'glory', 3, LEARNED_MATCH_RULESET) as EngineMatch;
    for (const { round, player, move, args } of actions) {
        if (round !== match.state.round || Number(player) !== match.actor || args.length > 1) throw new Error('replay drift');
        match.replayAcceptedMove(args.length === 0 ? [move] : [move, args[0]]);
    }
    return match;
}

/** 1つの局面の調べ物。step() を呼ぶたびに世界を1つ増やす（呼び出し側が合間に他の仕事を挟める） */
export class AssistJob {
    readonly position: number;
    readonly target: number;
    private readonly match: EngineMatch;
    private readonly net: Net;
    private readonly actor: number;
    private readonly rng: Runtime;
    private readonly worldsList: EngineMatch[] = [];
    private readonly considered: number[];
    /** samples[i][w] = [勝ち 0/1, 順位の点, 点差] */
    private readonly samples: ([number, number, number] | undefined)[][];
    readonly base: Omit<AssistResult, 'worlds' | 'win' | 'rank' | 'rankSe' | 'best' | 'margin' | 'n'>;
    private failed = false;

    constructor(request: AssistRequest, match: EngineMatch, net: Net) {
        this.position = request.position;
        this.target = request.worlds;
        this.match = match;
        this.net = net;
        this.actor = match.actor;
        this.rng = { rng: (request.seed ^ Math.imul(request.position + 1, 0x85ebca6b) ^ 0x5bd1e995) >>> 0, uid: 0 };
        const { x, a } = match.observation();
        const { logits, value } = forward(net, x, a);
        const policy = softmax(logits);
        const searched = a.length > 1 && ASSIST_SEARCH_PHASES.includes(match.state.phase);
        this.considered = searched
            ? policy.map((_, i) => i).sort((i, j) => policy[j] - policy[i] || i - j).slice(0, ASSIST_TOPK)
            : [];
        this.samples = a.map(() => []);
        this.base = {
            position: request.position, round: match.state.round, phase: match.state.phase,
            moves: request.moves, policy, value, searched, target: request.worlds,
        };
    }

    get done() {
        return this.failed || !this.base.searched || this.worldsList.length >= this.target && this.pending().length === 0;
    }

    /** あなたが選んだ手が先読みの対象外なら足す（それまでの世界でもさかのぼって調べる） */
    include(index: number) {
        if (!this.base.searched || this.considered.includes(index) || index < 0 || index >= this.samples.length) return;
        this.considered.push(index);
    }

    private pending() {
        return this.considered.filter(i => this.samples[i].length < this.worldsList.length);
    }

    private rollout(world: EngineMatch, index: number): [number, number, number] {
        const game = world.clone();
        game.step(index);
        const score = (x: number[], a: number[][]) => forward(this.net, x, a).logits;
        while (!game.done) game.stepGreedy(score);
        const r = game.result();
        const others = r.points.filter((_, seat) => seat !== this.actor);
        return [r.winners[this.actor] ? 1 : 0, r.rewards[this.actor], r.points[this.actor] - Math.max(...others)];
    }

    /** 世界を1つ足す（または、あとから足した候補を既存の世界で調べる）。重い：数十〜数百ミリ秒 */
    step() {
        if (this.done) return;
        try {
            const late = this.pending();
            if (late.length) {
                // あとから足した候補：既存の世界を1つずつ埋める
                for (const i of late) {
                    const w = this.samples[i].length;
                    this.samples[i].push(this.rollout(this.worldsList[w], i));
                }
                return;
            }
            const world = this.match.determinize(this.rng);
            this.worldsList.push(world);
            for (const i of this.considered) this.samples[i].push(this.rollout(world, i));
        } catch {
            this.failed = true;
        }
    }

    result(): AssistResult {
        const n = this.samples.map(s => s.length);
        const win = this.samples.map((s, i) => n[i] ? s.reduce((t, v) => t + v![0], 0) / n[i] : null);
        const reward = this.samples.map((s, i) => n[i] ? s.reduce((t, v) => t + v![1], 0) / n[i] : null);
        const margin = this.samples.map((s, i) => n[i] ? s.reduce((t, v) => t + v![2], 0) / n[i] : null);
        // 一番よい手：基本は Garnet の第一候補。ほかの手が平均順位で「ぶれを超えて」はっきり良いときだけ、そちらにする。
        // 24 局の試算はぶれが大きく、勝率や平均順位の小さな差で選ぶと、Garnet がまず選ばない手をすすめてしまう
        // （自己対局 9 局面の計測：差だけで選ぶと、96 局で見直して第一候補より本当に良かったのは 2 局面だけ）。
        const full = Math.max(1, this.worldsList.length);
        const ready = this.considered.filter(i => n[i] >= full && reward[i] !== null);
        let best: number | null = null;
        if (ready.length) {
            const anchor = ready.reduce((a, i) => this.base.policy[i] > this.base.policy[a] ? i : a, ready[0]);
            best = anchor;
            let bestGain = 0;
            for (const i of ready) {
                if (i === anchor) continue;
                const d = Array.from({ length: full }, (_, w) => 1.5 * (this.samples[i][w]![1] - this.samples[anchor][w]![1]));
                const gain = d.reduce((t, v) => t + v, 0) / full;
                const se = full > 1 ? Math.sqrt(d.reduce((t, v) => t + (v - gain) ** 2, 0) / (full - 1) / full) : Infinity;
                if (gain > Math.max(ASSIST_SWITCH_MIN_GAIN, ASSIST_SWITCH_SE * se) && gain > bestGain) { best = i; bestGain = gain; }
            }
        }
        const rank = reward.map(r => r === null ? null : 2.5 - 1.5 * r);
        const rankSe = this.samples.map((s, i) => {
            if (best === null || i === best) return best === null ? null : 0;
            const m = Math.min(s.length, this.samples[best].length);
            if (m < 2) return null;
            const d = Array.from({ length: m }, (_, w) => 1.5 * (this.samples[best!][w]![1] - s[w]![1]));
            const mean = d.reduce((t, v) => t + v, 0) / m;
            return Math.sqrt(d.reduce((t, v) => t + (v - mean) ** 2, 0) / (m - 1) / m);
        });
        return {
            ...this.base, worlds: this.worldsList.length, win, rank, rankSe, margin, n, best,
            ...(this.failed ? { error: 'failed' as const } : {}),
        };
    }
}

/** 局面を作り、Web 版の候補手と一致するか確かめてから調べ物を作る */
export function createAssistJob(request: AssistRequest, net: Net, cache?: { match: EngineMatch; position: number; seed: number }) {
    let match: EngineMatch;
    if (cache && cache.seed === request.seed && cache.position <= request.position) {
        match = cache.match.clone();
        for (const { round, player, move, args } of request.actions.slice(cache.position)) {
            if (round !== match.state.round || Number(player) !== match.actor || args.length > 1) throw new Error('replay drift');
            match.replayAcceptedMove(args.length === 0 ? [move] : [move, args[0]]);
        }
    } else {
        match = replayMatch(request.seed, request.actions);
    }
    const moves = match.legal().map(candidate => candidate.move);
    if (JSON.stringify(moves) !== JSON.stringify(request.moves)) return { match, job: null };
    return { match, job: new AssistJob(request, match, net) };
}
