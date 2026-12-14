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

export interface PerfSummary {
    aiInference: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    gameLogic: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    uiRender: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    animation: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    artificialWait: { count: number; totalMs: number; avgMs: number; p95Ms: number; maxMs: number };
    discardByCount: Record<number, { count: number; avgMs: number; maxMs: number }>;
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

class PerfMetricsCollector {
    private buckets: Record<PerfBucket, BucketStats> = {
        aiInference: makeBucket(),
        gameLogic: makeBucket(),
        uiRender: makeBucket(),
        animation: makeBucket(),
        artificialWait: makeBucket(),
    };
    private discardByCount = new Map<number, { count: number; totalMs: number; maxMs: number }>();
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
        return {
            aiInference: summarize(this.buckets.aiInference),
            gameLogic: summarize(this.buckets.gameLogic),
            uiRender: summarize(this.buckets.uiRender),
            animation: summarize(this.buckets.animation),
            artificialWait: summarize(this.buckets.artificialWait),
            discardByCount: discardObj,
            cpuActionCount: this.cpuActionCount,
            cpuSubMoveBatches: this.cpuSubMoveBatches,
        };
    }
}

export const perfMetrics = new PerfMetricsCollector();

if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__nePerfMetrics = perfMetrics;
}
