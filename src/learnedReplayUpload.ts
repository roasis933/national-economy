import { isLocalReplayAddress, LEARNED_REPLAY_ROUTE } from './learnedReplayArchive';

const PENDING_PREFIX = 'ne-pending-learned-replay-';
let flushing = false;
let addedWhileFlushing = false;

function send(json: string) {
    return fetch(`${import.meta.env.BASE_URL}${LEARNED_REPLAY_ROUTE}`, {
        method: 'POST',
        mode: 'same-origin',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: json,
        signal: AbortSignal.timeout(5000),
    });
}

async function flush() {
    if (flushing || !navigator.onLine) return;
    flushing = true;
    try {
        do {
            addedWhileFlushing = false;
            for (const key of Object.keys(localStorage).filter(key => key.startsWith(PENDING_PREFIX))) {
                const json = localStorage.getItem(key);
                if (!json) continue;
                const response = await send(json);
                if (response.status !== 204) continue;
                if (localStorage.getItem(key) === json) localStorage.removeItem(key);
            }
        } while (addedWhileFlushing);
    } catch {
        // 接続が戻るまでブラウザに残す。次の操作または定期確認で再送する。
    } finally {
        flushing = false;
    }
}

export function queueLearnedReplay(match: string, json: string) {
    if (!isLocalReplayAddress(location.hostname)) return;
    try {
        localStorage.setItem(PENDING_PREFIX + match, json);
    } catch {
        // ストレージを使えない場合でも、接続中ならPCへ送れる。
        void send(json).catch(() => {});
        return;
    }
    if (flushing) addedWhileFlushing = true;
    else void flush();
}

export function startLearnedReplayUpload() {
    if (!isLocalReplayAddress(location.hostname)) return;
    void flush();
    window.addEventListener('online', flush);
    window.addEventListener('focus', flush);
    const retry = window.setInterval(flush, 10_000);
    return () => {
        window.removeEventListener('online', flush);
        window.removeEventListener('focus', flush);
        window.clearInterval(retry);
    };
}
