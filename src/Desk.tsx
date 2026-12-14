import { useLayoutEffect, useRef, type ReactNode } from 'react';
import './desk.css';

// Each open layer owns one history entry, even when sheets are nested.
let sequence = 0;
export function useOverlayBack(open: boolean, close: () => void) {
    const latest = useRef(close);
    latest.current = close;
    useLayoutEffect(() => {
        if (!open) return;
        const key = ++sequence;
        let popped = false;
        const back = (event: PopStateEvent) => {
            if (event.state?.layer === key || event.state?.layer > key) return;
            popped = true;
            latest.current();
        };
        history.pushState({ ...history.state, layer: key, depth: (history.state?.depth ?? 0) + 1 }, '');
        window.addEventListener('popstate', back);
        return () => {
            window.removeEventListener('popstate', back);
            // A replacement layer may have claimed the next entry during this render.
            queueMicrotask(() => {
                if (!popped && history.state?.layer === key) history.back();
            });
        };
    }, [open]);
}

type Content = {title: string; children: ReactNode};
export function Desk({title,onBack,children,action}: Content & {onBack:()=>void;action?:ReactNode}) {
    return <main className="desk">
        <header className="desk-head">
            <button type="button" onClick={onBack} aria-label="戻る"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M15 4L7 12l8 8"/></svg></button>
            <h1 style={action ? {paddingRight:0} : undefined}>{title}</h1>{action}
        </header>
        <div className="desk-body">{children}</div>
    </main>;
}

export function Sheet({title,onClose,children}:Content & {onClose:()=>void}) {
    const ref = useRef<HTMLDialogElement>(null);
    useOverlayBack(true,onClose);
    useLayoutEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        dialog.querySelector<HTMLElement>("h2")?.focus({preventScroll:true});
        return () => dialog.close();
    },[]);
    return <dialog className="desk-sheet" aria-label={title} ref={ref}
        onCancel={e=>{e.preventDefault();onClose()}}
        onClick={e=>{if (e.target!==e.currentTarget) return;
            const bounds = e.currentTarget.getBoundingClientRect();
            if (e.clientY<bounds.top || e.clientX<bounds.left || e.clientX>bounds.right) onClose();}}>
        <header className="desk-head"><h2 tabIndex={-1}>{title}</h2><button type="button" onClick={onClose} aria-label="閉じる">×</button></header>
        <div className="sheet-scroll">{children}</div>
    </dialog>;
}
