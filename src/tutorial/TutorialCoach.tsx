// ============================================================
// TutorialCoach.tsx — チュートリアルの案内（案内カード＋対象を示す枠）
// 盤面の操作はふさがない（案内のカード以外はタップが通る）。
// 見た目は既存の対戦画面（.ph-menu / .ph-sheet・ミントの縁）に合わせる。
// 案内のカードは、職場の下の空き → 上 → 下 の順で、手札・対象・操作バーと重ならない場所に置く。
// ============================================================
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameState } from '../types';
import { soundManager } from '../SoundManager';
import { TOUR_STEPS, tutorialStep } from './tutorialSteps';
import './tutorial.css';

type Box = { x: number; y: number; w: number; h: number };

function visibleRect(selector: string): Box | null {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') {
            return { x: r.left, y: r.top, w: r.width, h: r.height };
        }
    }
    return null;
}

const overlap = (a: Box, b: Box) =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

const sameBox = (a: Box | null, b: Box | null) =>
    a === b || (!!a && !!b && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1);

/** 職場の並びの下にある空き（序盤は職場が少なく、盤面の中ほどが空いている） */
function workplaceGap(): Box | null {
    const tray = document.querySelector<HTMLElement>('.workplaces-area');
    if (!tray) return null;
    const t = tray.getBoundingClientRect();
    let last = t.top;
    for (const card of tray.querySelectorAll<HTMLElement>('.workplace-card, .building-card-in-field')) {
        const r = card.getBoundingClientRect();
        if (r.height > 0 && r.bottom <= t.bottom + 1) last = Math.max(last, r.bottom);
    }
    const top = last + 10;
    const bottom = t.bottom - 10;
    return bottom > top ? { x: t.left, y: top, w: t.width, h: bottom - top } : null;
}

/** 職場カードが並んでいる範囲（トレイ全体ではなく、カードの外接矩形。下の空きに案内を置けるように） */
function workplaceCardsRect(): Box | null {
    const tray = document.querySelector<HTMLElement>('.workplaces-area');
    if (!tray) return null;
    const t = tray.getBoundingClientRect();
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const card of tray.querySelectorAll<HTMLElement>('.workplace-card, .building-card-in-field')) {
        const r = card.getBoundingClientRect();
        if (r.height <= 0 || r.bottom < t.top || r.top > t.bottom) continue;
        x1 = Math.min(x1, r.left); y1 = Math.max(t.top, Math.min(y1, r.top));
        x2 = Math.max(x2, r.right); y2 = Math.min(Math.max(y2, r.bottom), t.bottom);
    }
    return x2 > x1 ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : visibleRect('.workplaces-area');
}

/** 画面下のセーフエリア（.tut-at-bottom の bottom と同じ値：max(inset, 10px) + 4px） */
function measureBottomInset(): number {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;visibility:hidden;pointer-events:none;height:calc(max(env(safe-area-inset-bottom, 0px), 10px) + 4px)';
    document.body.appendChild(probe);
    const v = probe.getBoundingClientRect().height || 14;
    probe.remove();
    return v;
}

/** 本文の［［…］］を強調する（盤面のどこを触るかを示す語句） */
function renderBody(text: string) {
    return text.split(/(\[\[.+?\]\])/).map((part, i) => part.startsWith('[[')
        ? <strong key={i} className="tut-em">{part.slice(2, -2)}</strong>
        : <Fragment key={i}>{part}</Fragment>);
}

type Placement = { top: number } | { bottom: true };

