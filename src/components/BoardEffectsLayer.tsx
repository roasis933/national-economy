// ============================================================
// BoardEffectsLayer.tsx — Phase 4 Non-blocking Visual Effects Overlay
// GPU-only transforms (transform, opacity) via Web Animations API.
// Strictly non-blocking, cancellable on unmount / visibilitychange,
// hidden-info safe, and gracefully no-op when DOM anchors are absent.
// ============================================================
import React, {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from 'react';
import type { DisplayEvent, MoneyEndpoint } from '../board/displayEvents';
import { computeStagger, prefersReducedMotion, type SpeedProfile } from '../board/speedConfig';
import { perfMetrics } from '../board/perfMetrics';
import { triggerHaptic } from '../board/haptics';
import { soundManager } from '../SoundManager';
import { Coin, Meeple, Robot, seatColor, VpCard } from '../phone/PhoneIcons';
import { getThemedCardImagePathForCard } from '../themeUtils';
import { CONSUMABLE_DEF_ID } from '../cards';
import { resolveUiCardDef } from '../uiCardResolver';
import './boardEffects.css';

export interface BoardEffectsHandle {
    clearAll: () => void;
    playEvents: (events: DisplayEvent[]) => void;
    pulseYourTurn: () => void;
    playSetup: (isRematch?: boolean) => void;
}

export interface BoardEffectsLayerProps {
    events: DisplayEvent[];
    eventSeq: number;
    speedProfile: SpeedProfile;
    ownPid: number | null;
    gameVersion: 'base' | 'glory' | 'mecenat' | 'tokyo';
    yourTurnPulseSeq: number;
    setupAnimSeq: number;
    isRematch?: boolean;
    playerNames?: Record<string, string>;
    cardBackSrc: string;
    consumableBackSrc: string;
}

// ============================================================
// DOM Anchor Lookup Utilities
// ============================================================
interface AnchorPoint {
    x: number;
    y: number;
    width: number;
    height: number;
}

function escapeAttr(value: string): string {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
        return CSS.escape(value);
    }
    return value.replace(/["\\]/g, '\\$&');
}

function findVisibleRect(selectors: readonly string[]): DOMRect | null {
    if (typeof document === 'undefined') return null;
    for (const sel of selectors) {
        try {
            const nodes = document.querySelectorAll<HTMLElement>(sel);
            for (let i = 0; i < nodes.length; i++) {
                const rect = nodes[i].getBoundingClientRect();
                if (rect.width > 0.5 && rect.height > 0.5) {
                    return rect;
                }
            }
        } catch {
            // ignore invalid selector edge cases
        }
    }
    return null;
}

function rectToPoint(rect: DOMRect | null): AnchorPoint | null {
    if (!rect) return null;
    return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        width: rect.width,
        height: rect.height,
    };
}

function getPlayerAnchor(pid: number): AnchorPoint | null {
    const id = escapeAttr(String(pid));
    return rectToPoint(findVisibleRect([
        `[data-player-id="${id}"] [data-player-origin="${id}"]`,
        `[data-player-id="${id}"]`,
        `.ph-topbar[data-player-id="${id}"]`,
        `.area-my-field[data-player-id="${id}"]`,
    ]));
}

function getWorkerStartAnchor(pid: number): AnchorPoint | null {
    const id = escapeAttr(String(pid));
    return rectToPoint(findVisibleRect([
        `[data-player-id="${id}"] .worker-token:not(.used)`,
        `[data-player-id="${id}"] .ph-workers`,
        `[data-player-id="${id}"] [data-player-origin="${id}"]`,
        `[data-player-id="${id}"]`,
        `.ph-topbar[data-player-id="${id}"]`,
        `.area-my-field[data-player-id="${id}"]`,
    ]));
}

function getPlayerStatAnchor(pid: number): AnchorPoint | null {
    const id = escapeAttr(String(pid));
    return rectToPoint(findVisibleRect([
        `.ph-topbar[data-player-id="${id}"] .ph-money`,
        `[data-player-id="${id}"] .ph-money`,
        `[data-player-id="${id}"] [data-player-origin="${id}"]`,
        `[data-player-id="${id}"]`,
        `.ph-topbar[data-player-id="${id}"]`,
        `.area-my-field[data-player-id="${id}"]`,
    ]));
}

function getWorkplaceAnchor(workplaceId: string): AnchorPoint | null {
    const id = escapeAttr(workplaceId);
    return rectToPoint(findVisibleRect([
        `[data-workplace-id="${id}"]`,
    ]));
}

function getBuildingAnchor(uid: string, pid: number, ownPid: number | null): AnchorPoint | null {
    const uidEsc = escapeAttr(uid);
    const pidEsc = escapeAttr(String(pid));
    const isOwn = ownPid !== null && pid === ownPid;
    const selectors = isOwn
        ? [
            `[data-building-uid="${uidEsc}"]`,
            `.area-my-field[data-player-id="${pidEsc}"] .my-buildings-scroll`,
            `.my-buildings-scroll`,
            `.area-my-field[data-player-id="${pidEsc}"]`,
            `[data-player-id="${pidEsc}"]`,
        ]
        : [
            `[data-building-uid="${uidEsc}"]`,
            `.ph-opp[data-player-id="${pidEsc}"] .ph-opp-cards`,
            `[data-player-id="${pidEsc}"] .ph-opp-cards`,
            `[data-player-id="${pidEsc}"] .my-buildings-scroll`,
            `[data-player-id="${pidEsc}"]`,
        ];
    return rectToPoint(findVisibleRect(selectors));
}

function getDeckAnchor(kind: 'building' | 'consumable' | 'discard'): AnchorPoint | null {
    if (kind === 'building') {
        return rectToPoint(findVisibleRect([
            '[data-deck-anchor="building"]',
            '.building-deck-card',
            '.deck-building',
        ]));
    }
    if (kind === 'consumable') {
        return rectToPoint(findVisibleRect([
            '[data-deck-anchor="consumable"]',
            '.consumable-deck-card',
            '.deck-consumable',
        ]));
    }
    return rectToPoint(findVisibleRect([
        '[data-deck-anchor="discard"]',
        '.discard-pile-card',
        '.deck-discard',
    ]));
}

function getHouseholdAnchor(): AnchorPoint | null {
    return rectToPoint(findVisibleRect([
        '[data-household-anchor]',
        '.ph-household',
        '.household-panel',
        '.household-box',
        '.ph-topbar-left',
    ]));
}

function getBankAnchor(): AnchorPoint | null {
    const hh = getHouseholdAnchor();
    if (hh) {
        return {
            x: hh.x + Math.min(36, Math.max(18, hh.width * 0.25)),
            y: Math.max(16, hh.y - 6),
            width: 28,
            height: 20,
        };
    }
    if (typeof window === 'undefined') return null;
    return {
        x: window.innerWidth * 0.5,
        y: 26,
        width: 28,
        height: 20,
    };
}

function getHandAnchor(pid: number, isOwn: boolean): AnchorPoint | null {
    if (isOwn) {
        const pidEsc = escapeAttr(String(pid));
        return rectToPoint(findVisibleRect([
            '.hand-fan-container',
            `.area-my-field[data-player-id="${pidEsc}"]`,
            `[data-player-id="${pidEsc}"]`,
        ]));
    }
    return getPlayerAnchor(pid);
}

function resolveMoneyEndpoint(endpoint: MoneyEndpoint): AnchorPoint | null {
    if (endpoint === 'household') return getHouseholdAnchor();
    if (endpoint === 'bank') return getBankAnchor();
    return getPlayerStatAnchor(endpoint.pid);
}

function getTopbarBottom(): number {
    const portraitWp = findVisibleRect(['.phone-portrait .workplaces-area']);
    if (portraitWp) return Math.round(portraitWp.top);
    const rect = findVisibleRect([
        '.ph-topbar',
        '.game-header',
        '.public-top-bar',
    ]);
    return rect ? Math.round(rect.bottom) : 44;
}

function clamp(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
}

function resolveAssetUrl(path: string | null | undefined): string | null {
    if (!path) return null;
    const trimmed = path.trim();
    if (!trimmed) return null;
    if (/^(?:https?:)?\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
        return trimmed;
    }
    const base = import.meta.env.BASE_URL || '/';
    if (base !== '/' && trimmed.startsWith(base)) return trimmed;
    return `${base}${trimmed.replace(/^\/+/, '')}`;
}

function safeGetCardInfo(defId: string): { name: string; imageUrl: string | null } | null {
    if (!defId || defId === 'HIDDEN') return null;
    try {
        const def = resolveUiCardDef(defId);
        const themed = getThemedCardImagePathForCard({ defId });
        const raw = themed ?? (defId !== CONSUMABLE_DEF_ID ? def.image ?? null : null);
        return {
            name: def.name,
            imageUrl: resolveAssetUrl(raw),
        };
    } catch {
        return null;
    }
}

/** Own-hand-only lookup for already-rendered card image; NEVER called for opponents. */
function findOwnHandCardImage(uid: string): string | null {
    if (typeof document === 'undefined' || !uid) return null;
    try {
        const escaped = escapeAttr(uid);
        const img = document.querySelector<HTMLImageElement>(
            `.hand-fan-container [data-hand-uid="${escaped}"] img, .hand-fan-container [data-card-uid="${escaped}"] img, .hand-fan-container [data-uid="${escaped}"] img`,
        );
        return img?.currentSrc || img?.getAttribute('src') || null;
    } catch {
        return null;
    }
}

function versionSubtitle(version: 'base' | 'glory' | 'mecenat' | 'tokyo'): string {
    if (version === 'glory') return 'NATIONAL ECONOMY · GLORY';
    if (version === 'mecenat') return 'NATIONAL ECONOMY · MECENAT';
    if (version === 'tokyo') return 'NATIONAL ECONOMY · TOKYO';
    return 'NATIONAL ECONOMY';
}

// ============================================================
// Effect Item Types
// ============================================================
interface MeepleFlightItem {
    id: number;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    color: string;
    duration: number;
}

interface HankoBurstItem {
    id: number;
    x: number;
    y: number;
    delay: number;
    duration: number;
}

interface CardFlightItem {
    id: number;
    variant: 'own-draw' | 'opp-draw' | 'discard' | 'opp-build' | 'sell' | 'setup-deal';
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    width: number;
    height: number;
    delay: number;
    duration: number;
    imageUrl: string | null;
    fallbackLabel: string;
    endRotateDeg: number;
    flipReveal: boolean;
}

interface BuildSpotlightItem {
    id: number;
    cardName: string;
    imageUrl: string | null;
    toX: number;
    toY: number;
    targetWidth: number;
    duration: number;
}

interface CoinFlightItem {
    id: number;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    curveOffsetX: number;
    curveOffsetY: number;
    delay: number;
    duration: number;
}

interface VpFlightItem {
    id: number;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    duration: number;
}

interface DeltaPillItem {
    id: number;
    x: number;
    y: number;
    text: string;
    tone: 'gain' | 'loss' | 'household' | 'vp' | 'debt';
    delay: number;
    duration: number;
}

interface HirePopItem {
    id: number;
    x: number;
    y: number;
    color: string;
    deltaWorkers: number;
    isRobot: boolean;
    duration: number;
}

interface TurnPillItem {
    id: number;
    topY: number;
    duration: number;
}

interface BannerItem {
    id: number;
    topY: number;
    kind: 'round' | 'payday' | 'setup';
    title: string;
    subtitle?: string;
    warningText?: string;
    delay: number;
    duration: number;
}

interface FinalCutinItem {
    id: number;
    round: number;
    duration: number;
}

interface AnimationRegistrar {
    trackAnimation: (anim: Animation | null, fallbackMs: number, onFinish: () => void) => () => void;
}

// ============================================================
// Helper: Sample Quadratic Bezier Path into GPU Keyframes
// ============================================================
function buildBezierKeyframes(
    fromX: number,
    fromY: number,
    ctrlX: number,
    ctrlY: number,
    toX: number,
    toY: number,
    steps: number,
    extra: (t: number) => { scale?: string; rotate?: string; opacity?: number },
): Keyframe[] {
    const frames: Keyframe[] = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const inv = 1 - t;
        const x = inv * inv * fromX + 2 * inv * t * ctrlX + t * t * toX;
        const y = inv * inv * fromY + 2 * inv * t * ctrlY + t * t * toY;
        const ext = extra(t);
        const parts = [`translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`];
        if (ext.scale) parts.push(ext.scale);
        if (ext.rotate) parts.push(ext.rotate);
        const frame: Keyframe = {
            transform: parts.join(' '),
            offset: t,
        };
        if (ext.opacity !== undefined) frame.opacity = ext.opacity;
        frames.push(frame);
    }
    return frames;
}

