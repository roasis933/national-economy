import React, {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import { soundManager } from './SoundManager';
import { IconClipboard } from './components/Icons';
import { FullscreenToggleButton } from './components/FullscreenToggleButton';
import { Guide } from './Guide';
import { CardGallery, type GalleryEdition } from './CardGallery';
import { useOverlayBack } from './Desk';

// ============================================================
// 紙の説明書（デジタルガイドの補足資料）
// ============================================================
export type RulePage = {
    label: string;
    src: string;
    alt: string;
};

const RULE_PAGES: RulePage[] = [
    { label: '③', src: 'rules/manual_03.jpg', alt: '説明書③ ゲームの流れと基本ルール' },
    { label: '④', src: 'rules/manual_04.jpg', alt: '説明書④ 給料日と得点計算' },
];

/** 縦向きのスマホ：見開きを左右のページに分けて、1ページずつ幅いっぱいに出す */
function useNarrowPortrait() {
    const query = '(orientation: portrait) and (max-width: 700px)';
    const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
    useEffect(() => {
        const media = window.matchMedia(query);
        const update = () => setNarrow(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);
    return narrow;
}

const RULE_ZOOM_MAX = 3;
const RULE_ZOOM_TAP = 2.2;

function RulesPortrait({ onBack, pageIndex, setPageIndex }: { onBack: () => void; pageIndex: number; setPageIndex: (index: number) => void }) {
    // 見開き1枚を左右2ページに分ける（③の左・③の右・④の左・④の右）
    const pages = RULE_PAGES.flatMap(page => (['left', 'right'] as const).map(half => ({ ...page, half })));
    const index = Math.max(0, Math.min(pages.length - 1, pageIndex));
    const page = pages[index];
    const [zoom, setZoom] = useState(1);
    const viewportRef = useRef<HTMLDivElement>(null);
    const gesture = useRef<{ startX: number; startY: number; pinchDistance: number; pinchZoom: number; lastTap: number; multi: boolean }>({ startX: 0, startY: 0, pinchDistance: 0, pinchZoom: 1, lastTap: 0, multi: false });

    const goTo = useCallback((next: number) => {
        const clamped = Math.max(0, Math.min(pages.length - 1, next));
        if (clamped === index) return;
        soundManager.playSFX('click');
        setZoom(1);
        setPageIndex(clamped);
        viewportRef.current?.scrollTo({ left: 0, top: 0 });
    }, [index, pages.length, setPageIndex]);

    // 拡大の中心を保つ：拡大率を変えたあと、指の位置（なければ画面の中央）が同じ所に来るようにスクロールする
    const applyZoom = useCallback((nextZoom: number, focusX?: number, focusY?: number) => {
        const viewport = viewportRef.current;
        const clamped = Math.max(1, Math.min(RULE_ZOOM_MAX, nextZoom));
        if (!viewport) { setZoom(clamped); return; }
        const rect = viewport.getBoundingClientRect();
        const fx = (focusX ?? rect.left + rect.width / 2) - rect.left;
        const fy = (focusY ?? rect.top + rect.height / 2) - rect.top;
        setZoom(previous => {
            const ratio = clamped / previous;
            const left = (viewport.scrollLeft + fx) * ratio - fx;
            const top = (viewport.scrollTop + fy) * ratio - fy;
            requestAnimationFrame(() => viewport.scrollTo({ left, top }));
            return clamped;
        });
    }, []);

    useEffect(() => {
        const viewport = viewportRef.current;
        if (!viewport) return;
        const distance = (touches: TouchList) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
        const onStart = (event: TouchEvent) => {
            const g = gesture.current;
            if (event.touches.length >= 2) g.multi = true;
            if (event.touches.length === 2) {
                g.pinchDistance = distance(event.touches);
                g.pinchZoom = zoomRef.current;
            } else if (event.touches.length === 1) {
                g.startX = event.touches[0].clientX;
                g.startY = event.touches[0].clientY;
            }
        };
        const onMove = (event: TouchEvent) => {
            const g = gesture.current;
            if (event.touches.length === 2 && g.pinchDistance > 0) {
                event.preventDefault();
                const cx = (event.touches[0].clientX + event.touches[1].clientX) / 2;
                const cy = (event.touches[0].clientY + event.touches[1].clientY) / 2;
                applyZoom(g.pinchZoom * distance(event.touches) / g.pinchDistance, cx, cy);
            }
        };
        const onEnd = (event: TouchEvent) => {
            const g = gesture.current;
            if (event.touches.length < 2) g.pinchDistance = 0;
            // 2本指を使った操作は、全部の指が離れるまでスワイプやダブルタップとして扱わない
            if (g.multi) {
                if (event.touches.length === 0) { g.multi = false; g.lastTap = 0; }
                return;
            }
            const touch = event.changedTouches[0];
            if (!touch || event.touches.length) return;
            const dx = touch.clientX - g.startX;
            const dy = touch.clientY - g.startY;
            // 拡大していないときだけ、横のスワイプでページを送る
            if (zoomRef.current === 1 && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                goToRef.current(indexRef.current + (dx < 0 ? 1 : -1));
                g.lastTap = 0;
                return;
            }
            // ダブルタップで拡大と元の大きさを切り替える
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
                const now = Date.now();
                if (now - g.lastTap < 320) {
                    event.preventDefault();
                    applyZoom(zoomRef.current > 1 ? 1 : RULE_ZOOM_TAP, touch.clientX, touch.clientY);
                    g.lastTap = 0;
                } else {
                    g.lastTap = now;
                }
            }
        };
        viewport.addEventListener('touchstart', onStart, { passive: true });
        viewport.addEventListener('touchmove', onMove, { passive: false });
        viewport.addEventListener('touchend', onEnd, { passive: false });
        return () => {
            viewport.removeEventListener('touchstart', onStart);
            viewport.removeEventListener('touchmove', onMove);
            viewport.removeEventListener('touchend', onEnd);
        };
    }, [applyZoom]);

    // タッチの処理から最新の値を読むための控え
    const zoomRef = useRef(zoom);
    zoomRef.current = zoom;
    const indexRef = useRef(index);
    indexRef.current = index;
    const goToRef = useRef(goTo);
    goToRef.current = goTo;

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'ArrowRight') goTo(index + 1);
            if (event.key === 'ArrowLeft') goTo(index - 1);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [goTo, index]);

    return (
        <div className="game-bg rules-screen rules-portrait">
            <header className="rules-portrait-header">
                <button type="button" className="rules-portrait-back" onClick={() => { soundManager.playSFX('click'); onBack(); }}>← 戻る</button>
                <h1><IconClipboard size={'1em'} /> 遊び方</h1>
                <span className="rules-portrait-count" aria-live="polite">{index + 1} / {pages.length}</span>
            </header>
            <div ref={viewportRef} className={`rules-portrait-viewport${zoom > 1 ? ' zoomed' : ''}`}>
                <div className="rules-portrait-page" style={{ width: `${zoom * 100}%` }}>
                    <img
                        className={`rules-portrait-image ${page.half}`}
                        src={`${import.meta.env.BASE_URL}${page.src}`}
                        alt={`${page.alt}（${page.half === 'left' ? '左' : '右'}のページ）`}
                        draggable={false}
                        decoding="async"
                    />
                </div>
            </div>
            <p className="rules-portrait-hint">{zoom > 1 ? '指で動かして読めます。ダブルタップで元の大きさ' : 'ピンチ・ダブルタップで拡大／左右スワイプでページ送り'}</p>
            <nav className="rules-portrait-bar" aria-label="ページ送り">
                <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="前のページ">‹ 前へ</button>
                <button type="button" className="rules-portrait-zoom" aria-pressed={zoom > 1}
                    onClick={() => applyZoom(zoom > 1 ? 1 : RULE_ZOOM_TAP)}>{zoom > 1 ? '元の大きさ' : '拡大'}</button>
                <button type="button" onClick={() => goTo(index + 1)} disabled={index === pages.length - 1} aria-label="次のページ">次へ ›</button>
            </nav>
        </div>
    );
}