export function TutorialCoach({ G, me, isMyTurn }: { G: GameState; me: string; isMyTurn: boolean }) {
    const [acked, setAcked] = useState<string[]>([]);
    const [collapsed, setCollapsed] = useState(false);
    const view = tutorialStep(G, me, isMyTurn, acked);
    const [ring, setRing] = useState<Box | null>(null);
    const [placement, setPlacement] = useState<Placement>({ bottom: true });
    // ほかのダイアログ（職場の説明・カード詳細・メニュー・遊び方）を開いている間は案内を引っ込める
    const [covered, setCovered] = useState(false);
    const cardRef = useRef<HTMLDivElement>(null);
    const target = view?.target;

    // 枠と案内カードの位置は、スクロールや盤面のアニメーションで動くので毎フレーム測る（変わったときだけ描き直す）
    useLayoutEffect(() => {
        if (!view) return;
        let frame = 0;
        let current: Box | null | undefined;
        let currentPlacement = '';
        let currentCovered: boolean | undefined;
        const bottomInset = measureBottomInset();
        const tick = () => {
            const isCovered = !!visibleRect('[aria-modal="true"], dialog[open], .rs-overlay');
            if (isCovered !== currentCovered) {
                currentCovered = isCovered;
                setCovered(isCovered);
            }
            const next = !target ? null : target === '.workplaces-area' ? workplaceCardsRect() : visibleRect(target);
            if (current === undefined || !sameBox(next, current)) {
                current = next;
                setRing(next);
            }
            const h = cardRef.current?.getBoundingClientRect().height ?? 150;
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const bar = visibleRect('.ph-topbar');
            const topEdge = Math.round(bar ? bar.y + bar.h + 6 : 12);
            const obstacles: Array<[Box, number]> = [];
            // 案内している場所そのものは隠さない（重みを大きく）。手札・操作バーもなるべく避ける
            if (next) obstacles.push([next, 50]);
            for (const [sel, w] of [['.inline-info-bar', 4], ['.buildings-info-bar', 4], ['.hand-fan-container', 2], ['.my-buildings-scroll', 1]] as const) {
                const r = visibleRect(sel);
                if (r) obstacles.push([r, w]);
            }
            const cost = (b: Box) => obstacles.reduce((sum, [o, w]) => sum + overlap(b, o) * w, 0);
            const candidates: Array<[string, Placement, Box]> = [];
            const gap = workplaceGap();
            if (gap && gap.y + h < vh - 16) {
                // 空きに収まれば空きの中ほど、収まらなければ職場の並びのすぐ下（自分の建物の欄に少しかかる）
                const y = Math.round(gap.h >= h ? gap.y + (gap.h - h) / 2 : gap.y);
                candidates.push([`t${y}`, { top: y }, { x: 0, y, w: vw, h }]);
            }
            candidates.push([`t${topEdge}`, { top: topEdge }, { x: 0, y: topEdge, w: vw, h }]);
            candidates.push(['b', { bottom: true }, { x: 0, y: vh - h - bottomInset, w: vw, h }]);
            // 先に挙げた候補を優先し、重なりがはっきり少ないときだけ後の候補にする
            let best = candidates[0];
            let bestCost = cost(best[2]);
            for (const c of candidates.slice(1)) {
                const v = cost(c[2]);
                if (v < bestCost * 0.7) {
                    best = c;
                    bestCost = v;
                }
            }
            if (best[0] !== currentPlacement) {
                currentPlacement = best[0];
                setPlacement(best[1]);
            }
            frame = requestAnimationFrame(tick);
        };
        tick();
        return () => cancelAnimationFrame(frame);
    }, [view?.id, target]);

    if (!view || covered) return null;

    const tourIndex = TOUR_STEPS.indexOf(view.id);
    const ack = () => {
        soundManager.playSFX('click');
        setAcked(prev => [...prev, view.id]);
    };
    const finish = () => {
        soundManager.playSFX('click');
        setAcked(prev => [...prev, 'finish']);
    };
    const posStyle = 'top' in placement ? { top: placement.top } : undefined;
    const posClass = 'top' in placement ? 'tut-at-top' : 'tut-at-bottom';

    return createPortal(
        <div className="tut-layer" data-tutorial-step={view.id} data-tutorial-target={target}>
            {ring && !collapsed && (
                <div key={`${view.id}:${target}`} className={`tut-ring tut-ring-${view.focus}`} aria-hidden="true"
                    style={{ left: ring.x - 3, top: ring.y - 3, width: ring.w + 6, height: ring.h + 6 }} />
            )}
            {collapsed ? (
                <button type="button" className={`ph-btn tut-pill ${posClass}`} style={posStyle} onClick={() => setCollapsed(false)}>
                    案内を開く
                </button>
            ) : (
                <div key={view.id} ref={cardRef} className={`tut-card ${posClass}`} style={posStyle}
                    role="dialog" aria-modal="false" aria-labelledby="tut-title">
                    <div className="tut-head">
                        <span className="tut-progress">チュートリアル{tourIndex >= 0 ? `　${tourIndex + 1} / ${TOUR_STEPS.length}` : ''}</span>
                        <button type="button" className="tut-min" aria-label="案内を小さくする" onClick={() => setCollapsed(true)}>
                            <span aria-hidden="true" />
                        </button>
                    </div>
                    <h2 id="tut-title" className="tut-title">{view.title}</h2>
                    <p className="tut-body" aria-live="polite">{renderBody(view.body)}</p>
                    <div className="tut-actions">
                        {view.id !== 'finish' && (
                            <button type="button" className="tut-skip" onClick={finish}>案内を終える</button>
                        )}
                        {view.manual && (
                            <button type="button" className="ph-btn ph-btn-primary tut-next" onClick={view.id === 'finish' ? finish : ack}>
                                {view.id === 'finish' ? '対戦を続ける' : view.id === 'tour-status' ? 'はじめる' : view.id === 'payday-info' ? 'わかった' : '次へ'}
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>,
        document.body,
    );
}
