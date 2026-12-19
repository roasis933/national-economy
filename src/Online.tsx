// ============================================================
// Online.tsx — オンライン対戦（入口・ホストロビー・ゲストロビー統合）
// ============================================================
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Client as BGClient } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import type { Ctx } from 'boardgame.io';
import Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import { NationalEconomy } from './game';
import { Board } from './Board';
import type { AIDifficulty } from './bots';
import type { GameState, GameVersion } from './types';
import { createTokyoGame } from './modes/tokyo/tokyoGame';
import { startCpuSeat } from './online/cpuSeatDriver';
import { getCpuPaceMs, getSpeedProfile } from './board/speedConfig';

/** オンラインで選べる作品（無印・メセナ・グローリー・トウキョウ） */
type OnlineEdition = GameVersion | 'tokyo';
const ONLINE_EDITIONS: readonly OnlineEdition[] = ['base', 'mecenat', 'glory', 'tokyo'];
const isOnlineEdition = (value: unknown): value is OnlineEdition => ONLINE_EDITIONS.includes(value as OnlineEdition);
import type { CPUConfig } from './App';
import {
    loadOrCreateGuestSessionTokenForRoom,
    persistGuestSessionTokenForRoom,
    resolveGuestAssignment,
} from './p2pSession';
import { soundManager } from './SoundManager';
import { Desk, Sheet, useOverlayBack } from './Desk';
import { Meeple, Robot, seatColor } from './phone/PhoneIcons';
import { IconCheck, IconClipboard, IconLink } from './components/Icons';
import './online.css';

// ============================================================
// 定数・プロトコル型
// ============================================================
const HOST_NAME_STORAGE_KEY = 'ne-host-player-name';
const GUEST_NAME_STORAGE_KEY = 'ne-guest-player-name';
const GUEST_TAB_STORAGE_KEY = 'ne-guest-tab-token';
const ROOM_ID_PREFIX = 'NE-';
const ROOM_ID_LENGTH = 4;
const ROOM_ID_ALPHABET = '0123456789';
const CONNECT_TIMEOUT_MS = 15000;
const MAX_ID_RETRIES = 5;

const iceConfig = {
    config: {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            {
                urls: 'turn:openrelay.metered.ca:80',
                username: 'openrelayproject',
                credential: 'openrelayproject',
            },
            {
                urls: 'turn:openrelay.metered.ca:443',
                username: 'openrelayproject',
                credential: 'openrelayproject',
            },
        ],
    },
};

type LobbyPlayerInfo = {
    pid: string;
    name: string;
    autoPlay?: boolean;
};

type LobbySnapshotPlayer = {
    pid: string;
    name: string;
    connected: boolean;
    autoPlay?: boolean;
    /** 空席を CPU で埋める席 */
    cpu?: boolean;
};

type LobbySnapshot = {
    roomCode: string;
    numPlayers: number;
    version: OnlineEdition;
    hostName: string;
    hostAutoPlay: boolean;
    players: Record<string, LobbySnapshotPlayer>;
};

type SeatView = {
    pid: number;
    name: string;
    occupied: boolean;
    connected: boolean;
    isHost: boolean;
    isSelf: boolean;
    autoPlay: boolean;
    isCpu?: boolean;
};

type SeatPosition = 'top' | 'left' | 'right' | 'bottom';

type OnlineView = 'entry' | 'host' | 'guest';

const VERSION_META: Record<OnlineEdition, {
    name: string;
    ja: string;
    deck: string;
    left: string;
    right: string;
}> = {
    base: {
        name: 'Basic',
        ja: '無印',
        deck: 'cards/paper_png/common/progress_back.png',
        left: 'cards/paper_png/quarry.png',
        right: 'cards/paper_png/carpenter.png',
    },
    mecenat: {
        name: 'Mécénat',
        ja: 'メセナ',
        deck: 'cards/paper_png/common/mecenat_back.png',
        left: 'cards/paper_png/mecenat/cathedral.png',
        right: 'cards/paper_png/mecenat/museum.png',
    },
    glory: {
        name: 'Glory',
        ja: 'グローリー',
        deck: 'cards/paper_png/common/glory_back.png',
        left: 'cards/paper_png/glory/steam_factory.png',
        right: 'cards/paper_png/glory/art_museum.png',
    },
    tokyo: {
        name: 'Tokyo',
        ja: 'トウキョウ',
        deck: 'cards/tokyo/tokyo_back.png',
        left: 'cards/tokyo/shinjuku_station.png',
        right: 'cards/tokyo/skytree.png',
    },
};

const DIFFICULTY_LABELS: Record<AIDifficulty, string> = {
    random: '標準',
    heuristic: '上級',
    strategic: '戦略',
};

// ============================================================
// ヘルパー関数
// ============================================================
/** CPU 席の名前（席の番号で呼ぶ） */
function cpuSeatName(pid: string | number): string {
    return `CPU ${Number(pid) + 1}`;
}

function defaultPlayerName(playerId: string | number): string {
    return `P${Number(playerId) + 1}`;
}

function normalizePlayerName(name: string, fallback: string): string {
    const trimmed = name.trim();
    return trimmed || fallback;
}

function loadStoredOnlineName(): string {
    try {
        return localStorage.getItem(HOST_NAME_STORAGE_KEY)
            || localStorage.getItem(GUEST_NAME_STORAGE_KEY)
            || '';
    } catch {
        return '';
    }
}

function saveStoredOnlineName(name: string): void {
    try {
        localStorage.setItem(HOST_NAME_STORAGE_KEY, name);
        localStorage.setItem(GUEST_NAME_STORAGE_KEY, name);
    } catch {
        // ストレージが使えない環境ではメモリ上のみで保持する
    }
}

function generateGuestSessionToken(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadOrCreateSessionStoredValue(storageKey: string, createValue: () => string): string {
    try {
        const existing = sessionStorage.getItem(storageKey);
        if (existing) return existing;
        const created = createValue();
        sessionStorage.setItem(storageKey, created);
        return created;
    } catch {
        return createValue();
    }
}

function generateRoomToken(): string {
    let token = '';
    for (let i = 0; i < ROOM_ID_LENGTH; i++) {
        token += ROOM_ID_ALPHABET[Math.floor(Math.random() * ROOM_ID_ALPHABET.length)];
    }
    return token;
}

function toInternalRoomId(token: string): string {
    return `${ROOM_ID_PREFIX}${token}`;
}

function extractRoomToken(value: string): string {
    const normalized = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (normalized.startsWith('NE')) {
        return normalized.slice(2, 2 + ROOM_ID_LENGTH);
    }
    return normalized.replace(/\D/g, '').slice(0, ROOM_ID_LENGTH);
}

function sanitizeRoomId(value: string): string {
    return extractRoomToken(value);
}

function readInvitedRoomCode(): string {
    if (typeof window === 'undefined') return '';
    try {
        const raw = new URLSearchParams(window.location.search).get('room') ?? '';
        return sanitizeRoomId(raw);
    } catch {
        return '';
    }
}

function buildInviteUrl(roomCode: string): string {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomCode);
    url.hash = '';
    return url.toString();
}

async function copyText(text: string): Promise<boolean> {
    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // 下のフォールバックへ進む
    }
    try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        return ok;
    } catch {
        return false;
    }
}

function buildPlayerNames(
    numPlayers: number,
    hostName: string,
    guests: Record<string, LobbyPlayerInfo>,
): Record<string, string> {
    const playerNames: Record<string, string> = {
        '0': normalizePlayerName(hostName, defaultPlayerName(0)),
    };
    for (let i = 1; i < numPlayers; i++) {
        const pid = String(i);
        playerNames[pid] = normalizePlayerName(guests[pid]?.name ?? '', defaultPlayerName(pid));
    }
    return playerNames;
}