function RulesScreen({ onBack }: { onBack: () => void }) {
    const narrow = useNarrowPortrait();
    // 縦向きは半ページ単位、横向き・PC は見開き単位。向きを変えても同じ所を出す
    const [halfIndex, setHalfIndex] = useState(0);
    const pageIndex = Math.floor(halfIndex / 2);
    const setPageIndex = (index: number) => setHalfIndex(index * 2);
    const [turnDirection, setTurnDirection] = useState<'next' | 'prev'>('next');
    const touchStartXRef = useRef<number | null>(null);
    const currentPage = RULE_PAGES[pageIndex];

    const goToPage = useCallback((nextIndex: number, direction: 'next' | 'prev') => {
        const clamped = Math.max(0, Math.min(RULE_PAGES.length - 1, nextIndex));
        if (clamped === pageIndex) return;
        soundManager.playSFX('click');
        setTurnDirection(direction);
        setHalfIndex(clamped * 2);
    }, [pageIndex]);

    useEffect(() => {
        if (narrow) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'ArrowRight') goToPage(pageIndex + 1, 'next');
            if (event.key === 'ArrowLeft') goToPage(pageIndex - 1, 'prev');
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [goToPage, pageIndex, narrow]);

    if (narrow) return <RulesPortrait onBack={onBack} pageIndex={halfIndex} setPageIndex={setHalfIndex} />;
    void setPageIndex;

    const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
        touchStartXRef.current = event.touches[0]?.clientX ?? null;
    };

    const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
        const startX = touchStartXRef.current;
        touchStartXRef.current = null;
        if (startX === null) return;
        const endX = event.changedTouches[0]?.clientX ?? startX;
        const diff = endX - startX;
        if (Math.abs(diff) < 48) return;
        if (diff < 0) goToPage(pageIndex + 1, 'next');
        else goToPage(pageIndex - 1, 'prev');
    };

    return (
        <div className="game-bg rules-screen rules-landscape phone-text">
            <FullscreenToggleButton className="menu-fullscreen-toggle" />
            <div className="animate-slide-up rules-landscape-inner">
                <div className="rules-header">
                    <button type="button" className="rules-back" onClick={() => { soundManager.playSFX('click'); onBack(); }}>
                        ← 戻る
                    </button>
                    <h1>
                        <IconClipboard size={'1em'} /> 遊び方
                    </h1>
                    <div className="rules-count">
                        {pageIndex + 1} / {RULE_PAGES.length}
                    </div>
                </div>

                <div
                    className="rules-manual-shell"
                    onTouchStart={handleTouchStart}
                    onTouchEnd={handleTouchEnd}
                >
                    <button
                        className="rules-page-nav rules-page-nav-left"
                        onClick={() => goToPage(pageIndex - 1, 'prev')}
                        disabled={pageIndex === 0}
                        aria-label="前のページ"
                    >
                        ‹
                    </button>
                    <div className="rules-manual-frame">
                        <img
                            key={currentPage.src}
                            className={`rules-manual-image rules-manual-image-${turnDirection}`}
                            src={`${import.meta.env.BASE_URL}${currentPage.src}`}
                            alt={currentPage.alt}
                            loading="eager"
                            decoding="async"
                        />
                    </div>
                    <button
                        className="rules-page-nav rules-page-nav-right"
                        onClick={() => goToPage(pageIndex + 1, 'next')}
                        disabled={pageIndex === RULE_PAGES.length - 1}
                        aria-label="次のページ"
                    >
                        ›
                    </button>
                </div>

                <div className="rules-page-controls" aria-label="説明ページ選択">
                    {RULE_PAGES.map((page, index) => (
                        <button
                            key={page.src}
                            className={`rules-page-dot ${index === pageIndex ? 'active' : ''}`}
                            onClick={() => goToPage(index, index > pageIndex ? 'next' : 'prev')}
                            aria-label={`${page.label}ページを表示`}
                            aria-current={index === pageIndex ? 'page' : undefined}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}

export function GuideWithManual({onBack,initialEdition}:{onBack:()=>void;initialEdition?:GalleryEdition}) {
    const [manual,showManual] = useState(false);
    useOverlayBack(manual,()=>showManual(false));
    return <>
        <div inert={manual} style={{visibility:manual?'hidden':'visible'}}>
            <Guide initialEdition={initialEdition} onBack={onBack} onManual={()=>showManual(true)} />
        </div>
        {manual && <RulesScreen onBack={()=>showManual(false)} />}
    </>;
}


// Reference material stays above the active client. No route change or reconnect.
export function MatchReference({kind,edition,onClose}:{
    kind:'gallery'|'guide';edition:GalleryEdition;onClose:()=>void;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useOverlayBack(true,onClose);
    useLayoutEffect(()=>{
        const dialog = ref.current!;
        dialog.showModal();
        return ()=>dialog.close();
    },[]);
    const View = kind==='guide' ? GuideWithManual : CardGallery;
    return <dialog ref={ref} className="match-reference" aria-label={kind==='guide'?'遊び方':'カード図鑑'}
        onCancel={e=>{e.preventDefault();onClose()}}>
        <View initialEdition={edition} onBack={onClose}/>
    </dialog>;
}
