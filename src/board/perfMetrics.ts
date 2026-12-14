export type PerfBucket =
    | 'aiInference'
    | 'gameLogic'
    | 'uiRender'
    | 'animation'
    | 'artificialWait';

interface BucketStats {
    count: number;
    totalMs: number;
    maxMs: number;
    samples: number[];
}

export interface AdviceMetricSample {
    game: 'glory' | 'mecenat';
    wasCold: boolean;
    modelInitMs: number;
    observationMs: number;
    inferenceMs: number;
    searchMs: number;
    uiReflectMs: number;
    turnToDisplayMs: number;
    timestamp: number;
}

export interface AdviceFieldStats {
    count: number;
    avgMs: number;
    maxMs: number;
}

export interface BucketedAdviceStats {
    count: number;
    modelInitMs: AdviceFieldStats;
    observationMs: AdviceFieldStats;
    inferenceMs: AdviceFieldStats;
    searchMs: AdviceFieldStats;
    uiReflectMs: AdviceFieldStats;
    turnToDisplayMs: AdviceFieldStats;
}

export interface AdviceSummary {
    count: number;
    cold: BucketedAdviceStats;
    warm: BucketedAdviceStats;
    latest: AdviceMetricSample | null;
    samples: AdviceMetricSample[];
}

export interface PerfSummary {
    aiInference: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    gameLogic: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    uiRender: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    animation: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    artificialWait: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    discardByCount: Record<number, { count: number; avgMs: number; maxMs: number }>;
    discardWallByCount: Record<number, { count: number; avgMs: number; maxMs: number }>;
    cpuActionCount: number;
    cpuSubMoveBatches: number;
}

const MAX_SAMPLES = 400;

function makeBucket(): BucketStats {
    return { count: 0, totalMs: 0, maxMs: 0, samples: [] };
}

function summarize(b: BucketStats) {
    const sorted = b.samples.slice().sort((a, c) => a - c);
    const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    const avg = b.count > 0 ? b.totalMs / b.count : 0;
    return {
        count: b.count,
        totalMs: Math.round(b.totalMs * 10) / 10,
        avgMs: Math.round(avg * 10) / 10,
        p95Ms: Math.round(p95 * 10) / 10,
        maxMs: Math.round(b.maxMs * 10) / 10,
    };
}

function round2(v: number): number {
    return Math.round(v * 100) / 100;
}

function summarizeAdviceField(values: number[]): AdviceFieldStats {
    if (values.length === 0) return { count: 0, avgMs: 0, maxMs: 0 };
    let total = 0;
    let max = 0;
    for (const v of values) {
        total += v;
        if (v > max) max = v;
    }
    return {
        count: values.length,
        avgMs: round2(total / values.length),
        maxMs: round2(max),
    };
}

function summarizeAdviceBucket(samples: AdviceMetricSample[]): BucketedAdviceStats {
    return {
        count: samples.length,
        modelInitMs: summarizeAdviceField(samples.map(s => s.modelInitMs)),
        observationMs: summarizeAdviceField(samples.map(s => s.observationMs)),
        inferenceMs: summarizeAdviceField(samples.map(s => s.inferenceMs)),
        searchMs: summarizeAdviceField(samples.map(s => s.searchMs)),
        uiReflectMs: summarizeAdviceField(samples.map(s => s.uiReflectMs)),
        turnToDisplayMs: summarizeAdviceField(samples.map(s => s.turnToDisplayMs)),
    };
}

class PerfMetricsCollector {
    private buckets: Record<PerfBucket, BucketStats> = {
        aiInference: makeBucket(),
        gameLogic: makeBucket(),
        uiRender: makeBucket(),
        animation: makeBucket(),
        artificialWait: makeBucket(),
    };
    private discardByCount = new Map<number, { count: number; totalMs: number; maxMs: number }>();
    private discardWallByCount = new Map<number, { count: number; totalMs: number; maxMs: number }>();
    private adviceSamples: AdviceMetricSample[] = [];
    private cpuActionCount = 0;
    private cpuSubMoveBatches = 0;

    reset(): void {
        this.buckets = {
            aiInference: makeBucket(),
            gameLogic: makeBucket(),
            uiRender: makeBucket(),
            animation: makeBucket(),
            artificialWait: makeBucket(),
        };
        this.discardByCount.clear();
        this.discardWallByCount.clear();
        this.adviceSamples = [];
        this.cpuActionCount = 0;
        this.cpuSubMoveBatches = 0;
    }

