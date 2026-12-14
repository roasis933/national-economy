// メセナの上達モード：あなたの手番の局面を、研究で採用した先読み（glory-rl 2ad5873 の mecenat/search.ts）で調べる。
// Web Worker の中で動く。研究の searchDecide と同じ順番で世界を引き、同じ候補を同じ順に調べ、同じ規則で刈り込み・推奨を
// 決める（scripts/check-mecenat-search-parity.mjs で一致を確かめる）。違うのは次の2点だけで、推奨の選び方は変えない。
//   1. 1世界ずつ進める（途中経過を返し、合間にほかのメッセージを受け取れるように）。
//   2. 各ロールアウトの結果から、順位報酬に加えて「1位になったか」と順位も控える（表示用）。
// 判定のために、あなたが選んだ手を、調べ終えたあとで同じ世界に足して調べる（推奨には使わない）。
import { DeterminizeError, MecenatMatch, decide, forward, type EngineNet } from './mecenatSearchEngine.mjs';
import type { MecenatRecordedAction } from './mecenatRecord';

type Move = [string, (string | number)?];
type Runtime = { rng: number; uid: number };

/** 研究で採用した設定（glory-rl 2ad5873 M4b、Bronze ＋ 64 世界。刈り込みは 8・16・32 世界の時点） */
export const MECENAT_SEARCH_OPTIONS = {
    worlds: 64, phases: ['work'], margin: 2, topk: 4, minWorlds: 8, stages: [16, 32],
} as const;

export interface MecenatAssistRequest {
    position: number;
    seed: number;
    actions: MecenatRecordedAction[];
    /** Web 版の観測が出した候補手。エンジン側と食い違えば調べない */
    moves: Move[];
}

export interface MecenatAssistResult {
    position: number;
    round: number;
    phase: string;
    moves: Move[];
    /** Bronze がその手を選ぶ確率（表示の並べ替えには使わない） */
    policy: number[];
    /** Bronze の第一候補（先読みの基準） */
    policyIndex: number;
    /** 先読みしたか（労働フェーズで候補が2つ以上）。false なら勝率・順位は出さない */
    searched: boolean;
    /** 先読みを最後まで終えたか（推奨・判定はこれが true になってから） */
    complete: boolean;
    /** 引いた世界の数と上限 */
    worlds: number;
    target: number;
    /** 先読みの対象にした候補（方策の上位4つ。第一候補を必ず含む） */
    evaluated: number[];
    /** 途中で打ち切った候補（第一候補に対する順位報酬の差が 0 以下だった） */
    pruned: number[];
    /** 候補ごとに調べた世界の数（あとから足した分を含む） */
    n: number[];
    /** 候補ごとの1位の割合（見積もり）。調べていない候補は null */
    win: (number | null)[];
    /** 候補ごとの平均順位（1〜4）。調べていない候補は null */
    rank: (number | null)[];
    /** 研究と同じ値：第一候補に対する順位報酬の差の平均・標準誤差・比べた世界の数（推奨の根拠） */
    gains: (number | null)[];
    gainSe: (number | null)[];
    gainN: number[];
    /** 推奨（研究の searchDecide が選ぶ手）。先読みを終えるまで null */
    best: number | null;
    /** 推奨の手と同じ世界で比べた、平均順位の差（候補 − 推奨。正は損）・その標準誤差・比べた世界の数 */
    loss: (number | null)[];
    lossSe: (number | null)[];
    lossN: number[];
    rollouts: number;
    /** 'determinize'：局面を作り直せず、先読みしなかった */
    fallback?: 'determinize';
    error?: 'mismatch' | 'failed';
}

/** samples[i][w] = [順位報酬, 1位か 0/1, 順位] */
type Sample = [number, number, number];

type Engine = InstanceType<typeof MecenatMatch>;

const softmax = (logits: number[]) => {
    const max = Math.max(...logits);
    const exps = logits.map(l => Math.exp(l - max));
    const total = exps.reduce((s, v) => s + v, 0);
    return exps.map(v => v / total);
};

const isMove = (value: unknown): value is string | number => typeof value === 'string' || typeof value === 'number';

/** 配りの番号と記録した手から、最初から打ち直して局面を作る（混ぜ直しの追跡は最初からの履歴が要る） */
export function replayMecenatMatch(seed: number, actions: MecenatRecordedAction[]): Engine {
    const match = new MecenatMatch(seed);
    for (const { round, player, move, args } of actions) {
        if (round !== match.state.round || Number(player) !== match.actor || args.length > 1 || !args.every(isMove))
            throw new Error('replay drift');
        match.replayAcceptedMove(args.length === 0 ? [move] : [move, args[0]]);
    }
    return match;
}

/** 世界の乱数（局面ごとに別。配りの番号だけから決まり、隠れた情報は読まない） */
export function mecenatSearchRuntime(seed: number, position: number): Runtime {
    return { rng: (seed ^ Math.imul(position + 1, 0x85ebca6b) ^ 0x5bd1e995) >>> 0, uid: 0 };
}

