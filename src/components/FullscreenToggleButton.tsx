import React, { useCallback, useEffect, useState } from 'react';
import { soundManager } from '../SoundManager';
import { IconFullscreen, IconFullscreenExit } from './Icons';
import { getFullscreenFallbackMessage, isLikelyIPhoneBrowser, isStandaloneDisplayMode } from '../browserPlatform';

type FullscreenCapableDocument = Document & {
    webkitFullscreenElement?: Element | null;
    webkitFullscreenEnabled?: boolean;
    webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenCapableElement = HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
};

export function FullscreenToggleButton({
    targetRef,
    className,
    style,
}: {
    targetRef?: React.RefObject<HTMLElement | null>;
    className?: string;
    style?: React.CSSProperties;
}) {
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isFullscreenSupported, setIsFullscreenSupported] = useState(false);
    const [showFallbackButton, setShowFallbackButton] = useState(false);
    const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

    const showFallbackNotice = useCallback(() => {
        setFallbackNotice(getFullscreenFallbackMessage());
    }, []);

    useEffect(() => {
        if (!fallbackNotice) return;
        const timer = window.setTimeout(() => setFallbackNotice(null), 5000);
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setFallbackNotice(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [fallbackNotice]);

    const syncFullscreenState = useCallback(() => {
        if (typeof document === 'undefined') return;
        const doc = document as FullscreenCapableDocument;
        const target = (targetRef?.current ?? document.documentElement) as FullscreenCapableElement | null;
        const shouldUseIPhoneFallback = isLikelyIPhoneBrowser() && !isStandaloneDisplayMode();
        setIsFullscreen(Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement));
        setIsFullscreenSupported(Boolean(
            !shouldUseIPhoneFallback && (
                doc.fullscreenEnabled ||
                doc.webkitFullscreenEnabled ||
                target?.requestFullscreen ||
                target?.webkitRequestFullscreen
            )
        ));
        setShowFallbackButton(false);
    }, [targetRef]);

    useEffect(() => {
        if (typeof document === 'undefined') return;
        const update = () => syncFullscreenState();
        update();
        document.addEventListener('fullscreenchange', update);
        document.addEventListener('webkitfullscreenchange', update as EventListener);
        return () => {
            document.removeEventListener('fullscreenchange', update);
            document.removeEventListener('webkitfullscreenchange', update as EventListener);
        };
    }, [syncFullscreenState]);

    const toggleFullscreen = useCallback(async () => {
        if (typeof document === 'undefined') return;
        const doc = document as FullscreenCapableDocument;
        const target = (targetRef?.current ?? document.documentElement) as FullscreenCapableElement | null;
        if (!target) return;
        soundManager.playSFX('click');
        try {
            if (showFallbackButton) {
                showFallbackNotice();
                return;
            }
            if (doc.fullscreenElement ?? doc.webkitFullscreenElement) {
                if (doc.exitFullscreen) {
                    await doc.exitFullscreen();
                } else if (doc.webkitExitFullscreen) {
                    await doc.webkitExitFullscreen();
                }
                return;
            }
            if (target.requestFullscreen) {
                try {
                    await target.requestFullscreen({ navigationUI: 'hide' });
                } catch {
                    await target.requestFullscreen();
                }
                return;
            }
            if (target.webkitRequestFullscreen) {
                await target.webkitRequestFullscreen();
                return;
            }
            if (showFallbackButton) {
                showFallbackNotice();
            }
        } catch (error) {
            console.warn('Failed to toggle fullscreen mode.', error);
            if (showFallbackButton) {
                showFallbackNotice();
            }
        }
    }, [showFallbackButton, showFallbackNotice, targetRef]);

    if (!isFullscreenSupported && !showFallbackButton) return null;

    return (
        <>
            <button
                type="button"
                onClick={toggleFullscreen}
                className={['fullscreen-toggle-button', className].filter(Boolean).join(' ')}
                style={style}
                title={isFullscreen ? '全画面表示を解除' : '全画面表示'}
                aria-label={isFullscreen ? '全画面表示を解除' : '全画面表示'}
            >
                {isFullscreen
                    ? <IconFullscreenExit size={"max(16px, calc(var(--fs) * 1.44))"} />
                    : <IconFullscreen size={"max(16px, calc(var(--fs) * 1.44))"} />}
            </button>
            {fallbackNotice && (
                <div
                    role="status"
                    aria-live="polite"
                    onClick={() => setFallbackNotice(null)}
                    style={{
                        position: 'fixed',
                        top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 9999,
                        width: 'min(calc(100vw - 24px), 380px)',
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: '#122d33',
                        color: '#f3f6f5',
                        border: '1px solid rgba(190, 224, 226, 0.28)',
                        boxShadow: '0 8px 24px rgba(4, 12, 15, 0.45)',
                        fontSize: 13,
                        lineHeight: 1.5,
                        textAlign: 'left',
                        cursor: 'pointer',
                    }}
                >
                    {fallbackNotice}
                </div>
            )}
        </>
    );
}