    record(bucket: PerfBucket, durationMs: number): void {
        if (!Number.isFinite(durationMs) || durationMs < 0) return;
        const b = this.buckets[bucket];
        b.count += 1;
        b.totalMs += durationMs;
        if (durationMs > b.maxMs) b.maxMs = durationMs;
        if (b.samples.length < MAX_SAMPLES) {
            b.samples.push(durationMs);
        }
    }

    recordDiscard(cardCount: number, durationMs: number): void {
        if (cardCount <= 0 || !Number.isFinite(durationMs) || durationMs < 0) return;
        const entry = this.discardByCount.get(cardCount) ?? { count: 0, totalMs: 0, maxMs: 0 };
        entry.count += 1;
        entry.totalMs += durationMs;
        if (durationMs > entry.maxMs) entry.maxMs = durationMs;
        this.discardByCount.set(cardCount, entry);
    }

    recordDiscardWallClock(count: number, wallMs: number): void {
        if (count <= 0 || !Number.isFinite(wallMs) || wallMs < 0) return;
        const entry = this.discardWallByCount.get(count) ?? { count: 0, totalMs: 0, maxMs: 0 };
        entry.count += 1;
        entry.totalMs += wallMs;
        if (wallMs > entry.maxMs) entry.maxMs = wallMs;
        this.discardWallByCount.set(count, entry);
    }

    recordAdvice(sample: Omit<AdviceMetricSample, 'timestamp'>): void {
        const clean = (v: number) => (Number.isFinite(v) && v >= 0 ? round2(v) : 0);
        const entry: AdviceMetricSample = {
            game: sample.game,
            wasCold: Boolean(sample.wasCold),
            modelInitMs: clean(sample.modelInitMs),
            observationMs: clean(sample.observationMs),
            inferenceMs: clean(sample.inferenceMs),
            searchMs: clean(sample.searchMs),
            uiReflectMs: clean(sample.uiReflectMs),
            turnToDisplayMs: clean(sample.turnToDisplayMs),
            timestamp: Date.now(),
        };
        if (this.adviceSamples.length >= MAX_SAMPLES) {
            this.adviceSamples.shift();
        }
        this.adviceSamples.push(entry);
    }

    adviceSummary(): AdviceSummary {
        const coldSamples = this.adviceSamples.filter(s => s.wasCold);
        const warmSamples = this.adviceSamples.filter(s => !s.wasCold);
        return {
            count: this.adviceSamples.length,
            cold: summarizeAdviceBucket(coldSamples),
            warm: summarizeAdviceBucket(warmSamples),
            latest: this.adviceSamples.length > 0 ? this.adviceSamples[this.adviceSamples.length - 1] : null,
            samples: this.adviceSamples.slice(),
        };
    }

    recordCpuAction(isSubMoveBatch = false): void {
        this.cpuActionCount += 1;
        if (isSubMoveBatch) this.cpuSubMoveBatches += 1;
    }

    summary(): PerfSummary {
        const discardObj: Record<number, { count: number; avgMs: number; maxMs: number }> = {};
        for (const [k, v] of this.discardByCount.entries()) {
            discardObj[k] = {
                count: v.count,
                avgMs: Math.round((v.totalMs / v.count) * 10) / 10,
                maxMs: Math.round(v.maxMs * 10) / 10,
            };
        }
        const discardWallObj: Record<number, { count: number; avgMs: number; maxMs: number }> = {};
        for (const [k, v] of this.discardWallByCount.entries()) {
            discardWallObj[k] = {
                count: v.count,
                avgMs: Math.round((v.totalMs / v.count) * 10) / 10,
                maxMs: Math.round(v.maxMs * 10) / 10,
            };
        }
        return {
            aiInference: summarize(this.buckets.aiInference),
            gameLogic: summarize(this.buckets.gameLogic),
            uiRender: summarize(this.buckets.uiRender),
            animation: summarize(this.buckets.animation),
            artificialWait: summarize(this.buckets.artificialWait),
            discardByCount: discardObj,
            discardWallByCount: discardWallObj,
            cpuActionCount: this.cpuActionCount,
            cpuSubMoveBatches: this.cpuSubMoveBatches,
        };
    }
}

export const perfMetrics = new PerfMetricsCollector();

if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__nePerfMetrics = perfMetrics;
}