/** 1つの局面の調べ物。step() を呼ぶたびに世界を1つ進める */
export class MecenatAssistJob {
    readonly position: number;
    private readonly match: Engine;
    private readonly net: EngineNet;
    private readonly actor: number;
    private readonly rng: Runtime;
    private readonly policyIndex: number;
    private readonly evaluated: number[];
    private considered: number[];
    private readonly samples: Sample[][];
    private readonly worldList: Engine[] = [];
    private w = 0;
    private finished: boolean;
    private rollouts = 0;
    private fallback?: 'determinize';
    private failed = false;
    /** 判定のために足した手（あなたが選んだ手） */
    private extra = new Set<number>();
    private readonly base: Pick<MecenatAssistResult, 'position' | 'round' | 'phase' | 'moves' | 'policy' | 'policyIndex' | 'target'>;

    constructor(request: MecenatAssistRequest, match: Engine, net: EngineNet, rng = mecenatSearchRuntime(request.seed, request.position)) {
        this.position = request.position;
        this.match = match;
        this.net = net;
        this.actor = match.actor;
        this.rng = rng;
        const frame = match.observation();
        const plain = decide(net, frame.x, frame.a, null);
        const { logits } = forward(net, frame.x, frame.a);
        this.policyIndex = plain.index;
        this.samples = frame.a.map(() => []);
        const opts = MECENAT_SEARCH_OPTIONS;
        const searched = frame.a.length >= 2 && (opts.phases as readonly string[]).includes(match.state.phase);
        let considered = frame.a.map((_, i) => i);
        if (searched && opts.topk < frame.a.length) {
            considered = considered.sort((i, j) => logits[j] - logits[i] || i - j).slice(0, opts.topk);
            if (!considered.includes(plain.index)) considered[considered.length - 1] = plain.index;
        }
        this.considered = searched ? considered : [];
        this.evaluated = [...this.considered];
        this.finished = !searched;
        this.base = {
            position: request.position, round: match.state.round, phase: match.state.phase,
            moves: request.moves, policy: softmax(logits), policyIndex: plain.index, target: opts.worlds,
        };
    }

    get searched() { return this.evaluated.length > 0 && !this.fallback; }

    /** 調べ物が残っていない */
    get done() {
        return this.failed || this.finished && this.pendingExtra().length === 0;
    }

    /** あなたが選んだ手を、判定のために同じ世界で調べる（推奨には使わない） */
    include(index: number) {
        if (!this.searched || this.released || index < 0 || index >= this.samples.length) return;
        this.extra.add(index);
    }

    private pendingExtra() {
        if (!this.finished || this.fallback || this.released) return [];
        return [...this.extra].filter(i => this.samples[i].length < this.w);
    }

    private released = false;
    /** 引いた世界を手放す（判定のための追加を終えたあと。iPhone でメモリを使い過ぎないように） */
    release() {
        if (!this.done) return;
        this.released = true;
        this.worldList.length = 0;
    }

    private rollout(world: Engine, move: number): Sample {
        // 研究の rollout と同じ：複製して手を打ち、全席が Bronze の最有力の手で最後まで打つ
        const game = world.clone();
        game.step(move);
        while (!game.done) {
            const view = game.observation();
            game.step(decide(this.net, view.x, view.a, null).index);
        }
        const r = game.result();
        return [r.rewards[this.actor], r.winners[this.actor] ? 1 : 0, r.ranks[this.actor]];
    }

    private gain(i: number) {
        const p = this.samples[this.policyIndex];
        return this.samples[i].reduce((s, v, w) => s + v[0] - p[w][0], 0) / this.samples[i].length;
    }

    /** 1世界ぶん進める（研究の searchDecide のループ1回と同じ）。重い：数十ミリ秒〜数秒 */
    step() {
        if (this.done) return;
        try {
            if (this.finished) {
                // 判定のために足した手：引いた世界を1つずつ埋める
                for (const i of this.pendingExtra()) this.samples[i].push(this.rollout(this.worldList[this.samples[i].length], i));
                return;
            }
            const opts = MECENAT_SEARCH_OPTIONS;
            const w = this.w;
            if (w >= opts.worlds) { this.finished = true; return; }
            const prunes = opts.margin > 0 && w > 0 && (w === opts.minWorlds || (opts.stages as readonly number[]).includes(w));
            if (prunes) {
                const kept = this.considered.filter(i => i === this.policyIndex || this.gain(i) > 1e-9);
                for (const i of this.considered) if (!kept.includes(i)) this.prunedAt.set(i, this.samples[i].length);
                this.considered = kept;
                if (this.considered.length < 2) { this.finished = true; return; }
            }
            let world: Engine;
            try {
                world = this.match.determinize(this.rng);
            } catch (error) {
                if (error instanceof DeterminizeError) { this.fallback = 'determinize'; this.finished = true; return; }
                throw error;
            }
            this.worldList.push(world);
            for (const i of this.considered) { this.samples[i].push(this.rollout(world, i)); this.rollouts++; }
            this.w = w + 1;
            if (this.w >= opts.worlds) this.finished = true;
        } catch {
            this.failed = true;
        }
    }