function getResolvedPlayerName(
    playerNames: Record<string, string> | undefined,
    playerId: string | number,
): string {
    return normalizePlayerName(playerNames?.[String(playerId)] ?? '', defaultPlayerName(playerId));
}

function describePeerError(err: { type?: string } | null | undefined): string {
    switch (err?.type) {
        case 'peer-unavailable':
            return 'ルームが見つかりません。4桁の番号を確かめてください。';
        case 'network':
        case 'server-error':
        case 'socket-error':
        case 'socket-closed':
        case 'disconnected':
            return '通信サーバーと接続できませんでした。通信環境を確かめて再試行してください。';
        case 'browser-incompatible':
        case 'webrtc':
            return 'このブラウザはオンライン対戦に対応していません。';
        case 'unavailable-id':
            return 'ルーム番号を取得できませんでした。もう一度お試しください。';
        default:
            return err?.type ? `接続エラーが発生しました（${err.type}）` : '接続エラーが発生しました。';
    }
}

function seatLayoutOrder(numPlayers: number): SeatPosition[] {
    if (numPlayers <= 2) return ['bottom', 'top'];
    if (numPlayers === 3) return ['bottom', 'left', 'right'];
    return ['bottom', 'left', 'top', 'right'];
}

function assetUrl(path: string): string {
    return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

// ============================================================
// スタート通知オーバーレイ（紙の質感）
// ============================================================
function StartNotification({
    playerId,
    playerName,
    startPlayerName,
    onDismiss,
}: {
    playerId: string | number;
    playerName: string;
    startPlayerName: string;
    onDismiss: () => void;
}) {
    // 盤面の更新で親が描き直されるたびに onDismiss は作り直される。タイマーを数え直さないよう、最新の関数は ref で持つ
    const dismissRef = useRef(onDismiss);
    dismissRef.current = onDismiss;
    useEffect(() => {
        const timer = window.setTimeout(() => dismissRef.current(), 3000);
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') dismissRef.current();
        };
        window.addEventListener('keydown', onKey);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener('keydown', onKey);
        };
    }, []);

    return (
        <div className="onl-start-overlay" onClick={onDismiss} role="dialog" aria-modal="true" aria-label="ゲーム開始">
            <div className="onl-start-card">
                <Meeple color={seatColor(playerId)} size={36} />
                <h2>ゲーム開始！</h2>
                <p className="onl-start-self">あなたは {playerName} です</p>
                <p className="onl-start-first">{startPlayerName} からスタートします</p>
                <p className="onl-start-note">タップまたは3秒後に閉じます</p>
            </div>
        </div>
    );
}

// ============================================================
// 中央の卓・カードと四方の既存駒席
// ============================================================
function LobbyTable({
    numPlayers,
    version,
    seats,
    myPid,
}: {
    numPlayers: number;
    version: OnlineEdition;
    seats: SeatView[];
    myPid: number;
}) {
    const positions = seatLayoutOrder(numPlayers);
    const orderedSeats = positions.map((pos, offset) => {
        const targetPid = (myPid + offset) % numPlayers;
        const found = seats.find(seat => seat.pid === targetPid) ?? {
            pid: targetPid,
            name: defaultPlayerName(targetPid),
            occupied: false,
            connected: false,
            isHost: targetPid === 0,
            isSelf: targetPid === myPid,
            autoPlay: false,
        };
        return { pos, seat: found };
    });

    const connectedCount = seats.filter(seat => seat.occupied && seat.connected).length;
    const meta = VERSION_META[version];

    const seatSubLabel = (seat: SeatView): { dot: 'is-live' | 'is-wait' | 'is-off' | ''; text: string } => {
        if (!seat.occupied) return { dot: '', text: '空席' };
        if (seat.isCpu) return { dot: 'is-live', text: 'CPU' };
        if (!seat.connected) return { dot: 'is-off', text: '切断中' };
        if (seat.isHost && seat.isSelf) return { dot: 'is-live', text: 'ホスト · あなた' };
        if (seat.isHost) return { dot: 'is-live', text: 'ホスト' };
        if (seat.isSelf) return { dot: 'is-live', text: 'あなた' };
        return { dot: 'is-live', text: '接続済' };
    };

    return (
        <section className="onl-arena" data-players={numPlayers} aria-label="対戦テーブルと座席">
            <div className="onl-table">
                <div className="onl-table-cards" aria-hidden="true">
                    <img
                        className="onl-table-card is-left"
                        src={assetUrl(meta.left)}
                        alt=""
                        draggable={false}
                        decoding="async"
                    />
                    <img
                        className="onl-table-card is-right"
                        src={assetUrl(meta.right)}
                        alt=""
                        draggable={false}
                        decoding="async"
                    />
                    <img
                        className="onl-table-card is-center"
                        src={assetUrl(meta.deck)}
                        alt=""
                        draggable={false}
                        decoding="async"
                    />
                </div>
                <div className="onl-table-meta">
                    {meta.name}
                    <span>{connectedCount} / {numPlayers}人</span>
                </div>
            </div>

            {orderedSeats.map(({ pos, seat }) => {
                const sub = seatSubLabel(seat);
                const stateClass = !seat.occupied
                    ? 'is-empty'
                    : !seat.connected
                    ? 'is-disconnected'
                    : seat.isSelf
                    ? 'is-self'
                    : seat.isCpu
                    ? 'is-cpu'
                    : '';
                return (
                    <div
                        key={seat.pid}
                        className={`onl-seat onl-seat-${pos} ${stateClass}`.trim()}
                        aria-label={`P${seat.pid + 1} ${seat.occupied ? seat.name : '空席'} ${sub.text}`}
                    >
                        <div className="onl-piece-spot">
                            <Meeple
                                color={seatColor(seat.pid)}
                                size={26}
                                dim={!seat.occupied || !seat.connected}
                            />
                            {seat.occupied && (seat.autoPlay || seat.isCpu) && (
                                <span className="onl-seat-cpu-badge" title="CPU代行オン" aria-label="CPU代行">
                                    <Robot size={12} />
                                </span>
                            )}
                        </div>
                        <span className="onl-seat-name">
                            {seat.occupied ? seat.name : `P${seat.pid + 1}`}
                        </span>
                        <span className="onl-seat-sub">
                            {sub.dot && <span className={`onl-dot ${sub.dot}`} aria-hidden="true" />}
                            {sub.text}
                        </span>
                    </div>
                );
            })}
        </section>
    );
}