// ============================================================
// Individual GPU-Animated Effect Components
// ============================================================
function MeepleFlightView({
    item,
    registrar,
    onDone,
}: {
    item: MeepleFlightItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const halfW = 12;
        const halfH = 14;
        const fx = item.fromX - halfW;
        const fy = item.fromY - halfH;
        const tx = item.toX - halfW;
        const ty = item.toY - halfH;
        const dist = Math.hypot(tx - fx, ty - fy);
        const arc = Math.min(54, Math.max(18, dist * 0.18));
        const cx = (fx + tx) / 2;
        const cy = Math.min(fy, ty) - arc;

        const keyframes = buildBezierKeyframes(fx, fy, cx, cy, tx, ty, 6, (t) => {
            if (t === 0) return { scale: 'scale(0.84)', opacity: 0.95 };
            if (t < 0.72) return { scale: `scale(${(0.95 + Math.sin(t * Math.PI) * 0.22).toFixed(3)})`, opacity: 1 };
            if (t < 0.9) return { scale: 'scale(1.12, 0.88)', opacity: 1 };
            return { scale: 'scale(0.98)', opacity: 0 };
        });

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                easing: 'cubic-bezier(0.22, 0.84, 0.36, 1)',
                fill: 'forwards',
            })
            : null;

        return registrar.trackAnimation(anim, item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <div ref={ref} className="be-meeple-flight">
            <Meeple color={item.color} size={22} />
        </div>
    );
}