    /** 研究の searchDecide の結果と同じ形の値（一致検査に使う） */
    decision() {
        const pairs = (i: number) => this.samples[i].map((v, w) => v[0] - this.samples[this.policyIndex][w][0]);
        // 推奨は、研究と同じ：刈り込みを生き残った候補のうち、対の差の平均が margin × SE を超え、一番大きい手
        let best = this.policyIndex;
        let bestGain = 0;
        for (const i of this.considered) {
            if (i === this.policyIndex) continue;
            const d = this.searchPairs(i);
            if (d.length < 2) continue;
            const mean = d.reduce((s, v) => s + v, 0) / d.length;
            const se = Math.sqrt(d.reduce((s, v) => s + (v - mean) ** 2, 0) / (d.length - 1) / d.length);
            if (mean > MECENAT_SEARCH_OPTIONS.margin * se && mean > 1e-9 && mean > bestGain) { bestGain = mean; best = i; }
        }
        const counts = this.searchCounts();
        const gainN = counts.map(n => Math.min(n, counts[this.policyIndex]));
        const gains = gainN.map((n, i) => n ? pairs(i).slice(0, n).reduce((s, v) => s + v, 0) / n : null);
        const gainSe = gainN.map((n, i) => {
            if (n < 2) return null;
            const d = pairs(i).slice(0, n), m = gains[i]!;
            return Math.sqrt(d.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1) / n);
        });
        return { index: best, policyIndex: this.policyIndex, gains, gainSe, gainN, rollouts: this.rollouts };
    }

    /** 刈り込まれた候補と、刈り込まれた時点の世界の数 */
    private readonly prunedAt = new Map<number, number>();

    /** 探索の中で数えた世界の数（判定のためにあとから足した分は除く） */
    private searchCounts() {
        return this.samples.map((s, i) => Math.min(s.length, this.evaluatedLength(i)));
    }

    /** 候補 i が探索の中で調べられた世界の数：刈り込まれた候補は刈り込みの時点まで */
    private evaluatedLength(i: number) {
        if (!this.evaluated.includes(i)) return 0;
        return this.prunedAt.get(i) ?? this.w;
    }

    private searchPairs(i: number) {
        const n = this.searchCounts()[i];
        return this.samples[i].slice(0, n).map((v, w) => v[0] - this.samples[this.policyIndex][w][0]);
    }

    result(): MecenatAssistResult {
        const searched = this.searched;
        const complete = this.finished && !this.failed;
        const n = this.samples.map(s => s.length);
        const mean = (i: number, k: 0 | 1 | 2) => n[i] ? this.samples[i].reduce((t, v) => t + v[k], 0) / n[i] : null;
        const d = searched ? this.decision() : null;
        const best = searched && complete ? d!.index : null;
        const lossN = n.map(k => best === null ? 0 : Math.min(k, n[best]));
        const lossPairs = (i: number) => Array.from({ length: lossN[i] }, (_, w) => this.samples[i][w][2] - this.samples[best!][w][2]);
        const loss = lossN.map((k, i) => k ? lossPairs(i).reduce((s, v) => s + v, 0) / k : null);
        const lossSe = lossN.map((k, i) => {
            if (k < 2) return null;
            const p = lossPairs(i), m = loss[i]!;
            return Math.sqrt(p.reduce((s, v) => s + (v - m) ** 2, 0) / (k - 1) / k);
        });
        return {
            ...this.base,
            searched, complete,
            worlds: this.w,
            evaluated: searched ? [...this.evaluated] : [],
            pruned: searched ? this.evaluated.filter(i => !this.considered.includes(i)) : [],
            n,
            win: searched ? n.map((_, i) => mean(i, 1)) : n.map(() => null),
            rank: searched ? n.map((_, i) => mean(i, 2)) : n.map(() => null),
            gains: d?.gains ?? n.map(() => null),
            gainSe: d?.gainSe ?? n.map(() => null),
            gainN: d?.gainN ?? n.map(() => 0),
            best, loss, lossSe, lossN,
            rollouts: this.rollouts,
            ...(this.fallback ? { fallback: this.fallback } : {}),
            ...(this.failed ? { error: 'failed' as const } : {}),
        };
    }
}

/** 局面を作り、Web 版の候補手と一致するか確かめてから調べ物を作る */
export function createMecenatAssistJob(request: MecenatAssistRequest, net: EngineNet) {
    const match = replayMecenatMatch(request.seed, request.actions);
    const moves = match.legal().map(candidate => candidate.move);
    if (JSON.stringify(moves) !== JSON.stringify(request.moves)) return null;
    return new MecenatAssistJob(request, match, net);
}
