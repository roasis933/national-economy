import { describe, it, expect, beforeEach } from 'vitest';
import { getSpeedProfile, getCpuPaceMs, computeStagger, loadAnimSpeed, saveAnimSpeed } from './board/speedConfig';
import { perfMetrics } from './board/perfMetrics';

describe('Phase 5: CPU速度の演出と認識時間の分離・複数枚破棄並列化', () => {
    it('標準速度は現行(240ms)より明確に遅く、演出後の認識余韻(300〜700ms目安)を確保する', () => {
        const std = getSpeedProfile('standard', false);
        const fast = getSpeedProfile('fast', false);
        const fastest = getSpeedProfile('fastest', false);

        expect(std.cpuRecognitionMs).toBeGreaterThanOrEqual(300);
        expect(std.cpuRecognitionMs).toBeLessThanOrEqual(700);
        expect(std.cpuHeavyRecognitionMs).toBeGreaterThan(std.cpuRecognitionMs);

        const stdNormal = getCpuPaceMs(std, 'normal');
        const stdHeavy = getCpuPaceMs(std, 'heavy');
        const fastNormal = getCpuPaceMs(fast, 'normal');
        const fastestNormal = getCpuPaceMs(fastest, 'normal');

        expect(stdNormal).toBeGreaterThan(600);
        expect(stdHeavy).toBeGreaterThan(stdNormal);
        expect(fastNormal).toBeGreaterThan(0);
        expect(fastNormal).toBeLessThan(stdNormal);
        expect(fastestNormal).toBe(0);
        expect(getCpuPaceMs(fastest, 'heavy')).toBe(0);
        expect(getCpuPaceMs(fastest, 'phase')).toBe(0);
    });

    it('複数枚カード破棄の中間サブムーブは待機0msで累積せず、飛行スタガーも上限クランプされる', () => {
        const std = getSpeedProfile('standard', false);
        expect(getCpuPaceMs(std, 'submove')).toBe(0);

        const s5 = computeStagger(5, std);
        const s6 = computeStagger(6, std);
        const total5 = std.cardMoveMs + 4 * s5;
        const total6 = std.cardMoveMs + 5 * s6;
        expect(total5).toBeLessThanOrEqual(std.cardMoveMs + std.maxStaggerSpreadMs);
        expect(total6).toBeLessThanOrEqual(std.cardMoveMs + std.maxStaggerSpreadMs);
    });

    it('既存の速度設定（高速・最速）が保存されていれば尊重し、未保存時は標準になる', () => {
        const store = new Map<string, string>();
        const mockStorage = {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => { store.set(k, v); },
            removeItem: (k: string) => { store.delete(k); },
            clear: () => { store.clear(); },
            key: () => null,
            length: 0,
        };
        const origWin = (globalThis as any).window;
        const origLs = (globalThis as any).localStorage;
        (globalThis as any).window = { localStorage: mockStorage };
        (globalThis as any).localStorage = mockStorage;
        try {
            expect(loadAnimSpeed()).toBe('standard');
            saveAnimSpeed('fast');
            expect(loadAnimSpeed()).toBe('fast');
            saveAnimSpeed('fastest');
            expect(loadAnimSpeed()).toBe('fastest');
        } finally {
            (globalThis as any).window = origWin;
            (globalThis as any).localStorage = origLs;
        }
    });
});

describe('Phase 5: AIアドバイス応答時間計測メトリクス (§3.6)', () => {
    beforeEach(() => {
        perfMetrics.reset();
    });

    it('初期ロード(cold)とロード済み通常推論(warm)を分離して6項目を集計する', () => {
        perfMetrics.recordAdvice({
            game: 'glory',
            wasCold: true,
            modelInitMs: 32,
            observationMs: 0.9,
            inferenceMs: 0.4,
            searchMs: 0,
            uiReflectMs: 8,
            turnToDisplayMs: 45,
        });
        perfMetrics.recordAdvice({
            game: 'glory',
            wasCold: false,
            modelInitMs: 0,
            observationMs: 0.12,
            inferenceMs: 0.15,
            searchMs: 0,
            uiReflectMs: 5,
            turnToDisplayMs: 12,
        });
        perfMetrics.recordDiscardWallClock(5, 42);

        const adv = perfMetrics.adviceSummary();
        expect(adv.count).toBe(2);
        expect(adv.cold.modelInitMs.count).toBe(1);
        expect(adv.cold.modelInitMs.avgMs).toBeCloseTo(32, 1);
        expect(adv.warm.modelInitMs.avgMs).toBe(0);
        expect(adv.warm.searchMs.avgMs).toBe(0);
        expect(adv.warm.turnToDisplayMs.avgMs).toBeCloseTo(12, 1);

        const sum = perfMetrics.summary();
        expect(sum.discardWallByCount[5]?.count).toBe(1);
        expect(sum.discardWallByCount[5]?.avgMs).toBeCloseTo(42, 1);
    });
});