// ============================================================
// ホストロビー（P2P・セッション再接続維持）
// ============================================================
function HostView({
    playerName,
    onPlayerNameChange,
    onLeave,
}: {
    playerName: string;
    onPlayerNameChange: (name: string) => void;
    onLeave: () => void;
}) {
    const [peerID, setPeerID] = useState<string>('');
    const [status, setStatus] = useState('ルームを準備中…');
    const [peerError, setPeerError] = useState<string | null>(null);
    const [numPlayers, setNumPlayers] = useState<number>(2);
    const [version, setVersion] = useState<OnlineEdition>('base');
    const [autoPlay, setAutoPlay] = useState(false);
    const [difficulty, setDifficulty] = useState<AIDifficulty>('heuristic');
    // 人がそろわない席を CPU で埋める（CPU はホストの端末の中で、その席の見え方だけで打つ）
    const [fillCpu, setFillCpu] = useState(false);
    const fillCpuRef = useRef(fillCpu);
    fillCpuRef.current = fillCpu;
    const cpuSeatsRef = useRef<string[]>([]);
    const cpuStopsRef = useRef<Array<() => void>>([]);
    const [showSettingsSheet, setShowSettingsSheet] = useState(false);
    const [copiedKind, setCopiedKind] = useState<'code' | 'link' | null>(null);

    const [connectedPlayers, setConnectedPlayers] = useState<Record<string, LobbyPlayerInfo>>({});
    const [disconnectedPlayers, setDisconnectedPlayers] = useState<Record<string, LobbyPlayerInfo>>({});
    const [gameStarted, setGameStarted] = useState(false);
    const [hostState, setHostState] = useState<{ G: GameState; ctx: Ctx } | null>(null);
    const [showStartNotification, setShowStartNotification] = useState(false);
    const [hostRoomToken, setHostRoomToken] = useState(() => generateRoomToken());
    const [peerSeed, setPeerSeed] = useState(0);

    const peerRef = useRef<Peer | null>(null);
    const connectionsRef = useRef<Map<string, DataConnection>>(new Map());
    const activeTabTokensRef = useRef<Map<string, string>>(new Map());
    const sessionRegistryRef = useRef<Map<string, LobbyPlayerInfo>>(new Map());
    const clientsRef = useRef<any[]>([]);
    const numPlayersRef = useRef(numPlayers);
    const versionRef = useRef(version);
    const gameStartedRef = useRef(gameStarted);
    const hostStateRef = useRef(hostState);
    const hostNameRef = useRef(playerName);
    const autoPlayRef = useRef(autoPlay);
    const peerIDRef = useRef(peerID);
    const connectedPlayersRef = useRef(connectedPlayers);
    const idRetryCountRef = useRef(0);
    const copyTimerRef = useRef<number | null>(null);

    numPlayersRef.current = numPlayers;
    versionRef.current = version;
    gameStartedRef.current = gameStarted;
    hostStateRef.current = hostState;
    hostNameRef.current = playerName;
    autoPlayRef.current = autoPlay;
    peerIDRef.current = peerID;
    connectedPlayersRef.current = connectedPlayers;

    const buildLobbySnapshot = useCallback((
        connectedMap: Record<string, LobbyPlayerInfo>,
        disconnectedMap: Record<string, LobbyPlayerInfo>,
    ): LobbySnapshot => {
        const players: Record<string, LobbySnapshotPlayer> = {};
        for (let i = 1; i < numPlayersRef.current; i++) {
            const pid = String(i);
            const live = connectedMap[pid];
            if (live) {
                players[pid] = { pid, name: live.name, connected: true, autoPlay: live.autoPlay };
            } else if (disconnectedMap[pid]) {
                players[pid] = { pid, name: disconnectedMap[pid].name, connected: false };
            } else if (fillCpuRef.current || cpuSeatsRef.current.includes(pid)) {
                players[pid] = { pid, name: cpuSeatName(pid), connected: true, cpu: true };
            }
        }
        return {
            roomCode: peerIDRef.current || hostRoomToken,
            numPlayers: numPlayersRef.current,
            version: versionRef.current,
            hostName: normalizePlayerName(hostNameRef.current, defaultPlayerName(0)),
            hostAutoPlay: autoPlayRef.current,
            players,
        };
    }, [hostRoomToken]);

    const broadcastLobby = useCallback((snapshot: LobbySnapshot) => {
        for (const conn of connectionsRef.current.values()) {
            if (conn.open) {
                try {
                    conn.send({ type: 'lobby', ...snapshot });
                } catch {
                    // 送信失敗時は次回の同期または切断ハンドラに任せる
                }
            }
        }
    }, []);

    // ロビー設定や参加メンバーが変わったら全員へ同期
    useEffect(() => {
        if (gameStarted) return;
        broadcastLobby(buildLobbySnapshot(connectedPlayers, disconnectedPlayers));
    }, [broadcastLobby, buildLobbySnapshot, connectedPlayers, disconnectedPlayers, gameStarted, numPlayers, version, playerName, autoPlay, peerID, fillCpu]);

    // PeerJS 初期化・ゲスト接続受付・再接続管理
    useEffect(() => {
        let disposed = false;
        setPeerError(null);
        setPeerID('');
        setStatus(peerSeed === 0 ? 'ルームを作成中…' : 'ルーム番号を再取得中…');

        const peer = new Peer(toInternalRoomId(hostRoomToken), iceConfig);
        peerRef.current = peer;

        peer.on('open', (id) => {
            if (disposed) return;
            idRetryCountRef.current = 0;
            setPeerID(extractRoomToken(id));
            setPeerError(null);
            setStatus('参加待ち');
        });

        peer.on('disconnected', () => {
            if (disposed || peer.destroyed) return;
            setStatus('サーバーに再接続中…');
            try {
                peer.reconnect();
            } catch {
                // peer.on('error') 側で捕捉する
            }
        });

        peer.on('error', (err) => {
            if (disposed) return;
            if (err.type === 'unavailable-id' && idRetryCountRef.current < MAX_ID_RETRIES) {
                idRetryCountRef.current += 1;
                setHostRoomToken(generateRoomToken());
                setPeerSeed(seed => seed + 1);
                return;
            }
            setPeerError(describePeerError(err));
            setStatus('接続エラー');
        });

        peer.on('connection', (conn) => {
            let assignedPid: string | null = null;
            let assignedSessionToken = '';
            let iceDisconnectTimer: number | null = null;

            const clearIceDisconnectTimer = () => {
                if (iceDisconnectTimer !== null) {
                    window.clearTimeout(iceDisconnectTimer);
                    iceDisconnectTimer = null;
                }
            };

            const handleGuestDisconnect = () => {
                clearIceDisconnectTimer();
                if (disposed || !assignedPid) return;
                if (connectionsRef.current.get(assignedPid) === conn) {
                    const pid = assignedPid;
                    const leaving = connectedPlayersRef.current[pid];
                    connectionsRef.current.delete(pid);
                    if (!gameStartedRef.current) sessionRegistryRef.current.delete(assignedSessionToken);
                    activeTabTokensRef.current.delete(pid);
                    setConnectedPlayers(prev => {
                        const next = { ...prev };
                        delete next[pid];
                        return next;
                    });
                    if (gameStartedRef.current && leaving) {
                        setDisconnectedPlayers(prev => ({ ...prev, [pid]: leaving }));
                    }
                }
            };

            const assignGuest = (sessionToken: string, tabToken: string, guestName: string, guestAutoPlay?: boolean) => {

                const assignment = resolveGuestAssignment({
                    requestedSessionToken: sessionToken,
                    tabToken,
                    currentConnection: conn,
                    sessionRegistry: sessionRegistryRef.current,
                    connections: connectionsRef.current,
                    numPlayers: numPlayersRef.current,
                    gameStarted: gameStartedRef.current,
                    createSessionToken: generateGuestSessionToken,
                    cpuPids: cpuSeatsRef.current,
                });
                const pid = assignment.pid;

                if (!pid) {
                    const reason = gameStartedRef.current ? '対局はすでに始まっています' : 'ロビーが満員です';
                    conn.send({ type: 'rejected', reason });
                    conn.close();
                    return null;
                }

                if (assignment.replacedConnection) {
                    try {
                        assignment.replacedConnection.close();
                    } catch {
                        // 古い接続のクローズ失敗は無視して再接続を続行する
                    }
                }

                assignedPid = pid;
                assignedSessionToken = assignment.sessionToken;
                const info: LobbyPlayerInfo = {
                    pid,
                    name: normalizePlayerName(guestName, defaultPlayerName(pid)),
                    autoPlay: Boolean(guestAutoPlay),
                };
                sessionRegistryRef.current.set(assignment.sessionToken, info);
                connectionsRef.current.set(pid, conn);
                activeTabTokensRef.current.set(pid, assignment.tabToken);
                setConnectedPlayers(prev => ({ ...prev, [pid]: info }));
                setDisconnectedPlayers(prev => {
                    if (!prev[pid]) return prev;
                    const next = { ...prev };
                    delete next[pid];
                    return next;
                });

                conn.send({
                    type: 'assigned',
                    playerID: pid,
                    sessionToken: assignment.sessionToken,
                    tabToken: assignment.tabToken,
                });

                if (gameStartedRef.current) {
                    const reconnectClient = clientsRef.current[parseInt(pid, 10)];
                    const reconnectState = reconnectClient?.getState?.() ?? null;
                    const fallbackState = hostStateRef.current;
                    const currentState = reconnectState ?? fallbackState;
                    const currentVersion = currentState?.G.version ?? versionRef.current;
                    const currentPlayerNames = currentState?.G.playerNames
                        ?? buildPlayerNames(
                            numPlayersRef.current,
                            hostNameRef.current,
                            Object.fromEntries(
                                Array.from(sessionRegistryRef.current.values()).map((entry): [string, LobbyPlayerInfo] => [entry.pid, entry]),
                            ),
                        );
                    conn.send({
                        type: 'gameStart',
                        numPlayers: numPlayersRef.current,
                        version: currentVersion,
                        playerNames: currentPlayerNames,
                    });
                    if (currentState) {
                        conn.send({ type: 'state', G: currentState.G, ctx: currentState.ctx });
                    }
                }

                return pid;
            };

            conn.on('open', () => {
                if (!disposed && !gameStartedRef.current) {
                    setStatus('参加待ち');
                }
            });

            conn.on('data', (data: any) => {
                if (assignedPid && connectionsRef.current.get(assignedPid) !== conn) return;
                if (!data || typeof data !== 'object') return;
                if (data.type === 'hello') {
                    const nextName = String(data.name ?? '');
                    const nextAutoPlay = typeof data.autoPlay === 'boolean' ? data.autoPlay : undefined;
                    if (!assignedPid) {
                        assignGuest(String(data.sessionToken ?? ''), String(data.tabToken ?? ''), nextName, nextAutoPlay);
                        return;
                    }
                    const info: LobbyPlayerInfo = {
                        pid: assignedPid,
                        name: normalizePlayerName(nextName, defaultPlayerName(assignedPid)),
                        autoPlay: nextAutoPlay,
                    };
                    if (assignedSessionToken) {
                        sessionRegistryRef.current.set(assignedSessionToken, info);
                    }
                    setConnectedPlayers(prev => ({ ...prev, [assignedPid!]: info }));
                    return;
                }

                if (!assignedPid) return;
                if (data.type === 'leave') {
                    handleGuestDisconnect();
                    try { conn.close(); } catch { /* ignore */ }
                    return;
                }
                if (data.type === 'move') {
                    if (data.playerID !== undefined && String(data.playerID) !== assignedPid) {
                        return;
                    }
                    const client = clientsRef.current[parseInt(assignedPid, 10)];
                    if (client?.moves[data.name]) {
                        client.moves[data.name](...(data.args || []));
                    }
                }
            });

            conn.on('close', handleGuestDisconnect);

            conn.on('error', () => {
                handleGuestDisconnect();
            });

            conn.on('iceStateChanged', (state) => {
                if (disposed) {
                    clearIceDisconnectTimer();
                    return;
                }
                if (state === 'connected' || state === 'completed') {
                    clearIceDisconnectTimer();
                } else if (state === 'failed' || state === 'closed') {
                    handleGuestDisconnect();
                    try { conn.close(); } catch { /* ignore */ }
                } else if (state === 'disconnected') {
                    clearIceDisconnectTimer();
                    iceDisconnectTimer = window.setTimeout(() => {
                        iceDisconnectTimer = null;
                        handleGuestDisconnect();
                        try { conn.close(); } catch { /* ignore */ }
                    }, 3000);
                }
            });
        });

        return () => {
            disposed = true;
            for (const conn of connectionsRef.current.values()) {
                try { conn.close(); } catch { /* ignore */ }
            }
            connectionsRef.current.clear();
            activeTabTokensRef.current.clear();
            for (const client of clientsRef.current) {
                try { client?.stop?.(); } catch { /* ignore */ }
            }
            clientsRef.current = [];
            if (peerRef.current === peer) peerRef.current = null;
            peer.destroy();
        };
    }, [hostRoomToken, peerSeed]);

    useEffect(() => () => {
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    }, []);

    const startGame = useCallback(() => {
        const connections = connectionsRef.current;
        if (gameStartedRef.current) return;
        // 人がいない席は CPU にする（「空席を CPU で埋める」がオフなら全員そろうまで始めない）
        const cpuSeats: string[] = [];
        for (let i = 1; i < numPlayers; i++) {
            if (!connections.get(String(i))?.open) cpuSeats.push(String(i));
        }
        if (cpuSeats.length > 0 && !fillCpu) return;
        for (const [token, info] of sessionRegistryRef.current) {
            if (!connections.has(info.pid)) sessionRegistryRef.current.delete(token);
        }
        soundManager.playSFX('click');
        const playerNames = buildPlayerNames(numPlayers, playerName, connectedPlayers);
        for (const pid of cpuSeats) playerNames[pid] = cpuSeatName(pid);
        cpuSeatsRef.current = cpuSeats;
        // トウキョウは別のゲーム定義（src/modes/tokyo）。配りの種はホストだけが持ち、席には渡さない
        const gameWithVersion: any = version === 'tokyo'
            ? createTokyoGame(crypto.getRandomValues(new Uint32Array(1))[0], playerNames, { isOnline: true })
            : {
                ...NationalEconomy,
                setup: (ctx: any) => NationalEconomy.setup!(ctx, { version, isOnline: true, playerNames }),
            };

        const localMP = Local();
        const clients: any[] = [];

        for (let i = 0; i < numPlayers; i++) {
            const client = BGClient({
                game: gameWithVersion,
                numPlayers,
                playerID: String(i),
                multiplayer: localMP,
                debug: false,
            });
            client.start();
            clients.push(client);
        }

        clientsRef.current = clients;

        for (let i = 0; i < numPlayers; i++) {
            clients[i].subscribe((state: any) => {
                if (!state) return;
                if (i === 0) {
                    setHostState({ G: state.G, ctx: state.ctx });
                }
                const conn = connectionsRef.current.get(String(i));
                if (conn && conn.open) {
                    conn.send({ type: 'state', G: state.G, ctx: state.ctx });
                }
            });
        }

        for (const [, conn] of connectionsRef.current) {
            if (conn.open) {
                conn.send({ type: 'gameStart', numPlayers, version, playerNames });
            }
        }

        // CPU 席を動かし始める（労働者を置く手は人が目で追える間をあける）
        const profile = getSpeedProfile(soundManager.getSettings().animSpeed);
        const pace = { mainMs: Math.max(450, getCpuPaceMs(profile, 'normal')), subMs: getCpuPaceMs(profile, 'submove') };
        cpuStopsRef.current.forEach(stop => stop());
        cpuStopsRef.current = cpuSeats.map(pid => startCpuSeat(clients[Number(pid)], pid, difficulty, pace));

        soundManager.playBGM();
        setDisconnectedPlayers({});
        setGameStarted(true);
        setShowStartNotification(true);
    }, [connectedPlayers, numPlayers, playerName, version, fillCpu, difficulty]);

    // ルームを離れたら CPU 席を止める
    useEffect(() => () => {
        cpuStopsRef.current.forEach(stop => stop());
        cpuStopsRef.current = [];
    }, []);

    const hostMoves = useMemo(() => {
        if (!gameStarted || !clientsRef.current[0]) return {};
        return new Proxy({}, {
            get: (_target, name: string) => {
                return (...args: any[]) => {
                    const client = clientsRef.current[0];
                    if (client?.moves[name]) client.moves[name](...args);
                };
            },
        });
    }, [gameStarted]);

    const markCopied = useCallback((kind: 'code' | 'link') => {
        setCopiedKind(kind);
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopiedKind(null), 2000);
    }, []);

    const handleCopyCode = useCallback(async () => {
        if (!peerID) return;
        soundManager.playSFX('click');
        if (await copyText(peerID)) markCopied('code');
    }, [markCopied, peerID]);

    const handleCopyInviteLink = useCallback(async () => {
        if (!peerID) return;
        soundManager.playSFX('click');
        if (await copyText(buildInviteUrl(peerID))) markCopied('link');
    }, [markCopied, peerID]);

    const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    const handleShare = useCallback(async () => {
        if (!peerID) return;
        soundManager.playSFX('click');
        const inviteUrl = buildInviteUrl(peerID);
        if (canNativeShare) {
            try {
                await navigator.share({
                    title: 'ナショナルエコノミー オンライン対戦',
                    text: `ルーム番号 ${peerID} で一緒に遊ぼう`,
                    url: inviteUrl,
                });
                return;
            } catch (err: any) {
                if (err?.name === 'AbortError') return;
            }
        }
        if (await copyText(inviteUrl)) markCopied('link');
    }, [canNativeShare, markCopied, peerID]);

    const handleRetryPeer = useCallback(() => {
        soundManager.playSFX('click');
        idRetryCountRef.current = 0;
        setHostRoomToken(generateRoomToken());
        setPeerSeed(seed => seed + 1);
    }, []);

    // 対戦中画面
    if (gameStarted && hostState) {
        const cpuConf: CPUConfig | undefined = autoPlay
            ? { enabled: true, cpuPlayers: ['0'], difficulty, moveDelay: 0 }
            : undefined;
        const missingNames = Object.values(disconnectedPlayers).map(p => p.name);
        return (
            <>
                {showStartNotification && (
                    <StartNotification
                        playerId="0"
                        playerName={getResolvedPlayerName(hostState.G.playerNames, '0')}
                        startPlayerName={getResolvedPlayerName(hostState.G.playerNames, hostState.G.startPlayer)}
                        onDismiss={() => setShowStartNotification(false)}
                    />
                )}
                {missingNames.length > 0 && (
                    <div className="onl-game-banner" role="status" aria-live="polite">
                        {missingNames.join('・')} の接続が切れました（再接続待ち）
                    </div>
                )}
                <Board
                    {...{
                        G: hostState.G,
                        ctx: hostState.ctx,
                        moves: hostMoves,
                        playerID: '0',
                        cpuConfig: cpuConf,
                        onExit: onLeave,
                        exitLabel: 'オンライン対戦へ',
                    } as any}
                />
            </>
        );
    }

    const guestSeats = Object.keys(connectedPlayers).map(Number);
    const minimumSize = Math.max(2, ...guestSeats.map(pid => pid + 1));
    const connectedGuestCount = guestSeats.filter(pid => pid >= 1 && pid < numPlayers).length;
    const humanSlots = connectedGuestCount + 1;
    const missingCount = Math.max(0, numPlayers - humanSlots);
    const canStart = Boolean(peerID) && !peerError && (humanSlots >= numPlayers || fillCpu);
    const hostDisplayName = normalizePlayerName(playerName, defaultPlayerName(0));

    const handleSetNumPlayers = (nextNum: number) => {
        soundManager.playSFX('click');
        const clamped = Math.max(nextNum, minimumSize);
        setNumPlayers(clamped);
        // ロビーで人数を縮めたときは範囲外の旧予約を整理する
        for (const [token, info] of sessionRegistryRef.current.entries()) {
            if (Number(info.pid) >= clamped && !connectionsRef.current.has(info.pid)) {
                sessionRegistryRef.current.delete(token);
            }
        }
    };

    const seats: SeatView[] = Array.from({ length: numPlayers }, (_, idx) => {
        if (idx === 0) {
            return {
                pid: 0,
                name: hostDisplayName,
                occupied: true,
                connected: !peerError,
                isHost: true,
                isSelf: true,
                autoPlay,
            };
        }
        const pid = String(idx);
        const guest = connectedPlayers[pid];
        const isCpu = !guest && fillCpu;
        return {
            pid: idx,
            name: guest ? guest.name : isCpu ? cpuSeatName(pid) : defaultPlayerName(idx),
            occupied: Boolean(guest) || isCpu,
            connected: Boolean(guest) || isCpu,
            isHost: false,
            isSelf: false,
            autoPlay: Boolean(guest?.autoPlay),
            isCpu,
        };
    });

    const statusDotClass = peerError ? 'is-off' : peerID ? 'is-live' : 'is-wait';

    return (
        <Desk title="ルーム（ホスト）" onBack={onLeave}>
            <div className="onl-stack">
                <div className="onl-room-bar">
                    <div className="onl-room-top">
                        <div className="onl-room-id-group">
                            <span className="onl-room-label">ルーム番号</span>
                            <button
                                type="button"
                                className="onl-room-code-btn"
                                onClick={handleCopyCode}
                                disabled={!peerID}
                                aria-label={peerID ? `ルーム番号 ${peerID} をコピー` : 'ルーム番号を準備中'}
                            >
                                <span className="onl-room-code">{peerID || '----'}</span>
                            </button>
                        </div>
                        <span className="onl-status-pill" aria-live="polite">
                            <span className={`onl-dot ${statusDotClass}`} aria-hidden="true" />
                            {canStart && status === '参加待ち' ? (missingCount > 0 ? 'CPUを入れて始められます' : '全員そろいました') : status}
                        </span>
                    </div>

                    {peerID && (
                        <div className="onl-share-row">
                            <button
                                type="button"
                                className={`onl-share-btn${copiedKind === 'code' ? ' is-done' : ''}`}
                                onClick={handleCopyCode}
                            >
                                {copiedKind === 'code' ? <IconCheck size={16} /> : <IconClipboard size={16} />}
                                {copiedKind === 'code' ? '番号コピー済' : '番号コピー'}
                            </button>
                            <button
                                type="button"
                                className={`onl-share-btn${copiedKind === 'link' ? ' is-done' : ''}`}
                                onClick={handleCopyInviteLink}
                            >
                                {copiedKind === 'link' ? <IconCheck size={16} /> : <IconLink size={16} />}
                                {copiedKind === 'link' ? 'リンクコピー済' : '招待リンク'}
                            </button>
                            {canNativeShare && (
                                <button type="button" className="onl-share-btn" onClick={handleShare}>
                                    共有
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {peerError && (
                    <div className="onl-alert" role="alert">
                        <span>{peerError}</span>
                        <div className="onl-alert-actions">
                            <button type="button" className="desk-secondary" onClick={handleRetryPeer}>
                                ルームを作り直す
                            </button>
                        </div>
                    </div>
                )}

                <LobbyTable numPlayers={numPlayers} version={version} seats={seats} myPid={0} />

                <div className="onl-rules">
                    <div className="desk-row">
                        <span className="onl-row-label">人数</span>
                        <div className="onl-seg" role="group" aria-label="プレイヤー数">
                            {[2, 3, 4].map(n => (
                                <button
                                    key={n}
                                    type="button"
                                    aria-pressed={numPlayers === n}
                                    disabled={n < minimumSize}
                                    onClick={() => handleSetNumPlayers(n)}
                                >
                                    {n}人
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="desk-row">
                        <span className="onl-row-label">
                            空席をCPUで埋める
                            <small>人がそろわなくても始められます</small>
                        </span>
                        <button
                            type="button"
                            className="onl-switch" aria-label="空席をCPUで埋める"
                            aria-pressed={fillCpu}
                            onClick={() => { soundManager.playSFX('click'); setFillCpu(prev => !prev); }}
                        >
                            {fillCpu ? 'オン' : 'オフ'}
                        </button>
                    </div>

                    <div className="desk-row">
                        <span className="onl-row-label">ルール</span>
                        <div className="onl-seg onl-seg-wide" role="group" aria-label="ゲームバージョン">
                            {ONLINE_EDITIONS.map(v => (
                                <button
                                    key={v}
                                    type="button"
                                    aria-pressed={version === v}
                                    onClick={() => { soundManager.playSFX('click'); setVersion(v); }}
                                >
                                    <span>{VERSION_META[v].name}</span>
                                    <small>{VERSION_META[v].ja}</small>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="desk-row">
                        <span className="onl-row-label">
                            自動CPU（自分）
                            <small>自分の手番をCPUが代行</small>
                        </span>
                        <button
                            type="button"
                            className="onl-switch" aria-label="自分の手番をCPUに任せる"
                            aria-pressed={autoPlay}
                            onClick={() => { soundManager.playSFX('click'); setAutoPlay(prev => !prev); }}
                        >
                            {autoPlay ? 'オン' : 'オフ'}
                        </button>
                    </div>

                    <button
                        type="button"
                        className="desk-row onl-row-btn"
                        onClick={() => { soundManager.playSFX('click'); setShowSettingsSheet(true); }}
                    >
                        <span className="onl-row-label">名前・CPU詳細</span>
                        <span className="onl-row-value">
                            {hostDisplayName}{autoPlay || fillCpu ? ` · CPU ${DIFFICULTY_LABELS[difficulty]}` : ''} ›
                        </span>
                    </button>
                </div>

                <div className="onl-footer">
                    <button
                        type="button"
                        className="desk-primary"
                        disabled={!canStart}
                        onClick={startGame}
                    >
                        {!peerID && !peerError
                            ? 'ルームを準備中…'
                            : canStart
                            ? (missingCount > 0 ? `ゲーム開始（CPU ${missingCount}人）` : 'ゲーム開始')
                            : `あと${missingCount}人の参加を待機中…`}
                    </button>
                </div>
            </div>

            {showSettingsSheet && (
                <Sheet title="ルーム詳細設定" onClose={() => setShowSettingsSheet(false)}>
                    <div className="onl-sheet-group">
                        <label className="onl-field">
                            <span className="desk-section">あなたの名前</span>
                            <div className="onl-name-wrap">
                                <Meeple color={seatColor(0)} size={18} />
                                <input
                                    type="text"
                                    className="onl-name-input"
                                    value={playerName}
                                    onChange={e => onPlayerNameChange(e.target.value)}
                                    placeholder="P1"
                                    maxLength={20}
                                />
                            </div>
                        </label>
                    </div>

                    <div className="onl-sheet-group">
                        <div className="desk-row onl-sheet-row">
                            <span className="onl-row-label">ホスト自動プレイ（CPU代行）</span>
                            <button
                                type="button"
                                className="onl-switch" aria-label="自分の手番をCPUに任せる"
                                aria-pressed={autoPlay}
                                onClick={() => { soundManager.playSFX('click'); setAutoPlay(prev => !prev); }}
                            >
                                {autoPlay ? 'オン' : 'オフ'}
                            </button>
                        </div>

                        {(autoPlay || fillCpu) && (
                            <>
                                <span className="desk-section onl-sheet-subhead">CPUの強さ</span>
                                <div className="onl-seg" role="group" aria-label="CPUの強さ">
                                    {(['random', 'heuristic', 'strategic'] as const).map(level => (
                                        <button
                                            key={level}
                                            type="button"
                                            aria-pressed={difficulty === level}
                                            onClick={() => { soundManager.playSFX('click'); setDifficulty(level); }}
                                        >
                                            {DIFFICULTY_LABELS[level]}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                </Sheet>
            )}
        </Desk>
    );
}

// ============================================================
// ゲストロビー（P2P・招待参加・セッション再接続維持）
// ============================================================
function GuestView({
    roomCode,
    playerName,
    onLeaveToEntry,
}: {
    roomCode: string;
    playerName: string;
    onLeaveToEntry: (errorMessage?: string) => void;
}) {
    const [phase, setPhase] = useState<'connecting' | 'waiting' | 'disconnected' | 'playing'>('connecting');
    const [status, setStatus] = useState('ホストに接続中…');
    const [errorDetail, setErrorDetail] = useState<string | null>(null);
    const [tabToken] = useState(() => loadOrCreateSessionStoredValue(GUEST_TAB_STORAGE_KEY, generateGuestSessionToken));
    const [sessionToken, setSessionToken] = useState('');
    const [playerID, setPlayerID] = useState<string | null>(null);
    const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
    const [gameState, setGameState] = useState<{ G: GameState; ctx: Ctx } | null>(null);
    const [showStartNotification, setShowStartNotification] = useState(false);
    const [autoPlay, setAutoPlay] = useState(false);
    const [attempt, setAttempt] = useState(0);

    const peerRef = useRef<Peer | null>(null);
    const connRef = useRef<DataConnection | null>(null);
    const playerIDRef = useRef<string | null>(null);
    const sessionTokenRef = useRef('');
    const autoPlayRef = useRef(autoPlay);
    const playerNameRef = useRef(playerName);
    const leaveRef = useRef(onLeaveToEntry);
    const rejectedRef = useRef(false);

    playerIDRef.current = playerID;
    sessionTokenRef.current = sessionToken;
    autoPlayRef.current = autoPlay;
    playerNameRef.current = playerName;
    leaveRef.current = onLeaveToEntry;

    useEffect(() => {
        let disposed = false;
        let timeoutId: number | null = null;
        let iceDisconnectTimer: number | null = null;
        rejectedRef.current = false;

        const clearTimer = () => {
            if (timeoutId !== null) {
                window.clearTimeout(timeoutId);
                timeoutId = null;
            }
        };

        const clearIceDisconnectTimer = () => {
            if (iceDisconnectTimer !== null) {
                window.clearTimeout(iceDisconnectTimer);
                iceDisconnectTimer = null;
            }
        };

        const notifyLeaveAndClose = () => {
            clearIceDisconnectTimer();
            const activeConn = connRef.current;
            if (!activeConn) return;
            connRef.current = null;
            try {
                if (activeConn.open) activeConn.send({ type: 'leave' });
            } catch {
                // ignore
            }
            try { activeConn.close(); } catch { /* ignore */ }
        };

        window.addEventListener('pagehide', notifyLeaveAndClose);
        window.addEventListener('beforeunload', notifyLeaveAndClose);

        const failBeforeJoinOrDisconnect = (message: string) => {
            clearTimer();
            if (disposed || rejectedRef.current) return;
            if (playerIDRef.current === null) {
                leaveRef.current(message);
            } else {
                setErrorDetail(message);
                setStatus('接続が切れました');
                setPhase('disconnected');
            }
        };

        setPhase('connecting');
        setErrorDetail(null);
        setStatus(attempt === 0 ? 'ホストに接続中…' : 'ルームに再接続中…');

        const peer = new Peer(iceConfig);
        peerRef.current = peer;

        timeoutId = window.setTimeout(() => {
            if (disposed) return;
            if (connRef.current) {
                try { connRef.current.close(); } catch { /* ignore */ }
                connRef.current = null;
            }
            failBeforeJoinOrDisconnect('接続がタイムアウトしました。番号や通信環境を確かめてもう一度お試しください。');
        }, CONNECT_TIMEOUT_MS);

        peer.on('open', () => {
            if (disposed) return;
            const nextSessionToken = loadOrCreateGuestSessionTokenForRoom(roomCode, generateGuestSessionToken);
            setSessionToken(nextSessionToken);
            sessionTokenRef.current = nextSessionToken;

            const conn = peer.connect(toInternalRoomId(roomCode));
            connRef.current = conn;

            conn.on('open', () => {
                if (disposed || connRef.current !== conn) return;
                clearTimer();
                conn.send({
                    type: 'hello',
                    name: playerNameRef.current.trim(),
                    sessionToken: nextSessionToken,
                    tabToken,
                    autoPlay: autoPlayRef.current,
                });
                setStatus('座席を確認中…');
            });

            conn.on('data', (data: any) => {
                if (disposed || !data || typeof data !== 'object') return;
                switch (data.type) {
                    case 'rejected': {
                        clearTimer();
                        rejectedRef.current = true;
                        const reason = typeof data.reason === 'string' && data.reason ? data.reason : '接続を拒否されました';
                        try { conn.close(); } catch { /* ignore */ }
                        connRef.current = null;
                        leaveRef.current(reason);
                        break;
                    }
                    case 'assigned': {
                        clearTimer();
                        const assignedPid = String(data.playerID);
                        setPlayerID(assignedPid);
                        playerIDRef.current = assignedPid;
                        if (data.sessionToken) {
                            const assignedToken = String(data.sessionToken);
                            persistGuestSessionTokenForRoom(roomCode, assignedToken);
                            setSessionToken(assignedToken);
                            sessionTokenRef.current = assignedToken;
                        }
                        setErrorDetail(null);
                        setStatus(`P${parseInt(assignedPid, 10) + 1}として参加中 · 開始待ち`);
                        setPhase(prev => (prev === 'playing' ? 'playing' : 'waiting'));
                        break;
                    }
                    case 'lobby': {
                        setLobby({
                            roomCode: String(data.roomCode || roomCode),
                            numPlayers: Number(data.numPlayers) || 2,
                            version: isOnlineEdition(data.version) ? data.version : 'base',
                            hostName: String(data.hostName || defaultPlayerName(0)),
                            hostAutoPlay: Boolean(data.hostAutoPlay),
                            players: (data.players && typeof data.players === 'object') ? data.players : {},
                        });
                        break;
                    }
                    case 'gameStart': {
                        clearTimer();
                        soundManager.playBGM();
                        setErrorDetail(null);
                        setPhase('playing');
                        setShowStartNotification(true);
                        break;
                    }
                    case 'state': {
                        setGameState({ G: data.G, ctx: data.ctx });
                        break;
                    }
                }
            });

            conn.on('close', () => {
                clearIceDisconnectTimer();
                if (disposed || connRef.current !== conn || rejectedRef.current) return;
                connRef.current = null;
                failBeforeJoinOrDisconnect('ホストとの接続が切れました。');
            });

            conn.on('error', (err) => {
                clearIceDisconnectTimer();
                if (disposed || connRef.current !== conn || rejectedRef.current) return;
                connRef.current = null;
                failBeforeJoinOrDisconnect(describePeerError(err));
            });

            conn.on('iceStateChanged', (state) => {
                if (disposed || connRef.current !== conn || rejectedRef.current) {
                    clearIceDisconnectTimer();
                    return;
                }
                if (state === 'connected' || state === 'completed') {
                    clearIceDisconnectTimer();
                } else if (state === 'failed' || state === 'closed') {
                    clearIceDisconnectTimer();
                    connRef.current = null;
                    try { conn.close(); } catch { /* ignore */ }
                    failBeforeJoinOrDisconnect('ホストとの接続が切れました。');
                } else if (state === 'disconnected') {
                    clearIceDisconnectTimer();
                    iceDisconnectTimer = window.setTimeout(() => {
                        iceDisconnectTimer = null;
                        if (disposed || connRef.current !== conn || rejectedRef.current) return;
                        connRef.current = null;
                        try { conn.close(); } catch { /* ignore */ }
                        failBeforeJoinOrDisconnect('ホストとの接続が切れました。');
                    }, 3000);
                }
            });
        });

        peer.on('disconnected', () => {
            if (disposed || peer.destroyed) return;
            try {
                peer.reconnect();
            } catch {
                // peer.on('error') 側で捕捉する
            }
        });

        peer.on('error', (err) => {
            if (disposed || rejectedRef.current) return;
            failBeforeJoinOrDisconnect(describePeerError(err));
        });

        return () => {
            disposed = true;
            window.removeEventListener('pagehide', notifyLeaveAndClose);
            window.removeEventListener('beforeunload', notifyLeaveAndClose);
            clearTimer();
            notifyLeaveAndClose();
            if (peerRef.current === peer) peerRef.current = null;
            peer.destroy();
        };
    }, [attempt, roomCode, tabToken]);

    const toggleAutoPlay = () => {
        soundManager.playSFX('click');
        const next = !autoPlay;
        setAutoPlay(next);
        if (connRef.current && connRef.current.open && sessionTokenRef.current) {
            try {
                connRef.current.send({
                    type: 'hello',
                    name: playerNameRef.current.trim(),
                    sessionToken: sessionTokenRef.current,
                    tabToken,
                    autoPlay: next,
                });
            } catch {
                // ignore transient send errors
            }
        }
    };

    // ゲスト側の moves プロキシ（再接続後も常に最新の connRef.current を参照）
    const remoteMoves = useMemo(() => {
        if (!playerID) return {};
        return new Proxy({}, {
            get: (_target, name: string) => {
                return (...args: any[]) => {
                    connRef.current?.send({
                        type: 'move',
                        playerID,
                        name,
                        args,
                    });
                };
            },
        });
    }, [playerID]);

    // 対戦中画面
    if (phase === 'playing' && gameState && playerID) {
        const cpuConf: CPUConfig | undefined = autoPlay
            ? { enabled: true, cpuPlayers: [playerID], difficulty: 'heuristic', moveDelay: 0 }
            : undefined;
        return (
            <>
                {showStartNotification && (
                    <StartNotification
                        playerId={playerID}
                        playerName={getResolvedPlayerName(gameState.G.playerNames, playerID)}
                        startPlayerName={getResolvedPlayerName(gameState.G.playerNames, gameState.G.startPlayer)}
                        onDismiss={() => setShowStartNotification(false)}
                    />
                )}
                <Board
                    {...{
                        G: gameState.G,
                        ctx: gameState.ctx,
                        moves: remoteMoves,
                        playerID,
                        cpuConfig: cpuConf,
                        onExit: () => onLeaveToEntry(),
                        exitLabel: 'オンライン対戦へ',
                    } as any}
                />
            </>
        );
    }

    const myPid = playerID !== null ? parseInt(playerID, 10) : 1;
    const displayNumPlayers = lobby?.numPlayers ?? Math.max(2, myPid + 1);
    const displayVersion: OnlineEdition = lobby?.version ?? 'base';
    const isLive = phase === 'waiting';

    const seats: SeatView[] = Array.from({ length: displayNumPlayers }, (_, idx) => {
        if (idx === 0) {
            return {
                pid: 0,
                name: lobby?.hostName ?? 'ホスト',
                occupied: true,
                connected: isLive,
                isHost: true,
                isSelf: false,
                autoPlay: Boolean(lobby?.hostAutoPlay),
            };
        }
        const pid = String(idx);
        const info = lobby?.players[pid];
        const isSelf = playerID === pid;
        if (info && !(isSelf && info.cpu)) {
            return {
                pid: idx,
                name: info.name,
                occupied: true,
                connected: isLive && info.connected,
                isHost: false,
                isSelf,
                autoPlay: isSelf ? autoPlay : Boolean(info.autoPlay),
                isCpu: Boolean(info.cpu),
            };
        }
        if (isSelf) {
            return {
                pid: idx,
                name: normalizePlayerName(playerName, defaultPlayerName(idx)),
                occupied: true,
                connected: isLive,
                isHost: false,
                isSelf: true,
                autoPlay,
            };
        }
        return {
            pid: idx,
            name: defaultPlayerName(idx),
            occupied: false,
            connected: false,
            isHost: false,
            isSelf: false,
            autoPlay: false,
        };
    });

    const dotClass = phase === 'disconnected' ? 'is-off' : phase === 'waiting' ? 'is-live' : 'is-wait';

    return (
        <Desk title={`ルーム ${roomCode}`} onBack={() => { soundManager.playSFX('click'); onLeaveToEntry(); }}>
            <div className="onl-stack">
                <div className="onl-room-bar">
                    <div className="onl-room-top">
                        <div className="onl-room-id-group">
                            <span className="onl-room-label">ルーム番号</span>
                            <span className="onl-room-code">{roomCode}</span>
                        </div>
                        <span className="onl-status-pill" aria-live="polite">
                            <span className={`onl-dot ${dotClass}`} aria-hidden="true" />
                            {status}
                        </span>
                    </div>
                </div>

                {phase === 'disconnected' && (
                    <div className="onl-alert" role="alert">
                        <span>{errorDetail || 'ホストとの接続が切れました。'}</span>
                        <div className="onl-alert-actions">
                            <button
                                type="button"
                                className="desk-primary"
                                onClick={() => { soundManager.playSFX('click'); setAttempt(n => n + 1); }}
                            >
                                同じ席へ再接続
                            </button>
                            <button
                                type="button"
                                className="desk-secondary"
                                onClick={() => { soundManager.playSFX('click'); onLeaveToEntry(); }}
                            >
                                入口へ戻る
                            </button>
                        </div>
                    </div>
                )}

                <LobbyTable
                    numPlayers={displayNumPlayers}
                    version={displayVersion}
                    seats={seats}
                    myPid={myPid}
                />

                <div className="onl-rules">
                    <div className="desk-row">
                        <span className="onl-row-label">ルール</span>
                        <span className="onl-row-value">
                            {VERSION_META[displayVersion].name}（{VERSION_META[displayVersion].ja}） · {displayNumPlayers}人
                        </span>
                    </div>

                    <div className="desk-row">
                        <span className="onl-row-label">
                            自動CPU（自分）
                            <small>自分の手番をCPUが代行</small>
                        </span>
                        <button
                            type="button"
                            className="onl-switch" aria-label="自分の手番をCPUに任せる"
                            aria-pressed={autoPlay}
                            onClick={toggleAutoPlay}
                        >
                            {autoPlay ? 'オン' : 'オフ'}
                        </button>
                    </div>
                </div>

                <div className="onl-footer">
                    {phase === 'connecting' ? (
                        <button
                            type="button"
                            className="desk-secondary"
                            onClick={() => { soundManager.playSFX('click'); onLeaveToEntry(); }}
                        >
                            接続をキャンセル
                        </button>
                    ) : phase === 'waiting' ? (
                        <p className="onl-lead onl-lead-center">
                            ホストが「ゲーム開始」を押すと自動で始まります。
                        </p>
                    ) : null}
                </div>
            </div>
        </Desk>
    );
}

// ============================================================
// Online エントリポイント（入口 → ロビーを内部管理）
// ============================================================
export function Online({
    onBack,
    onBusy,
}: {
    onBack: () => void;
    onBusy: (busy: boolean) => void;
}) {
    const [invitedCode] = useState(() => readInvitedRoomCode());
    const [view, setView] = useState<OnlineView>('entry');
    const [playerName, setPlayerName] = useState(() => loadStoredOnlineName());
    const [joinCode, setJoinCode] = useState(() => invitedCode);
    const [activeRoomCode, setActiveRoomCode] = useState('');
    const [entryError, setEntryError] = useState<string | null>(null);

    const onBusyRef = useRef(onBusy);
    onBusyRef.current = onBusy;

    // 接続中・ロビー・対戦中は busy = true
    const busy = view !== 'entry';
    useEffect(() => {
        onBusyRef.current(busy);
    }, [busy]);

    useEffect(() => () => {
        onBusyRef.current(false);
    }, []);

    const handleNameChange = useCallback((nextName: string) => {
        setPlayerName(nextName);
        saveStoredOnlineName(nextName);
    }, []);

    const leaveToEntry = useCallback((errorMessage?: string) => {
        setView('entry');
        setEntryError(errorMessage ?? null);
    }, []);

    // ロビー／対戦中から戻る操作をブラウザ履歴と同期する
    useOverlayBack(view !== 'entry', () => leaveToEntry());

    const handleCreateRoom = () => {
        soundManager.playSFX('click');
        setEntryError(null);
        setView('host');
    };

    const handleJoinRoom = (event?: React.FormEvent) => {
        event?.preventDefault();
        const code = sanitizeRoomId(joinCode);
        if (code.length < ROOM_ID_LENGTH) {
            setEntryError('4桁のルーム番号を入力してください。');
            return;
        }
        soundManager.playSFX('click');
        setEntryError(null);
        setActiveRoomCode(code);
        setView('guest');
    };

    if (view === 'host') {
        return (
            <HostView
                playerName={playerName}
                onPlayerNameChange={handleNameChange}
                onLeave={() => { soundManager.playSFX('click'); leaveToEntry(); }}
            />
        );
    }

    if (view === 'guest' && activeRoomCode) {
        return (
            <GuestView
                roomCode={activeRoomCode}
                playerName={playerName}
                onLeaveToEntry={leaveToEntry}
            />
        );
    }

    const codeReady = sanitizeRoomId(joinCode).length === ROOM_ID_LENGTH;

    const joinBlock = (
        <form className="onl-block" onSubmit={handleJoinRoom}>
            <div className="onl-block-head">
                <span className="desk-section">ルームに参加</span>
                <span className="onl-hint">4桁の番号を入力</span>
            </div>
            <div className="onl-join-row">
                <input
                    type="tel"
                    className="onl-code-input"
                    aria-label="ルーム番号（4桁）"
                    value={joinCode}
                    onChange={e => {
                        setJoinCode(sanitizeRoomId(e.target.value));
                        if (entryError) setEntryError(null);
                    }}
                    placeholder="0000"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={ROOM_ID_LENGTH}
                    enterKeyHint="go"
                    autoComplete="off"
                    autoCapitalize="characters"
                />
                <button
                    type="submit"
                    className={`${codeReady || invitedCode ? 'desk-primary' : 'desk-secondary'} onl-join-btn`}
                    disabled={!codeReady}
                >
                    参加する
                </button>
            </div>
        </form>
    );

    const createBlock = (
        <div className="onl-block">
            <div className="onl-block-head">
                <span className="desk-section">新しくルームを作る</span>
                <span className="onl-hint">2〜4人 · 招待リンク対応</span>
            </div>
            <button
                type="button"
                className={invitedCode ? 'desk-secondary' : 'desk-primary'}
                onClick={handleCreateRoom}
            >
                ルームを作成（ホスト）
            </button>
        </div>
    );

    return (
        <Desk title="オンライン対戦" onBack={() => { soundManager.playSFX('click'); onBack(); }}>
            <div className="onl-stack">
                <div className="onl-entry-emblem" aria-hidden="true">
                    <div className="onl-entry-pieces">
                        {[0, 1, 2, 3].map(pid => (
                            <Meeple key={pid} color={seatColor(pid)} size={24} />
                        ))}
                    </div>
                    <p className="onl-lead">4桁の番号を共有して、離れた友達と卓を囲めます。</p>
                </div>

                {invitedCode && (
                    <div className="onl-invite-note" role="status">
                        <span>
                            招待リンクのルーム番号 <strong>{invitedCode}</strong> を入力しました。名前を確認して「参加する」を押してください。
                        </span>
                    </div>
                )}

                {entryError && (
                    <div className="onl-alert" role="alert">
                        <span>{entryError}</span>
                    </div>
                )}

                <label className="onl-field">
                    <span className="desk-section">あなたの名前</span>
                    <div className="onl-name-wrap">
                        <Meeple color={seatColor(invitedCode ? 1 : 0)} size={18} />
                        <input
                            type="text"
                            className="onl-name-input"
                            value={playerName}
                            onChange={e => handleNameChange(e.target.value)}
                            placeholder="未入力なら P1 / P2"
                            maxLength={20}
                            enterKeyHint="done"
                        />
                        {playerName && (
                            <button
                                type="button"
                                className="onl-name-clear"
                                aria-label="名前を消す"
                                onClick={() => handleNameChange('')}
                            >
                                ×
                            </button>
                        )}
                    </div>
                </label>

                {invitedCode ? (
                    <>
                        {joinBlock}
                        <div className="onl-divider">または</div>
                        {createBlock}
                    </>
                ) : (
                    <>
                        {createBlock}
                        <div className="onl-divider">番号をお持ちの方</div>
                        {joinBlock}
                    </>
                )}
            </div>
        </Desk>
    );
}