function HankoBurstView({
    item,
    registrar,
    onDone,
}: {
    item: HankoBurstItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const base = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -62%)`;
        const keyframes: Keyframe[] = [
            { transform: `${base} scale(1.62) rotate(-14deg)`, opacity: 0, offset: 0 },
            { transform: `${base} scale(0.94) rotate(-8deg)`, opacity: 1, offset: 0.22 },
            { transform: `${base} scale(1.02) rotate(-8deg)`, opacity: 1, offset: 0.38 },
            { transform: `${base} scale(1) rotate(-8deg)`, opacity: 0.96, offset: 0.72 },
            { transform: `${base} scale(0.92) rotate(-8deg)`, opacity: 0, offset: 1 },
        ];
        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                delay: item.delay,
                easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.delay + item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <span ref={ref} className="ph-hanko-burst">
            使用中
        </span>
    );
}

function CardFlightView({
    item,
    registrar,
    onDone,
}: {
    item: CardFlightItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const fx = item.fromX - item.width / 2;
        const fy = item.fromY - item.height / 2;
        const tx = item.toX - item.width / 2;
        const ty = item.toY - item.height / 2;
        const dist = Math.hypot(tx - fx, ty - fy);
        const arc = Math.min(36, Math.max(10, dist * 0.1));
        const cx = (fx + tx) / 2;
        const cy = (fy + ty) / 2 - arc;

        const keyframes = buildBezierKeyframes(fx, fy, cx, cy, tx, ty, 5, (t) => {
            const rot = item.endRotateDeg * t;
            const flip = item.flipReveal
                ? ` perspective(420px) rotateY(${((1 - Math.min(1, t * 1.15)) * 180).toFixed(1)}deg)`
                : '';
            const scaleVal = t < 0.5 ? 0.92 + t * 0.24 : 1.04 - (t - 0.5) * 0.12;
            const opacity = t === 0 ? 0.05 : t < 0.14 ? 0.96 : t < 0.86 ? 1 : 0;
            return {
                scale: `scale(${scaleVal.toFixed(3)})`,
                rotate: `rotate(${rot.toFixed(1)}deg)${flip}`,
                opacity,
            };
        });

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                delay: item.delay,
                easing: 'cubic-bezier(0.24, 0.82, 0.32, 1)',
                fill: 'forwards',
            })
            : null;

        return registrar.trackAnimation(anim, item.delay + item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    const modClass = item.variant === 'own-draw'
        ? ' be-card-flight--own-draw'
        : item.variant === 'discard'
            ? ' be-card-flight--discard'
            : item.variant === 'sell'
                ? ' be-card-flight--sell'
                : '';

    return (
        <div
            ref={ref}
            className={`be-card-flight${modClass}`}
            style={{ width: item.width, height: item.height }}
        >
            {item.imageUrl ? (
                <img
                    className="be-card-flight-img"
                    src={item.imageUrl}
                    alt=""
                    decoding="async"
                />
            ) : (
                <div className="be-card-flight-fallback">{item.fallbackLabel}</div>
            )}
            <div className="be-card-flight-sheen" />
        </div>
    );
}

function BuildSpotlightView({
    item,
    registrar,
    onDone,
}: {
    item: BuildSpotlightItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
        const cx = vw * 0.5;
        const cy = vh * 0.44;
        const targetScale = clamp(item.targetWidth / 104, 0.36, 0.82);

        const keyframes: Keyframe[] = [
            {
                transform: `translate3d(${cx.toFixed(1)}px, ${(cy + 14).toFixed(1)}px, 0) translate(-50%, -50%) scale(0.76)`,
                opacity: 0,
                offset: 0,
            },
            {
                transform: `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(1.04)`,
                opacity: 1,
                offset: 0.18,
            },
            {
                transform: `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(1)`,
                opacity: 1,
                offset: 0.52,
            },
            {
                transform: `translate3d(${item.toX.toFixed(1)}px, ${item.toY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${targetScale.toFixed(3)})`,
                opacity: 0.92,
                offset: 0.9,
            },
            {
                transform: `translate3d(${item.toX.toFixed(1)}px, ${item.toY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${(targetScale * 0.92).toFixed(3)})`,
                opacity: 0,
                offset: 1,
            },
        ];

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                easing: 'cubic-bezier(0.22, 0.85, 0.32, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <div ref={ref} className="be-build-spotlight">
            <div className="be-build-spotlight-frame">
                {item.imageUrl ? (
                    <img src={item.imageUrl} alt="" decoding="async" />
                ) : (
                    <div className="be-build-spotlight-fallback">{item.cardName}</div>
                )}
            </div>
            <div className="be-build-spotlight-caption">
                <span className="be-build-spotlight-kicker">建設完了</span>
                <span className="be-build-spotlight-name">{item.cardName}</span>
            </div>
        </div>
    );
}

function CoinFlightView({
    item,
    registrar,
    onDone,
}: {
    item: CoinFlightItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const fx = item.fromX - 9;
        const fy = item.fromY - 9;
        const tx = item.toX - 9;
        const ty = item.toY - 9;
        const cx = (fx + tx) / 2 + item.curveOffsetX;
        const cy = (fy + ty) / 2 + item.curveOffsetY;

        const keyframes = buildBezierKeyframes(fx, fy, cx, cy, tx, ty, 6, (t) => ({
            scale: `scale(${(t < 0.5 ? 0.78 + t * 0.5 : 1.03 - (t - 0.5) * 0.42).toFixed(3)})`,
            opacity: t === 0 ? 0.1 : t < 0.15 ? 1 : t < 0.86 ? 1 : 0,
        }));

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                delay: item.delay,
                easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.delay + item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <div ref={ref} className="be-coin-flight">
            <Coin size={18} />
        </div>
    );
}

function VpFlightView({
    item,
    registrar,
    onDone,
}: {
    item: VpFlightItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const fx = item.fromX - 11;
        const fy = item.fromY - 14;
        const tx = item.toX - 11;
        const ty = item.toY - 14;
        const cx = (fx + tx) / 2;
        const cy = Math.min(fy, ty) - 34;

        const keyframes = buildBezierKeyframes(fx, fy, cx, cy, tx, ty, 6, (t) => ({
            scale: `scale(${(0.8 + Math.sin(t * Math.PI) * 0.32).toFixed(3)})`,
            rotate: `rotate(${((1 - t) * -10).toFixed(1)}deg)`,
            opacity: t === 0 ? 0.1 : t < 0.15 ? 1 : t < 0.86 ? 1 : 0,
        }));

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                easing: 'cubic-bezier(0.22, 0.84, 0.34, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <div ref={ref} className="be-vp-flight">
            <VpCard size={24} />
        </div>
    );
}

function DeltaPillView({
    item,
    registrar,
    onDone,
}: {
    item: DeltaPillItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
        const x = clamp(item.x, 48, vw - 48);
        const y = clamp(item.y, 28, vh - 24);

        const keyframes: Keyframe[] = [
            { transform: `translate3d(${x.toFixed(1)}px, ${(y + 4).toFixed(1)}px, 0) translate(-50%, -50%) scale(0.84)`, opacity: 0, offset: 0 },
            { transform: `translate3d(${x.toFixed(1)}px, ${(y - 8).toFixed(1)}px, 0) translate(-50%, -50%) scale(1.04)`, opacity: 1, offset: 0.22 },
            { transform: `translate3d(${x.toFixed(1)}px, ${(y - 16).toFixed(1)}px, 0) translate(-50%, -50%) scale(1)`, opacity: 1, offset: 0.72 },
            { transform: `translate3d(${x.toFixed(1)}px, ${(y - 26).toFixed(1)}px, 0) translate(-50%, -50%) scale(0.96)`, opacity: 0, offset: 1 },
        ];

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                delay: item.delay,
                easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.delay + item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <div ref={ref} className={`be-delta-pill be-delta-pill--${item.tone}`}>
            {item.text}
        </div>
    );
}

function HirePopView({
    item,
    registrar,
    onDone,
}: {
    item: HirePopItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
        const x = clamp(item.x, 76, vw - 76);
        const y = clamp(item.y, 44, vh - 36);

        const keyframes: Keyframe[] = [
            { transform: `translate3d(${x.toFixed(1)}px, ${(y + 8).toFixed(1)}px, 0) translate(-50%, -50%) scale(0.72)`, opacity: 0, offset: 0 },
            { transform: `translate3d(${x.toFixed(1)}px, ${(y - 6).toFixed(1)}px, 0) translate(-50%, -50%) scale(1.06)`, opacity: 1, offset: 0.22 },
            { transform: `translate3d(${x.toFixed(1)}px, ${(y - 12).toFixed(1)}px, 0) translate(-50%, -50%) scale(1)`, opacity: 1, offset: 0.76 },
            { transform: `translate3d(${x.toFixed(1)}px, ${(y - 24).toFixed(1)}px, 0) translate(-50%, -50%) scale(0.95)`, opacity: 0, offset: 1 },
        ];

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                easing: 'cubic-bezier(0.22, 0.88, 0.34, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <div ref={ref} className="be-hire-pop">
            <span className="be-hire-pop-icon">
                {item.isRobot ? <Robot size={20} /> : <Meeple color={item.color} size={20} />}
            </span>
            <span className="be-hire-pop-label">
                <span className="be-hire-pop-plus">+{item.deltaWorkers}</span>
                {item.isRobot ? '機械人形' : '労働者'}
            </span>
        </div>
    );
}

function TurnPillView({
    item,
    registrar,
    onDone,
}: {
    item: TurnPillItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const y = item.topY;
        const keyframes: Keyframe[] = [
            { transform: `translate3d(-50%, ${(y - 8).toFixed(1)}px, 0) scale(0.92)`, opacity: 0, offset: 0 },
            { transform: `translate3d(-50%, ${y.toFixed(1)}px, 0) scale(1.02)`, opacity: 1, offset: 0.18 },
            { transform: `translate3d(-50%, ${y.toFixed(1)}px, 0) scale(1)`, opacity: 1, offset: 0.78 },
            { transform: `translate3d(-50%, ${(y - 5).toFixed(1)}px, 0) scale(0.96)`, opacity: 0, offset: 1 },
        ];

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                easing: 'cubic-bezier(0.22, 0.85, 0.32, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <div ref={ref} className="be-turn-pill">
            <span className="be-turn-pill-dot" />
            <span>あなたの番</span>
        </div>
    );
}

function BannerView({
    item,
    registrar,
    onDone,
}: {
    item: BannerItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const y = item.topY;
        const keyframes: Keyframe[] = [
            { transform: `translate3d(-50%, ${(y - 10).toFixed(1)}px, 0) scale(0.94)`, opacity: 0, offset: 0 },
            { transform: `translate3d(-50%, ${y.toFixed(1)}px, 0) scale(1)`, opacity: 1, offset: 0.18 },
            { transform: `translate3d(-50%, ${y.toFixed(1)}px, 0) scale(1)`, opacity: 1, offset: 0.78 },
            { transform: `translate3d(-50%, ${(y - 6).toFixed(1)}px, 0) scale(0.97)`, opacity: 0, offset: 1 },
        ];

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                delay: item.delay,
                easing: 'cubic-bezier(0.22, 0.85, 0.32, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.delay + item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    const cls = item.kind === 'payday'
        ? item.warningText
            ? 'be-banner be-banner--payday be-banner--payday-warn'
            : 'be-banner be-banner--payday'
        : 'be-banner';

    return (
        <div ref={ref} className={cls}>
            <div className="be-banner-title">{item.title}</div>
            {item.subtitle && <div className="be-banner-sub">{item.subtitle}</div>}
            {item.warningText && <div className="be-banner-warn">{item.warningText}</div>}
        </div>
    );
}

function FinalCutinView({
    item,
    registrar,
    onDone,
}: {
    item: FinalCutinItem;
    registrar: AnimationRegistrar;
    onDone: (id: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const keyframes: Keyframe[] = [
            { transform: 'translate3d(0, -50%, 0) scale(0.95)', opacity: 0, offset: 0 },
            { transform: 'translate3d(0, -50%, 0) scale(1.01)', opacity: 1, offset: 0.16 },
            { transform: 'translate3d(0, -50%, 0) scale(1)', opacity: 1, offset: 0.76 },
            { transform: 'translate3d(0, -50%, 0) scale(0.98)', opacity: 0, offset: 1 },
        ];

        const anim = typeof el.animate === 'function'
            ? el.animate(keyframes, {
                duration: item.duration,
                easing: 'cubic-bezier(0.2, 0.82, 0.28, 1)',
                fill: 'forwards',
            })
            : null;
        return registrar.trackAnimation(anim, item.duration, () => onDone(item.id));
    }, [item, registrar, onDone]);

    return (
        <div ref={ref} className="be-final-cutin">
            <div className="be-final-cutin-rule" />
            <div className="be-final-cutin-inner">
                <span className="be-final-cutin-kicker">ROUND {item.round} / 9</span>
                <span className="be-final-cutin-title">最終ラウンド</span>
                <span className="be-final-cutin-sub">最後の労働と決算</span>
            </div>
            <div className="be-final-cutin-rule" />
        </div>
    );
}

// ============================================================
// Main Component: BoardEffectsLayer
// ============================================================
const MAX_ACTIVE_CARDS = 24;
const MAX_ACTIVE_COINS = 24;
const MAX_ACTIVE_PILLS = 16;

export const BoardEffectsLayer = forwardRef<BoardEffectsHandle, BoardEffectsLayerProps>(
    function BoardEffectsLayer(
        {
            events,
            eventSeq,
            speedProfile,
            ownPid,
            gameVersion,
            yourTurnPulseSeq,
            setupAnimSeq,
            isRematch = false,
            playerNames,
            cardBackSrc,
            consumableBackSrc,
        },
        ref,
    ) {
        const [meepleFlights, setMeepleFlights] = useState<MeepleFlightItem[]>([]);
        const [hankoBursts, setHankoBursts] = useState<HankoBurstItem[]>([]);
        const [cardFlights, setCardFlights] = useState<CardFlightItem[]>([]);
        const [buildSpotlights, setBuildSpotlights] = useState<BuildSpotlightItem[]>([]);
        const [coinFlights, setCoinFlights] = useState<CoinFlightItem[]>([]);
        const [vpFlights, setVpFlights] = useState<VpFlightItem[]>([]);
        const [deltaPills, setDeltaPills] = useState<DeltaPillItem[]>([]);
        const [hirePops, setHirePops] = useState<HirePopItem[]>([]);
        const [turnPills, setTurnPills] = useState<TurnPillItem[]>([]);
        const [banners, setBanners] = useState<BannerItem[]>([]);
        const [finalCutins, setFinalCutins] = useState<FinalCutinItem[]>([]);

        const nextIdRef = useRef(1);
        const activeAnimationsRef = useRef<Set<Animation>>(new Set());
        const timersRef = useRef<Set<number>>(new Set());
        const mountedRef = useRef(true);

        const lastEventSeqRef = useRef(0);
        const lastYourTurnSeqRef = useRef(0);
        const lastSetupSeqRef = useRef(0);

        // Keep latest props in refs so imperative handle methods always read fresh values
        const latestPropsRef = useRef({
            speedProfile,
            ownPid,
            gameVersion,
            isRematch,
            playerNames,
            cardBackSrc,
            consumableBackSrc,
        });
        latestPropsRef.current = {
            speedProfile,
            ownPid,
            gameVersion,
            isRematch,
            playerNames,
            cardBackSrc,
            consumableBackSrc,
        };

        const genId = useCallback(() => {
            const id = nextIdRef.current;
            nextIdRef.current += 1;
            return id;
        }, []);

        const clearAll = useCallback(() => {
            for (const anim of activeAnimationsRef.current) {
                try {
                    anim.onfinish = null;
                    anim.oncancel = null;
                    anim.cancel();
                } catch {
                    // ignore already-finished animations
                }
            }
            activeAnimationsRef.current.clear();

            if (typeof window !== 'undefined') {
                for (const tid of timersRef.current) {
                    window.clearTimeout(tid);
                }
            }
            timersRef.current.clear();

            if (!mountedRef.current) return;
            setMeepleFlights([]);
            setHankoBursts([]);
            setCardFlights([]);
            setBuildSpotlights([]);
            setCoinFlights([]);
            setVpFlights([]);
            setDeltaPills([]);
            setHirePops([]);
            setTurnPills([]);
            setBanners([]);
            setFinalCutins([]);
        }, []);

        const registrar = useRef<AnimationRegistrar>({
            trackAnimation(anim, fallbackMs, onFinish) {
                let done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    if (anim) {
                        activeAnimationsRef.current.delete(anim);
                    }
                    if (tid !== null && typeof window !== 'undefined') {
                        window.clearTimeout(tid);
                        timersRef.current.delete(tid);
                    }
                    if (mountedRef.current) onFinish();
                };

                let tid: number | null = null;
                if (anim) {
                    activeAnimationsRef.current.add(anim);
                    anim.onfinish = finish;
                    anim.oncancel = () => {
                        activeAnimationsRef.current.delete(anim);
                    };
                }
                // Safety fallback timer in case WAAPI does not fire onfinish
                if (typeof window !== 'undefined') {
                    tid = window.setTimeout(finish, Math.max(40, fallbackMs + 120));
                    timersRef.current.add(tid);
                }

                return () => {
                    done = true;
                    if (tid !== null && typeof window !== 'undefined') {
                        window.clearTimeout(tid);
                        timersRef.current.delete(tid);
                    }
                    if (anim) {
                        activeAnimationsRef.current.delete(anim);
                        try {
                            anim.onfinish = null;
                            anim.oncancel = null;
                            anim.cancel();
                        } catch {
                            // ignore
                        }
                    }
                };
            },
        }).current;

        const removeMeeple = useCallback((id: number) => {
            setMeepleFlights(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeHanko = useCallback((id: number) => {
            setHankoBursts(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeCard = useCallback((id: number) => {
            setCardFlights(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeSpotlight = useCallback((id: number) => {
            setBuildSpotlights(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeCoin = useCallback((id: number) => {
            setCoinFlights(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeVp = useCallback((id: number) => {
            setVpFlights(prev => prev.filter(x => x.id !== id));
        }, []);
        const removePill = useCallback((id: number) => {
            setDeltaPills(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeHire = useCallback((id: number) => {
            setHirePops(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeTurnPill = useCallback((id: number) => {
            setTurnPills(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeBanner = useCallback((id: number) => {
            setBanners(prev => prev.filter(x => x.id !== id));
        }, []);
        const removeFinalCutin = useCallback((id: number) => {
            setFinalCutins(prev => prev.filter(x => x.id !== id));
        }, []);

        // ---- Core Event Batch Player ----
        const playEvents = useCallback((batch: DisplayEvent[]) => {
            if (!batch || batch.length === 0) return;
            if (typeof document !== 'undefined' && document.hidden) return;

            const {
                speedProfile: prof,
                ownPid: myPid,
                cardBackSrc: bBack,
                consumableBackSrc: cBack,
            } = latestPropsRef.current;

            const newMeeples: MeepleFlightItem[] = [];
            const newHankos: HankoBurstItem[] = [];
            const newCards: CardFlightItem[] = [];
            const newSpotlights: BuildSpotlightItem[] = [];
            const newCoins: CoinFlightItem[] = [];
            const newVps: VpFlightItem[] = [];
            const newPills: DeltaPillItem[] = [];
            const newHires: HirePopItem[] = [];
            const newBanners: BannerItem[] = [];
            const newCutins: FinalCutinItem[] = [];

            const hasPaydayInBatch = batch.some(e => e.kind === 'payday_start');
            const topY = getTopbarBottom() + 10;

            for (const ev of batch) {
                switch (ev.kind) {
                    case 'worker_place': {
                        if (prof.workerPlaceMs <= 0) break;
                        const from = getWorkerStartAnchor(ev.pid);
                        const to = ev.targetKind === 'workplace'
                            ? getWorkplaceAnchor(ev.targetId)
                            : getBuildingAnchor(ev.targetId, ev.pid, myPid);
                        if (!from || !to) break;

                        newMeeples.push({
                            id: genId(),
                            fromX: from.x,
                            fromY: from.y,
                            toX: to.x,
                            toY: to.y,
                            color: seatColor(ev.pid),
                            duration: prof.workerPlaceMs,
                        });
                        perfMetrics.record('animation', prof.workerPlaceMs);

                        if (!ev.isMultiple && prof.showStamp && prof.stampMs > 0) {
                            const stampDelay = Math.round(prof.workerPlaceMs * 0.78);
                            newHankos.push({
                                id: genId(),
                                x: to.x,
                                y: to.y,
                                delay: stampDelay,
                                duration: prof.stampMs,
                            });
                            soundManager.playSFX('stamp', {
                                delay: stampDelay / 1000,
                                volume: myPid !== null && ev.pid === myPid ? 0.85 : 0.45,
                            });
                        }
                        break;
                    }

                    case 'building_build': {
                        const info = safeGetCardInfo(ev.defId);
                        if (ev.isOwn) {
                            triggerHaptic('build');
                            if (prof.selfBuildMs <= 0) break;
                            const to = getBuildingAnchor(ev.cardUid, ev.pid, myPid) ?? getPlayerAnchor(ev.pid);
                            const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
                            const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
                            newSpotlights.push({
                                id: genId(),
                                cardName: info?.name ?? '建物',
                                imageUrl: info?.imageUrl ?? null,
                                toX: to ? to.x : vw * 0.65,
                                toY: to ? to.y : vh * 0.84,
                                targetWidth: to ? clamp(to.width, 36, 86) : 54,
                                duration: prof.selfBuildMs,
                            });
                            perfMetrics.record('animation', prof.selfBuildMs);
                        } else {
                            if (prof.oppBuildMs <= 0) break;
                            const from = getPlayerAnchor(ev.pid);
                            const to = getBuildingAnchor(ev.cardUid, ev.pid, myPid);
                            if (!from || !to) break;
                            const cardH = clamp(to.height, 42, 68);
                            const cardW = Math.round(cardH * (57 / 88));
                            newCards.push({
                                id: genId(),
                                variant: 'opp-build',
                                fromX: from.x,
                                fromY: from.y,
                                toX: to.x,
                                toY: to.y,
                                width: cardW,
                                height: cardH,
                                delay: 0,
                                duration: prof.oppBuildMs,
                                imageUrl: info?.imageUrl ?? resolveAssetUrl(bBack),
                                fallbackLabel: info?.name ?? '建物',
                                endRotateDeg: 0,
                                flipReveal: false,
                            });
                            perfMetrics.record('animation', prof.oppBuildMs);
                        }
                        break;
                    }

                    case 'building_sell': {
                        const dur = prof.cardMoveMs > 0
                            ? Math.round(prof.cardMoveMs * 1.15)
                            : prof.oppBuildMs;
                        if (dur <= 0) break;
                        const from = getBuildingAnchor(ev.cardUid, ev.pid, myPid) ?? getPlayerAnchor(ev.pid);
                        const to = getWorkplaceAnchor(ev.workplaceId);
                        if (!from || !to) break;
                        const info = safeGetCardInfo(ev.defId);
                        const cardH = clamp(to.height, 48, 86);
                        const cardW = Math.round(cardH * (57 / 88));
                        newCards.push({
                            id: genId(),
                            variant: 'sell',
                            fromX: from.x,
                            fromY: from.y,
                            toX: to.x,
                            toY: to.y,
                            width: cardW,
                            height: cardH,
                            delay: 0,
                            duration: dur,
                            imageUrl: info?.imageUrl ?? resolveAssetUrl(bBack),
                            fallbackLabel: info?.name ?? '売却',
                            endRotateDeg: 0,
                            flipReveal: false,
                        });
                        perfMetrics.record('animation', dur);
                        break;
                    }

                    case 'card_draw': {
                        const visualCount = Math.min(Math.max(0, ev.count), 6);
                        if (visualCount <= 0 || prof.cardMoveMs <= 0) break;
                        const to = getHandAnchor(ev.pid, ev.isOwn);
                        const bDeck = getDeckAnchor('building');
                        const cDeck = getDeckAnchor('consumable');
                        if (!to || (!bDeck && !cDeck)) break;

                        const totalTyped = Math.max(1, ev.buildingCount + ev.consumableCount);
                        let bVis = Math.round((ev.buildingCount / totalTyped) * visualCount);
                        if (ev.buildingCount > 0 && bVis === 0) bVis = 1;
                        if (ev.consumableCount > 0 && bVis >= visualCount && visualCount > 1) {
                            bVis = visualCount - 1;
                        }

                        const stagger = computeStagger(visualCount, prof);
                        const resolvedBBack = resolveAssetUrl(bBack);
                        const resolvedCBack = resolveAssetUrl(cBack);

                        for (let i = 0; i < visualCount; i++) {
                            const isConsumable = i >= bVis;
                            const from = isConsumable ? (cDeck ?? bDeck)! : (bDeck ?? cDeck)!;
                            const cardW = clamp(from.width, 34, 58);
                            const cardH = Math.round(cardW * (88 / 57));
                            const spread = (i - (visualCount - 1) / 2) * (ev.isOwn ? 15 : 4);
                            const delay = i * stagger;

                            // Hidden-info invariant: ONLY inspect face for ownPid; opponents ALWAYS show card-back.
                            let imgUrl = isConsumable ? resolvedCBack : resolvedBBack;
                            if (ev.isOwn) {
                                const uid = ev.drawnUids[i];
                                const ownFace = uid ? findOwnHandCardImage(uid) : null;
                                if (ownFace) imgUrl = ownFace;
                            }

                            newCards.push({
                                id: genId(),
                                variant: ev.isOwn ? 'own-draw' : 'opp-draw',
                                fromX: from.x,
                                fromY: from.y,
                                toX: to.x + spread,
                                toY: to.y,
                                width: cardW,
                                height: cardH,
                                delay,
                                duration: prof.cardMoveMs,
                                imageUrl: imgUrl,
                                fallbackLabel: isConsumable ? '消費財' : '建物',
                                endRotateDeg: ev.isOwn ? (i - (visualCount - 1) / 2) * 3.5 : 0,
                                flipReveal: ev.isOwn,
                            });
                        }

                        perfMetrics.record('animation', prof.cardMoveMs + (visualCount - 1) * stagger);
                        break;
                    }

                    case 'card_discard': {
                        const visualCount = Math.min(Math.max(0, ev.count), 6);
                        const stagger = computeStagger(visualCount, prof);
                        const totalMs = prof.cardMoveMs > 0 && visualCount > 0
                            ? prof.cardMoveMs + (visualCount - 1) * stagger
                            : 0;
                        perfMetrics.recordDiscard(ev.count, totalMs);

                        if (visualCount <= 0 || prof.cardMoveMs <= 0) break;
                        const from = getHandAnchor(ev.pid, ev.isOwn);
                        const to = getDeckAnchor('discard');
                        if (!from || !to) break;

                        const resolvedBBack = resolveAssetUrl(bBack);
                        const cardW = clamp(to.width, 32, 54);
                        const cardH = Math.round(cardW * (88 / 57));

                        for (let i = 0; i < visualCount; i++) {
                            const spread = (i - (visualCount - 1) / 2) * (ev.isOwn ? 12 : 4);
                            newCards.push({
                                id: genId(),
                                variant: 'discard',
                                fromX: from.x + spread,
                                fromY: from.y,
                                toX: to.x + ((i % 3) - 1) * 3,
                                toY: to.y + ((i % 2) - 0.5) * 3,
                                width: cardW,
                                height: cardH,
                                delay: i * stagger,
                                duration: prof.cardMoveMs,
                                imageUrl: resolvedBBack,
                                fallbackLabel: '捨札',
                                endRotateDeg: ((i % 5) - 2) * 4.5,
                                flipReveal: false,
                            });
                        }
                        perfMetrics.record('animation', totalMs);
                        break;
                    }

                    case 'money_transfer': {
                        if (ev.amount <= 0 || prof.coinMoveMs <= 0) break;
                        const from = resolveMoneyEndpoint(ev.from);
                        const to = resolveMoneyEndpoint(ev.to);
                        if (!from || !to) break;

                        const coinCount = ev.amount <= 3 ? 1 : ev.amount <= 7 ? 2 : ev.amount <= 15 ? 3 : 4;
                        const coinStagger = prof.speed === 'fast' ? 24 : 40;
                        const dx = to.x - from.x;
                        const dy = to.y - from.y;
                        const dist = Math.max(1, Math.hypot(dx, dy));
                        const nx = -dy / dist;
                        const ny = dx / dist;

                        for (let i = 0; i < coinCount; i++) {
                            const spreadMag = (i - (coinCount - 1) / 2) * 14;
                            const arcLift = -Math.min(44, Math.max(16, dist * 0.14));
                            newCoins.push({
                                id: genId(),
                                fromX: from.x,
                                fromY: from.y,
                                toX: to.x,
                                toY: to.y,
                                curveOffsetX: nx * spreadMag,
                                curveOffsetY: ny * spreadMag + arcLift,
                                delay: i * coinStagger,
                                duration: prof.coinMoveMs,
                            });
                        }

                        const pillDur = Math.max(520, prof.coinMoveMs + 260);
                        if (typeof ev.to === 'object') {
                            newPills.push({
                                id: genId(),
                                x: to.x,
                                y: to.y - 4,
                                text: `+$${ev.amount}`,
                                tone: 'gain',
                                delay: Math.round(prof.coinMoveMs * 0.62),
                                duration: pillDur,
                            });
                        } else {
                            if (typeof ev.from === 'object') {
                                newPills.push({
                                    id: genId(),
                                    x: from.x,
                                    y: from.y - 4,
                                    text: `-$${ev.amount}`,
                                    tone: 'loss',
                                    delay: 30,
                                    duration: pillDur,
                                });
                            }
                            if (ev.to === 'household') {
                                newPills.push({
                                    id: genId(),
                                    x: to.x,
                                    y: to.y - 4,
                                    text: `+$${ev.amount}`,
                                    tone: 'household',
                                    delay: Math.round(prof.coinMoveMs * 0.72),
                                    duration: pillDur,
                                });
                            }
                        }

                        perfMetrics.record('animation', prof.coinMoveMs + (coinCount - 1) * coinStagger);
                        break;
                    }

                    case 'vp_gain': {
                        soundManager.playSFX('vp_gain', {
                            volume: myPid !== null && ev.pid === myPid ? 0.9 : 0.5,
                        });
                        if (ev.delta <= 0 || prof.coinMoveMs <= 0) break;
                        const to = getPlayerStatAnchor(ev.pid);
                        if (!to) break;
                        const hh = getHouseholdAnchor();
                        const from = hh
                            ? { x: hh.x, y: hh.y }
                            : { x: to.x, y: Math.max(24, to.y - 68) };

                        newVps.push({
                            id: genId(),
                            fromX: from.x,
                            fromY: from.y,
                            toX: to.x,
                            toY: to.y,
                            duration: prof.coinMoveMs,
                        });
                        newPills.push({
                            id: genId(),
                            x: to.x,
                            y: to.y - 8,
                            text: `★ +${ev.delta}`,
                            tone: 'vp',
                            delay: Math.round(prof.coinMoveMs * 0.62),
                            duration: Math.max(580, prof.coinMoveMs + 280),
                        });
                        perfMetrics.record('animation', prof.coinMoveMs);
                        break;
                    }

                    case 'debt_gain': {
                        if (myPid !== null && ev.pid === myPid) {
                            triggerHaptic('warn');
                        }
                        if (ev.delta <= 0) break;
                        const at = getPlayerStatAnchor(ev.pid);
                        if (!at) break;
                        newPills.push({
                            id: genId(),
                            x: at.x,
                            y: at.y - 6,
                            text: `未払い +${ev.delta}`,
                            tone: 'debt',
                            delay: 0,
                            duration: Math.max(580, prof.coinMoveMs + 280),
                        });
                        break;
                    }

                    case 'worker_hire': {
                        soundManager.playSFX('hire', {
                            volume: myPid !== null && ev.pid === myPid ? 0.9 : 0.5,
                        });
                        if (myPid !== null && ev.pid === myPid) {
                            triggerHaptic('hire');
                        }
                        if (prof.hireMs <= 0) break;
                        const at = getWorkerStartAnchor(ev.pid) ?? getPlayerAnchor(ev.pid);
                        if (!at) break;
                        newHires.push({
                            id: genId(),
                            x: at.x,
                            y: at.y,
                            color: seatColor(ev.pid),
                            deltaWorkers: ev.deltaWorkers,
                            isRobot: ev.isRobot,
                            duration: prof.hireMs,
                        });
                        perfMetrics.record('animation', prof.hireMs);
                        break;
                    }

                    case 'payday_start': {
                        const hasUnpaid = ev.payments.some(p => p.unpaid > 0);
                        const ownUnpaid = myPid !== null && ev.payments.some(p => p.pid === myPid && p.unpaid > 0);
                        if (ownUnpaid) triggerHaptic('warn');
                        if (prof.paydayBannerMs <= 0) break;
                        newBanners.push({
                            id: genId(),
                            topY,
                            kind: 'payday',
                            title: '給料日',
                            subtitle: `第${ev.round}ラウンド 賃金支払い`,
                            warningText: hasUnpaid ? '未払い賃金が発生' : undefined,
                            delay: 0,
                            duration: prof.paydayBannerMs,
                        });
                        break;
                    }

                    case 'round_start': {
                        if (ev.isFinal) {
                            soundManager.playSFX('final_round');
                            soundManager.duckBGM(0.5, 1600);
                            if (prof.finalRoundCutinMs > 0) {
                                newCutins.push({
                                    id: genId(),
                                    round: ev.round,
                                    duration: prof.finalRoundCutinMs,
                                });
                            }
                        } else if (prof.roundBannerMs > 0) {
                            const delay = hasPaydayInBatch && prof.paydayBannerMs > 0
                                ? Math.round(prof.paydayBannerMs * 0.72)
                                : 0;
                            newBanners.push({
                                id: genId(),
                                topY,
                                kind: 'round',
                                title: `第${ev.round}ラウンド`,
                                delay,
                                duration: prof.roundBannerMs,
                            });
                        }
                        break;
                    }
                }
            }

            if (newMeeples.length > 0) setMeepleFlights(prev => [...prev.slice(-10), ...newMeeples]);
            if (newHankos.length > 0) setHankoBursts(prev => [...prev.slice(-10), ...newHankos]);
            if (newCards.length > 0) setCardFlights(prev => [...prev, ...newCards].slice(-MAX_ACTIVE_CARDS));
            if (newSpotlights.length > 0) setBuildSpotlights(prev => [...prev.slice(-2), ...newSpotlights]);
            if (newCoins.length > 0) setCoinFlights(prev => [...prev, ...newCoins].slice(-MAX_ACTIVE_COINS));
            if (newVps.length > 0) setVpFlights(prev => [...prev.slice(-6), ...newVps]);
            if (newPills.length > 0) setDeltaPills(prev => [...prev, ...newPills].slice(-MAX_ACTIVE_PILLS));
            if (newHires.length > 0) setHirePops(prev => [...prev.slice(-4), ...newHires]);
            if (newBanners.length > 0) setBanners(prev => [...prev.slice(-2), ...newBanners]);
            if (newCutins.length > 0) setFinalCutins(newCutins);
        }, [genId]);

        // ---- Your Turn Pulse (§7, §28) ----
        const pulseYourTurn = useCallback(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            const { speedProfile: prof } = latestPropsRef.current;
            soundManager.playSFX('turn_yours');
            if (prof.turnToastMs <= 0) return;

            const topY = getTopbarBottom() + 8;
            setTurnPills([{
                id: genId(),
                topY,
                duration: prof.turnToastMs,
            }]);
        }, [genId]);

        // ---- Match Start Setup Sequence (§34) ----
        const playSetup = useCallback((rematchOverride?: boolean) => {
            if (typeof document !== 'undefined' && document.hidden) return;
            const {
                speedProfile: prof,
                ownPid: myPid,
                gameVersion: ver,
                isRematch: defaultRematch,
                cardBackSrc: bBack,
            } = latestPropsRef.current;

            if (prof.gameStartMs <= 0 || prefersReducedMotion()) return;
            const rematch = rematchOverride ?? defaultRematch;
            const totalBudget = rematch
                ? Math.round(prof.gameStartMs * 0.48)
                : prof.gameStartMs;
            if (totalBudget <= 0) return;

            const newCards: CardFlightItem[] = [];
            const deckAnchor = getDeckAnchor('building');

            // Discover unique visible player seats from DOM
            const seenPids = new Set<number>();
            const seatAnchors: { pid: number; point: AnchorPoint }[] = [];
            if (typeof document !== 'undefined') {
                const nodes = document.querySelectorAll<HTMLElement>('[data-player-id]');
                nodes.forEach((node) => {
                    const raw = node.getAttribute('data-player-id');
                    if (raw == null) return;
                    const pid = Number(raw);
                    if (!Number.isFinite(pid) || seenPids.has(pid)) return;
                    const pt = getHandAnchor(pid, myPid !== null && pid === myPid) ?? getPlayerAnchor(pid);
                    if (pt) {
                        seenPids.add(pid);
                        seatAnchors.push({ pid, point: pt });
                    }
                });
            }

            if (deckAnchor && seatAnchors.length > 0) {
                const cardsPerPlayer = rematch || prof.speed === 'fast' ? 2 : 3;
                const dealDur = clamp(Math.round(totalBudget * 0.34), 140, 280);
                const waveStep = Math.max(36, Math.round((totalBudget * 0.4) / cardsPerPlayer));
                const cardW = clamp(deckAnchor.width, 34, 54);
                const cardH = Math.round(cardW * (88 / 57));
                const resolvedBBack = resolveAssetUrl(bBack);

                for (let wave = 0; wave < cardsPerPlayer; wave++) {
                    seatAnchors.forEach(({ pid, point }, seatIdx) => {
                        const isOwn = myPid !== null && pid === myPid;
                        const spread = (wave - (cardsPerPlayer - 1) / 2) * (isOwn ? 14 : 4);
                        newCards.push({
                            id: genId(),
                            variant: 'setup-deal',
                            fromX: deckAnchor.x,
                            fromY: deckAnchor.y,
                            toX: point.x + spread,
                            toY: point.y,
                            width: cardW,
                            height: cardH,
                            delay: wave * waveStep + seatIdx * 24,
                            duration: dealDur,
                            imageUrl: resolvedBBack,
                            fallbackLabel: '配札',
                            endRotateDeg: isOwn ? (wave - (cardsPerPlayer - 1) / 2) * 3 : 0,
                            flipReveal: false,
                        });
                    });
                    soundManager.playSFX('draw', {
                        delay: (wave * waveStep) / 1000,
                        volume: 0.36,
                        playbackRate: 0.96 + wave * 0.04,
                        minGapMs: 22,
                    });
                }
            }

            const bannerDur = clamp(Math.round(totalBudget * 0.68), 320, 860);
            const topY = getTopbarBottom() + 12;

            if (newCards.length > 0) {
                setCardFlights(prev => [...prev, ...newCards].slice(-MAX_ACTIVE_CARDS));
            }
            setBanners(prev => [
                ...prev.slice(-1),
                {
                    id: genId(),
                    topY,
                    kind: 'setup',
                    title: rematch ? '再戦開始' : '対局開始',
                    subtitle: versionSubtitle(ver),
                    delay: 0,
                    duration: bannerDur,
                },
            ]);
            perfMetrics.record('animation', totalBudget);
        }, [genId]);

        useImperativeHandle(ref, () => ({
            clearAll,
            playEvents,
            pulseYourTurn,
            playSetup,
        }), [clearAll, playEvents, pulseYourTurn, playSetup]);

        // Trigger event batch when eventSeq advances
        useEffect(() => {
            if (eventSeq <= 0 || eventSeq === lastEventSeqRef.current) return;
            lastEventSeqRef.current = eventSeq;
            playEvents(events);
        }, [eventSeq, events, playEvents]);

        // Trigger "あなたの番" pulse when yourTurnPulseSeq advances
        useEffect(() => {
            if (yourTurnPulseSeq <= 0 || yourTurnPulseSeq === lastYourTurnSeqRef.current) return;
            lastYourTurnSeqRef.current = yourTurnPulseSeq;
            pulseYourTurn();
        }, [yourTurnPulseSeq, pulseYourTurn]);

        // Trigger tabletop setup deal sequence when setupAnimSeq advances
        useEffect(() => {
            if (setupAnimSeq <= 0 || setupAnimSeq === lastSetupSeqRef.current) return;
            lastSetupSeqRef.current = setupAnimSeq;
            playSetup(isRematch);
        }, [setupAnimSeq, isRematch, playSetup]);

        // Clean cancellation on tab hide (visibilitychange) and unmount
        useEffect(() => {
            mountedRef.current = true;
            const handleVisibility = () => {
                if (document.hidden) clearAll();
            };
            if (typeof document !== 'undefined') {
                document.addEventListener('visibilitychange', handleVisibility);
            }
            return () => {
                mountedRef.current = false;
                if (typeof document !== 'undefined') {
                    document.removeEventListener('visibilitychange', handleVisibility);
                }
                clearAll();
            };
        }, [clearAll]);

        return (
            <div className="be-layer" aria-hidden="true">
                {cardFlights.map(item => (
                    <CardFlightView key={item.id} item={item} registrar={registrar} onDone={removeCard} />
                ))}
                {meepleFlights.map(item => (
                    <MeepleFlightView key={item.id} item={item} registrar={registrar} onDone={removeMeeple} />
                ))}
                {hankoBursts.map(item => (
                    <HankoBurstView key={item.id} item={item} registrar={registrar} onDone={removeHanko} />
                ))}
                {coinFlights.map(item => (
                    <CoinFlightView key={item.id} item={item} registrar={registrar} onDone={removeCoin} />
                ))}
                {vpFlights.map(item => (
                    <VpFlightView key={item.id} item={item} registrar={registrar} onDone={removeVp} />
                ))}
                {deltaPills.map(item => (
                    <DeltaPillView key={item.id} item={item} registrar={registrar} onDone={removePill} />
                ))}
                {hirePops.map(item => (
                    <HirePopView key={item.id} item={item} registrar={registrar} onDone={removeHire} />
                ))}
                {buildSpotlights.map(item => (
                    <BuildSpotlightView key={item.id} item={item} registrar={registrar} onDone={removeSpotlight} />
                ))}
                {turnPills.map(item => (
                    <TurnPillView key={item.id} item={item} registrar={registrar} onDone={removeTurnPill} />
                ))}
                {banners.map(item => (
                    <BannerView key={item.id} item={item} registrar={registrar} onDone={removeBanner} />
                ))}
                {finalCutins.map(item => (
                    <FinalCutinView key={item.id} item={item} registrar={registrar} onDone={removeFinalCutin} />
                ))}
            </div>
        );
    },
);

export default BoardEffectsLayer;
