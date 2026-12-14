export type AnimSpeed = 'standard' | 'fast' | 'fastest';

export const ANIM_SPEED_STORAGE_KEY = 'ne_anim_speed';
export const LEGACY_CPU_DELAY_KEY = 'ne_cpu_delay';

export interface SpeedProfile {
    speed: AnimSpeed;
    /** Minimum wall-clock pacing for a CPU main action (inference time is subtracted). */
    cpuTurnMinMs: number;
    /** Artificial delay between CPU sub-moves (toggleDiscard, confirm, etc.). Always 0. */
    cpuSubMoveDelayMs: number;
    workerPlaceMs: number;
    showStamp: boolean;
    stampMs: number;
    cardMoveMs: number;
    cardStaggerMs: number;
    maxStaggerSpreadMs: number;
    selfBuildMs: number;
    oppBuildMs: number;
    coinMoveMs: number;
    hireMs: number;
    roundBannerMs: number;
    paydayBannerMs: number;
    finalRoundCutinMs: number;
    gameStartMs: number;
    turnToastMs: number;
}

const PROFILES: Record<AnimSpeed, SpeedProfile> = {
    standard: {
        speed: 'standard',
        cpuTurnMinMs: 240,
        cpuSubMoveDelayMs: 0,
        workerPlaceMs: 240,
        showStamp: true,
        stampMs: 420,
        cardMoveMs: 240,
        cardStaggerMs: 55,
        maxStaggerSpreadMs: 240,
        selfBuildMs: 580,
        oppBuildMs: 260,
        coinMoveMs: 360,
        hireMs: 520,
        roundBannerMs: 650,
        paydayBannerMs: 820,
        finalRoundCutinMs: 1650,
        gameStartMs: 1350,
        turnToastMs: 750,
    },
    fast: {
        speed: 'fast',
        cpuTurnMinMs: 85,
        cpuSubMoveDelayMs: 0,
        workerPlaceMs: 130,
        showStamp: true,
        stampMs: 200,
        cardMoveMs: 130,
        cardStaggerMs: 30,
        maxStaggerSpreadMs: 120,
        selfBuildMs: 290,
        oppBuildMs: 140,
        coinMoveMs: 190,
        hireMs: 260,
        roundBannerMs: 360,
        paydayBannerMs: 420,
        finalRoundCutinMs: 850,
        gameStartMs: 600,
        turnToastMs: 480,
    },
    fastest: {
        speed: 'fastest',
        cpuTurnMinMs: 0,
        cpuSubMoveDelayMs: 0,
        workerPlaceMs: 0,
        showStamp: false,
        stampMs: 0,
        cardMoveMs: 0,
        cardStaggerMs: 0,
        maxStaggerSpreadMs: 0,
        selfBuildMs: 0,
        oppBuildMs: 0,
        coinMoveMs: 0,
        hireMs: 0,
        roundBannerMs: 0,
        paydayBannerMs: 0,
        finalRoundCutinMs: 450,
        gameStartMs: 0,
        turnToastMs: 360,
    },
};

export const ANIM_SPEED_LABELS: Record<AnimSpeed, { label: string; desc: string }> = {
    standard: { label: '標準', desc: '演出と手触りを自然に楽しめる速度' },
    fast: { label: '高速', desc: '演出を短縮してテンポよく進行' },
    fastest: { label: '最速', desc: '待機演出を省き、状態変化を即座に反映' },
};

export function delayToAnimSpeed(delayMs: number): AnimSpeed {
    if (!Number.isFinite(delayMs)) return 'standard';
    if (delayMs <= 60) return 'fastest';
    if (delayMs <= 300) return 'fast';
    return 'standard';
}

export function animSpeedToLegacyDelay(speed: AnimSpeed): number {
    switch (speed) {
        case 'fastest': return 0;
        case 'fast': return 150;
        default: return 500;
    }
}

export function loadAnimSpeed(): AnimSpeed {
    if (typeof window === 'undefined') return 'standard';
    try {
        const saved = localStorage.getItem(ANIM_SPEED_STORAGE_KEY);
        if (saved === 'standard' || saved === 'fast' || saved === 'fastest') return saved;
        const legacy = localStorage.getItem(LEGACY_CPU_DELAY_KEY);
        if (legacy != null) {
            const parsed = Number(legacy);
            if (Number.isFinite(parsed)) return delayToAnimSpeed(parsed);
        }
    } catch {
        // ignore storage errors
    }
    return 'standard';
}

export function saveAnimSpeed(speed: AnimSpeed): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(ANIM_SPEED_STORAGE_KEY, speed);
        localStorage.setItem(LEGACY_CPU_DELAY_KEY, String(animSpeedToLegacyDelay(speed)));
    } catch {
        // ignore storage errors
    }
}

export function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return false;
    }
}

export function getSpeedProfile(speed: AnimSpeed, reducedMotion = prefersReducedMotion()): SpeedProfile {
    if (reducedMotion) {
        return {
            ...PROFILES.fastest,
            speed,
            cpuTurnMinMs: speed === 'fastest' ? 0 : speed === 'fast' ? 60 : 120,
            roundBannerMs: 320,
            paydayBannerMs: 380,
            finalRoundCutinMs: 520,
            turnToastMs: 420,
        };
    }
    return PROFILES[speed] ?? PROFILES.standard;
}

export function computeStagger(count: number, profile: SpeedProfile): number {
    if (count <= 1 || profile.cardStaggerMs <= 0) return 0;
    return Math.min(profile.cardStaggerMs, Math.floor(profile.maxStaggerSpreadMs / (count - 1)));
}
