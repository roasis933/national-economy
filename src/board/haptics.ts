export type HapticKind = 'select' | 'place' | 'build' | 'hire' | 'warn' | 'win';

export const HAPTICS_STORAGE_KEY = 'ne_haptics';

const PATTERNS: Record<HapticKind, number | number[]> = {
    select: 8,
    place: 14,
    build: [14, 28, 22],
    hire: [16, 36, 26],
    warn: [32, 28, 32],
    win: [18, 40, 24, 40, 48],
};

let cachedEnabled: boolean | null = null;

export function isHapticsSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function getHapticsEnabled(): boolean {
    if (cachedEnabled !== null) return cachedEnabled;
    if (typeof window === 'undefined') return true;
    try {
        const raw = localStorage.getItem(HAPTICS_STORAGE_KEY);
        cachedEnabled = raw === null ? true : raw === 'true';
    } catch {
        cachedEnabled = true;
    }
    return cachedEnabled;
}

export function setHapticsEnabled(enabled: boolean): void {
    cachedEnabled = enabled;
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(HAPTICS_STORAGE_KEY, String(enabled));
    } catch {
        // ignore storage errors
    }
}

export function triggerHaptic(kind: HapticKind): boolean {
    if (!getHapticsEnabled() || !isHapticsSupported()) return false;
    try {
        return Boolean(navigator.vibrate(PATTERNS[kind]));
    } catch {
        return false;
    }
}
