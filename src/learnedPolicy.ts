// Browser port of glory-rl/policy.ts (4c8382c).

export interface NetSpec {
    input_size: number;
    width: number;
    /** float32 little-endian tensors, base64, in PyTorch layout ([out, in] for linear weights). */
    tensors: Record<string, string>;
}

export interface Net {
    inputSize: number;
    width: number;
    e0t: Float64Array; // encoder.0.weight transposed: [in, width], so sparse x adds whole rows
    e0b: Float64Array;
    e2w: Float64Array; e2b: Float64Array;
    move: Float64Array; target: Float64Array;
    a0w: Float64Array; a0b: Float64Array;
    a2w: Float64Array; a2b: Float64Array;
    vw: Float64Array; vb: number;
    // scratch buffers
    h1: Float64Array; state: Float64Array; f: Float64Array; t1: Float64Array; t2: Float64Array;
}

const MOVE_DIM = 12, TARGET_DIM = 20, FEATURE_DIM = MOVE_DIM + TARGET_DIM + 1;

function tensor(spec: NetSpec, name: string, size: number): Float64Array {
    const b64 = spec.tensors[name];
    if (b64 === undefined) throw new Error(`Missing tensor ${name}`);
    const bytes = Uint8Array.from(atob(b64), char => char.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    if (bytes.length !== size * 4) throw new Error(`Tensor ${name} has ${bytes.length / 4} values, expected ${size}`);
    const out = new Float64Array(size);
    for (let i = 0; i < size; i++) out[i] = view.getFloat32(i * 4, true);
    return out;
}

export function loadNet(spec: NetSpec): Net {
    const n = spec.input_size, w = spec.width;
    if (!Number.isInteger(n) || !Number.isInteger(w) || n <= 0 || w <= 0) throw new Error('Invalid network shape');
    const e0w = tensor(spec, 'encoder.0.weight', w * n);
    const e0t = new Float64Array(n * w);
    for (let i = 0; i < w; i++) for (let j = 0; j < n; j++) e0t[j * w + i] = e0w[i * n + j];
    return {
        inputSize: n, width: w, e0t,
        e0b: tensor(spec, 'encoder.0.bias', w),
        e2w: tensor(spec, 'encoder.2.weight', w * w), e2b: tensor(spec, 'encoder.2.bias', w),
        move: tensor(spec, 'move.weight', 32 * MOVE_DIM), target: tensor(spec, 'target.weight', 128 * TARGET_DIM),
        a0w: tensor(spec, 'actions.0.weight', w * FEATURE_DIM), a0b: tensor(spec, 'actions.0.bias', w),
        a2w: tensor(spec, 'actions.2.weight', w * w), a2b: tensor(spec, 'actions.2.bias', w),
        vw: tensor(spec, 'value.weight', w), vb: tensor(spec, 'value.bias', 1)[0],
        h1: new Float64Array(w), state: new Float64Array(w), f: new Float64Array(FEATURE_DIM),
        t1: new Float64Array(w), t2: new Float64Array(w),
    };
}

function dense(w: Float64Array, b: Float64Array, x: Float64Array, out: Float64Array, tanh: boolean) {
    const rows = out.length, cols = x.length;
    for (let i = 0; i < rows; i++) {
        let s = b[i];
        const o = i * cols;
        for (let j = 0; j < cols; j++) s += w[o + j] * x[j];
        out[i] = tanh ? Math.tanh(s) : s;
    }
}

/** Logits for every candidate and the state value. `x` longer than the net input is cut to the v1 prefix. */
export function forward(net: Net, x: number[], candidates: number[][]): {logits: number[]; value: number} {
    const w = net.width, n = Math.min(net.inputSize, x.length);
    if (x.length < net.inputSize) throw new Error('Observation shorter than the policy input');
    const h1 = net.h1;
    h1.set(net.e0b);
    for (let j = 0; j < n; j++) {
        const v = x[j];
        if (v === 0) continue;
        const o = j * w;
        for (let i = 0; i < w; i++) h1[i] += net.e0t[o + i] * v;
    }
    for (let i = 0; i < w; i++) h1[i] = Math.tanh(h1[i]);
    dense(net.e2w, net.e2b, h1, net.state, true);
    const scale = 1 / Math.sqrt(w), f = net.f, state = net.state;
    const logits: number[] = [];
    for (const c of candidates) {
        const mv = c[0], tg = c[1];
        if (!(mv >= 0 && mv < 32 && tg >= 0 && tg < 128)) throw new Error('Candidate index out of range');
        for (let k = 0; k < MOVE_DIM; k++) f[k] = net.move[mv * MOVE_DIM + k];
        for (let k = 0; k < TARGET_DIM; k++) f[MOVE_DIM + k] = net.target[tg * TARGET_DIM + k];
        f[FEATURE_DIM - 1] = c[2];
        dense(net.a0w, net.a0b, f, net.t1, true);
        dense(net.a2w, net.a2b, net.t1, net.t2, false);
        let s = 0;
        for (let k = 0; k < w; k++) s += net.t2[k] * state[k];
        logits.push(s * scale);
    }
    let value = net.vb;
    for (let k = 0; k < w; k++) value += net.vw[k] * state[k];
    return {logits, value};
}

/** splitmix32 stream, independent of the engine RNG. */
export function samplerRng(seed: number, salt: number): () => number {
    let s = (Math.imul(seed >>> 0, 0x9e3779b1) ^ Math.imul((salt >>> 0) + 0x632be5ab, 0x85ebca6b)) >>> 0;
    return () => {
        s = (s + 0x9e3779b9) >>> 0;
        let z = s;
        z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
        z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
        return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
    };
}

/** Choose a candidate: sample from softmax(logits) with `rng`, or take the first argmax when `rng` is null. */
export function decide(net: Net, x: number[], candidates: number[][], rng: (() => number) | null):
    {index: number; logProb: number; value: number} {
    const {logits, value} = forward(net, x, candidates);
    let max = -Infinity, best = 0;
    for (let i = 0; i < logits.length; i++) if (logits[i] > max) { max = logits[i]; best = i; }
    let total = 0;
    for (const l of logits) total += Math.exp(l - max);
    const logZ = max + Math.log(total);
    let index = best;
    if (rng) {
        let u = rng() * total;
        index = logits.length - 1;
        for (let i = 0; i < logits.length; i++) {
            u -= Math.exp(logits[i] - max);
            if (u < 0) { index = i; break; }
        }
    }
    return {index, logProb: logits[index] - logZ, value};
}
