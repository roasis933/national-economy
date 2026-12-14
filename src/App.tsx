// ============================================================
// App.tsx  –  ナショナルエコノミー（プレミアムUI + CPU対戦 + P2Pオンライン）
// v9: 導線改善 + P2P Glory対応 + CPU埋め機能
// ============================================================
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { Client } from 'boardgame.io/react';
import { Client as BGClient } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import type { Ctx } from 'boardgame.io';
import { NationalEconomy } from './game';
import { Board } from './Board';
import type { AIDifficulty } from './bots';
import type { GameVersion, GameState } from './types';
import {
    loadOrCreateGuestSessionTokenForRoom,
    persistGuestSessionTokenForRoom,
    resolveGuestAssignment,
} from './p2pSession';
import { soundManager } from './SoundManager';
import { LogoFactory, IconRobot, IconPlayer, IconHammer, IconTrophy, IconGamepad, IconGlobe, IconHome, IconLink, IconDice, IconRocket, IconClipboard, IconGear, IconWave, IconCheck } from './components/Icons';
import { FullscreenToggleButton } from './components/FullscreenToggleButton';
import { SettingsPanel } from './SettingsPanel';
import { CardGallery } from './CardGallery';
import { resolveInitialTheme, THEME_STORAGE_KEY } from './themeUtils';
import { matchesPhoneUi } from './browserPlatform';
import { buildRetryState, createLearnedGame, downloadLearnedReplay, latestLearnedReplay, LEARNED_MODEL_NICKNAME, loadLearnedPolicy, type LearnedSelection } from './learnedMatch';
import { startLearnedReplayUpload } from './learnedReplayUpload';
import type { Net } from './learnedPolicy';
import { loadMecenatPolicy, MECENAT_MODELS, mecenatModelLogText, type MecenatModelId } from './mecenatModel';
import { MECENAT_HINT_MODEL } from './mecenatHint';
import './frontDesk.css';

// ============================================================
// 型定義
// ============================================================
export type CPUConfig = {
    /** CPU対戦有効 */
    enabled: boolean;
    /** CPUプレイヤーのID一覧（例: ["1"] = P2がCPU） */
    cpuPlayers: string[];
    difficulty: AIDifficulty;
    moveDelay: number;
    learned?: {
        net: Net; seed: number; selection: LearnedSelection; searchSeed?: number;
        /** 上達モード（勝率の札・判定・振り返り） */
        assist?: boolean;
        /** 振り返りから「この場面からやり直す」：同じ配りで、この手まで進めた状態から始める */
        retry?: NonNullable<GameState['learnedMatch']>['actions'];
    };
    /** メセナの学習AI（Copper）。P2〜P4 を Copper が打つ（4人戦・方策だけ、先読みなし） */
    /** hint：ヒント（AI の直感）に使う方策。メセナの現王者（MECENAT_HINT_MODEL） */
    mecenatLearned?: { net: Net; seed: number; model: MecenatModelId; hint?: Net };
};

type Screen = 'menu' | 'local_setup' | 'online_menu' | 'host' | 'join' | 'playing' | 'card_gallery' | 'rules';

type LobbyPlayerInfo = {
    pid: string;
    name: string;
};

const HOST_NAME_STORAGE_KEY = 'ne-host-player-name';
const GUEST_NAME_STORAGE_KEY = 'ne-guest-player-name';
const GUEST_TAB_STORAGE_KEY = 'ne-guest-tab-token';
const ROOM_ID_PREFIX = 'NE-';
const ROOM_ID_LENGTH = 4;
const ROOM_ID_ALPHABET = '0123456789';

function defaultPlayerName(playerId: string | number): string {
    return `P${Number(playerId) + 1}`;
}

function normalizePlayerName(name: string, fallback: string): string {
    const trimmed = name.trim();
    return trimmed || fallback;
}

function loadStoredPlayerName(storageKey: string): string {
    return localStorage.getItem(storageKey) ?? '';
}

function generateGuestSessionToken(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadOrCreateStoredValue(storageKey: string, createValue: () => string): string {
    const existing = localStorage.getItem(storageKey);
    if (existing) return existing;
    const created = createValue();
    localStorage.setItem(storageKey, created);
    return created;
}

function loadOrCreateSessionStoredValue(storageKey: string, createValue: () => string): string {
    const existing = sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const created = createValue();
    sessionStorage.setItem(storageKey, created);
    return created;
}

function getThemeBackgroundAsset(theme: ThemeName, kind: 'title' | 'game'): string {
    const suffix = kind === 'title' ? 'bg_title.png' : 'bg_game.png';
    if (theme === 'default' || theme === 'paper') return '';
    if (theme === 'steampunk') return suffix;
    return `${theme}_${suffix}`;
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

function buildPlayerNames(numPlayers: number, hostName: string, guests: Record<string, LobbyPlayerInfo>): Record<string, string> {
    const playerNames: Record<string, string> = {
        '0': normalizePlayerName(hostName, defaultPlayerName(0)),
    };
    for (let i = 1; i < numPlayers; i++) {
        const pid = String(i);
        playerNames[pid] = normalizePlayerName(guests[pid]?.name ?? '', defaultPlayerName(pid));
    }
    return playerNames;
}

function getResolvedPlayerName(playerNames: Record<string, string> | undefined, playerId: string | number): string {
    return normalizePlayerName(playerNames?.[String(playerId)] ?? '', defaultPlayerName(playerId));
}

// ============================================================
// ICE設定（STUN + TURNサーバー設定でNAT越え対応）
// ============================================================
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

// ============================================================
// 共通ボタンスタイル
// ============================================================
const btnStyle = (active: boolean, color: string, glowColor?: string) => ({
    flex: 1,
    background: active ? `rgba(${color}, 0.2)` : 'transparent',
    border: active ? `1px solid rgba(${color}, 0.6)` : '1px solid rgba(255,255,255,0.1)',
    color: active ? `rgb(${color})` : 'var(--text-dim)',
    padding: '8px', borderRadius: 8, cursor: 'pointer', fontSize: 'var(--fs-xl2)', fontWeight: 600 as const,
    display: 'flex' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6,
    transition: 'all 0.2s',
    boxShadow: active && glowColor ? `0 0 10px ${glowColor}` : 'none',
});

// ============================================================
// ゲーム設定コンポーネント（ローカル/P2Pホストで共用）
// ============================================================
function GameSettingsPanel({
    numPlayers, setNumPlayers,
    version, setVersion,
    cpuEnabled, setCpuEnabled,
    difficulty, setDifficulty,
    cpuMoveDelay, setCpuMoveDelay,
    cpuPlayerFlags, toggleCpuPlayer,
    showNumPlayers = true,
    showCpuSettings = true,
}: {
    numPlayers: number;
    setNumPlayers: (n: number) => void;
    version: GameVersion;
    setVersion: (v: GameVersion) => void;
    cpuEnabled?: boolean;
    setCpuEnabled?: (v: boolean) => void;
    difficulty?: AIDifficulty;
    setDifficulty?: (d: AIDifficulty) => void;
    cpuMoveDelay?: number;
    setCpuMoveDelay?: (v: number) => void;
    cpuPlayerFlags?: boolean[];
    toggleCpuPlayer?: (idx: number) => void;
    showNumPlayers?: boolean;
    showCpuSettings?: boolean;
}) {
    return (
        <div className="game-settings-panel">
            <div className="game-settings-rules">
            {/* 人数選択 */}
            {showNumPlayers && (
                <div style={{ marginBottom: 20 }}>
                    <p style={{ color: 'var(--text-dim)', textAlign: 'center', marginBottom: 12, fontSize: 'var(--fs-xl2)', fontWeight: 600, letterSpacing: '1px' }}>
                        プレイヤー数
                    </p>
                    <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
                        {[2, 3, 4].map(n => (
                            <button key={n} aria-pressed={numPlayers === n} onClick={() => { soundManager.playSFX('click'); setNumPlayers(n); }}
                                style={{
                                    background: numPlayers === n ? 'var(--gold)' : 'rgba(255,255,255,0.05)',
                                    border: numPlayers === n ? 'none' : '1px solid rgba(255,255,255,0.1)',
                                    color: numPlayers === n ? '#000' : 'var(--text-dim)',
                                    fontSize: 'var(--fs-4xl)', fontWeight: 700, width: 60, height: 60, borderRadius: 12,
                                    cursor: 'pointer', transition: 'all 0.2s',
                                    boxShadow: numPlayers === n ? '0 0 20px var(--gold-glow)' : 'none',
                                    transform: numPlayers === n ? 'scale(1.1)' : 'scale(1)',
                                }}>
                                {n}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* バージョン選択 */}
            <div className="animate-fade-in" style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 20, marginBottom: 20 }}>
                <p style={{ color: 'var(--text-dim)', textAlign: 'center', marginBottom: 12, fontSize: 'var(--fs-xl2)', fontWeight: 600, letterSpacing: '1px' }}>
                    ゲームバージョン
                </p>
                <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
                    <button aria-pressed={version === 'base'} onClick={() => { soundManager.playSFX('click'); setVersion('base'); }}
                        style={{
                            flex: 1, maxWidth: 140,
                            background: version === 'base' ? 'rgba(75, 85, 99, 0.3)' : 'transparent',
                            border: version === 'base' ? '1px solid var(--text-dim)' : '1px solid rgba(255,255,255,0.1)',
                            color: version === 'base' ? '#fff' : 'var(--text-dim)',
                            padding: '12px', borderRadius: 12, cursor: 'pointer',
                            display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 4,
                            transition: 'all 0.2s',
                            transform: version === 'base' ? 'scale(1.05)' : 'scale(1)',
                        }}>
                        <IconHammer size={"calc(var(--fs) * 2.67)"} color={version === 'base' ? '#fff' : 'var(--text-dim)'} />
                        <span style={{ fontSize: 'var(--fs-xl3)', fontWeight: 700 }}>Basic</span>
                        <span style={{ fontSize: 'var(--fs-lg)', opacity: 0.7 }}>基本セット</span>
                    </button>
                    <button aria-pressed={version === 'mecenat'} onClick={() => { soundManager.playSFX('click'); setVersion('mecenat'); }}
                        style={{
                            flex: 1, maxWidth: 140,
                            background: version === 'mecenat' ? 'rgba(180, 148, 72, 0.22)' : 'transparent',
                            border: version === 'mecenat' ? '1px solid #d4b96a' : '1px solid rgba(255,255,255,0.1)',
                            color: version === 'mecenat' ? '#e7d089' : 'var(--text-dim)',
                            padding: '12px', borderRadius: 12, cursor: 'pointer',
                            display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 4,
                            transition: 'all 0.2s',
                            transform: version === 'mecenat' ? 'scale(1.05)' : 'scale(1)',
                        }}>
                        <IconTrophy size={"calc(var(--fs) * 2.67)"} color={version === 'mecenat' ? '#e7d089' : 'var(--text-dim)'} />
                        <span style={{ fontSize: 'var(--fs-xl3)', fontWeight: 700 }}>Mécénat</span>
                        <span style={{ fontSize: 'var(--fs-lg)', opacity: 0.7 }}>メセナ</span>
                    </button>
                    <button aria-pressed={version === 'glory'} onClick={() => { soundManager.playSFX('click'); setVersion('glory'); }}
                        style={{
                            flex: 1, maxWidth: 140,
                            background: version === 'glory' ? 'rgba(217, 119, 6, 0.2)' : 'transparent',
                            border: version === 'glory' ? '1px solid var(--gold)' : '1px solid rgba(255,255,255,0.1)',
                            color: version === 'glory' ? 'var(--gold)' : 'var(--text-dim)',
                            padding: '12px', borderRadius: 12, cursor: 'pointer',
                            display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 4,
                            transition: 'all 0.2s',
                            transform: version === 'glory' ? 'scale(1.05)' : 'scale(1)',
                            boxShadow: version === 'glory' ? 'var(--glow-gold)' : 'none',
                        }}>
                        <IconTrophy size={"calc(var(--fs) * 2.67)"} color={version === 'glory' ? 'var(--gold)' : 'var(--text-dim)'} />
                        <span style={{ fontSize: 'var(--fs-xl3)', fontWeight: 700 }}>Glory</span>
                        <span style={{ fontSize: 'var(--fs-lg)', opacity: 0.7 }}>拡張セット</span>
                    </button>
                </div>
            </div>

            </div>
            {/* CPU設定（showCpuSettings=falseの場合は非表示） */}
            {showCpuSettings && setCpuEnabled && cpuPlayerFlags && toggleCpuPlayer && setCpuMoveDelay && setDifficulty && <div className="game-settings-cpu" style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                    <span style={{ color: 'var(--text-primary)', fontSize: 'var(--fs-2xl)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                        CPU対戦
                    </span>
                    <button aria-pressed={cpuEnabled} onClick={() => { soundManager.playSFX('click'); setCpuEnabled(!cpuEnabled); }} style={{
                        background: cpuEnabled ? 'var(--gold)' : 'rgba(255,255,255,0.1)',
                        color: cpuEnabled ? '#000' : 'var(--text-dim)',
                        border: 'none', padding: '4px 12px', borderRadius: 20, cursor: 'pointer',
                        fontSize: 'var(--fs-xl)', fontWeight: 700, transition: 'all 0.2s',
                    }}>
                        {cpuEnabled ? 'ON' : 'OFF'}
                    </button>
                </div>

                {cpuEnabled && (
                    <div className="animate-fade-in">
                        {/* 難易度 */}
                        <div style={{ marginBottom: 20 }}>
                            <div style={{ display: 'flex', gap: 8 }}>
                                <button aria-pressed={difficulty === 'random'} onClick={() => { soundManager.playSFX('click'); setDifficulty('random'); }}
                                    style={btnStyle(difficulty === 'random', '45, 122, 247')}>
                                    標準
                                </button>
                                <button aria-pressed={difficulty === 'heuristic'} onClick={() => { soundManager.playSFX('click'); setDifficulty('heuristic'); }}
                                    style={btnStyle(difficulty === 'heuristic', '255, 42, 109')}>
                                    上級
                                </button>
                            </div>
                        </div>

                        {/* CPUスピード */}
                        <div style={{ marginBottom: 20 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                                <span style={{ fontSize: 'var(--fs-xl)', color: 'var(--text-secondary)' }}>CPUの追加待ち時間</span>
                                <span style={{ fontSize: 'var(--fs-xl)', color: 'var(--gold)' }}>{(cpuMoveDelay ?? 0) / 1000}秒</span>
                            </div>
                            <input
                                type="range"
                                aria-label="CPUの追加待ち時間"
                                min="0" max="2000" step="50"
                                value={cpuMoveDelay}
                                onChange={(e) => setCpuMoveDelay(parseInt(e.target.value))}
                                style={{ width: '100%', cursor: 'pointer', accentColor: 'var(--gold)' }}
                            />
                        </div>

                        {/* プレイヤー割当 */}
                        <div>
                            <span style={{ fontSize: 'var(--fs-xl)', color: 'var(--text-secondary)', display: 'block', marginBottom: 8 }}>CPUの席</span>
                            <div style={{ display: 'flex', gap: 8 }}>
                                {Array.from({ length: numPlayers }, (_, i) => (
                                    <button key={i} aria-pressed={cpuPlayerFlags[i]} onClick={() => { soundManager.playSFX('click'); toggleCpuPlayer(i); }}
                                        style={{
                                            flex: 1,
                                            background: cpuPlayerFlags[i] ? 'rgba(252, 194, 0, 0.1)' : 'rgba(45, 122, 247, 0.1)',
                                            border: cpuPlayerFlags[i] ? '1px solid var(--gold-dim)' : '1px solid rgba(45, 122, 247, 0.3)',
                                            color: cpuPlayerFlags[i] ? 'var(--gold)' : 'var(--blue)',
                                            padding: '8px', borderRadius: 8, cursor: 'pointer', fontSize: 'var(--fs-xl)', fontWeight: 600,
                                            display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 4,
                                        }}>
                                        <span style={{ opacity: 0.7 }}>P{i + 1}</span>
                                        {cpuPlayerFlags[i] ? <IconRobot size={"calc(var(--fs) * 1.78)"} /> : <IconPlayer size={"calc(var(--fs) * 1.78)"} />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>}
        </div>
    );
}

// ============================================================
// スタート通知オーバーレイ（P2P用）
// ============================================================
function StartNotification({ playerName, startPlayerName, onDismiss }: { playerName: string; startPlayerName: string; onDismiss: () => void }) {
    useEffect(() => {
        const t = setTimeout(onDismiss, 3000);
        return () => clearTimeout(t);
    }, [onDismiss]);

    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
        }} onClick={onDismiss}>
            <div className="glass-card animate-slide-up" style={{ padding: 32, maxWidth: 400, textAlign: 'center' }}>
                <div style={{ marginBottom: 16 }}><IconDice size={'var(--fs-icon)'} color="var(--gold)" /></div>
                <h2 style={{ fontSize: 'var(--fs-4xl)', fontWeight: 900, color: 'var(--gold)', marginBottom: 8 }}>ゲーム開始！</h2>
                <p style={{ fontSize: 'var(--fs-4xl)', fontWeight: 700, color: 'var(--teal)', marginBottom: 8 }}>あなたは {playerName} です</p>
                <p style={{ color: 'var(--text-secondary)' }}>{startPlayerName} からスタートします</p>
                <p style={{ color: 'var(--text-dim)', fontSize: 'var(--fs-xl)', marginTop: 16 }}>（クリックまたは3秒後に閉じます）</p>
            </div>
        </div>
    );
}

// ============================================================
// メインメニュー：モード選択のみ
// ============================================================
/** テーマ名の型定義 */
export type ThemeName = 'default' | 'paper' | 'steampunk' | 'japanese' | 'watercolor';

/** テーマ表示情報 */
const THEME_LABELS: Record<ThemeName, string> = {
    paper: '紙版', default: '標準', steampunk: 'スチームパンク', japanese: '和風', watercolor: '水彩',
};
const THEME_ORDER: ThemeName[] = ['paper', 'default', 'steampunk', 'japanese', 'watercolor'];

function MainMenuScreen({ onLocal, onOnline, onRules, onGallery, theme, onThemeChange }: {
    onLocal: () => void;
    onOnline: () => void;
    onRules: () => void;
    onGallery: () => void;
    theme: ThemeName;
    onThemeChange: (theme: ThemeName) => void;
}) {
    // 設定の開閉はこの画面の中だけで持つ（App に置くと対戦クライアントが作り直される）
    const [showSettings, setShowSettings] = useState(false);
    const showSettingsRef = useRef(showSettings);
    showSettingsRef.current = showSettings;
    const [titleStyle, setTitleStyle] = useState(() => {
        try {
            const saved = localStorage.getItem('ne-title-style');
            return ['1', '2', '3', '4', 'random'].includes(saved ?? '') ? saved! : '4';
        } catch { return '4'; }
    });
    const [randomTitle, setRandomTitle] = useState(() => String(1 + Math.floor(Math.random() * 4)));
    const frameRef = useRef<HTMLIFrameElement>(null);
    const selectedTitle = titleStyle === 'random' ? randomTitle : titleStyle;
    const open = (screen: () => void) => {
        soundManager.playSFX('click');
        screen();
    };
    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow ||
                event.data?.type !== 'national-economy-title') return;
            const actions: Record<string, () => void> = {
                'ローカル対戦': onLocal, 'オンライン対戦': onOnline, 'カード一覧': onGallery,
                '遊び方': onRules, '設定': () => setShowSettings(true),
            };
            const action = actions[event.data.action];
            if (action) open(action);
        };
        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [onLocal, onOnline, onGallery, onRules]);
    useEffect(() => {
        frameRef.current?.contentWindow?.postMessage({ type: 'national-economy-title-pause', paused: showSettings }, window.location.origin);
    }, [showSettings, selectedTitle]);
    useEffect(() => {
        const updateSafeArea = () => {
            const frameDocument = frameRef.current?.contentDocument;
            if (!frameDocument) return;
            const probe = document.createElement('div');
            probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
            document.body.appendChild(probe);
            const padding = getComputedStyle(probe);
            for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
                frameDocument.documentElement.style.setProperty(`--title-safe-${edge}`, padding.getPropertyValue(`padding-${edge}`));
            }
            probe.remove();
            frameRef.current?.contentWindow?.dispatchEvent(new Event('title-safe-area-change'));
        };
        window.addEventListener('resize', updateSafeArea);
        const frame = frameRef.current;
        const prepareFrame = () => {
            updateSafeArea();
            frame?.contentWindow?.addEventListener('pointerdown', () => soundManager.unlockAudio(), { capture: true });
            frame?.contentWindow?.addEventListener('keydown', () => soundManager.unlockAudio(), { capture: true });
            frame?.contentWindow?.postMessage({ type: 'national-economy-title-pause', paused: showSettingsRef.current }, window.location.origin);
        };
        frame?.addEventListener('load', prepareFrame);
        if (frame?.contentDocument?.readyState === 'complete') prepareFrame();
        return () => {
            window.removeEventListener('resize', updateSafeArea);
            frame?.removeEventListener('load', prepareFrame);
        };
    }, [selectedTitle]);
    return (
        <main className="front-desk home-screen title-frame-host">
            <iframe ref={frameRef} key={selectedTitle} title="タイトル画面" aria-hidden={showSettings} tabIndex={showSettings ? -1 : 0}
                inert={showSettings}
                src={`${import.meta.env.BASE_URL}title/t${selectedTitle}.html`} />
            {showSettings && (
                <SettingsPanel
                    onClose={() => setShowSettings(false)}
                    theme={theme}
                    themeOptions={THEME_ORDER.map(value => ({ value, label: THEME_LABELS[value] }))}
                    onThemeChange={value => onThemeChange(value as ThemeName)}
                    titleStyle={titleStyle}
                    onTitleStyleChange={value => {
                        if (value === 'random') setRandomTitle(String(1 + Math.floor(Math.random() * 4)));
                        setTitleStyle(value);
                        try { localStorage.setItem('ne-title-style', value); } catch { /* 保存できない場合はこの画面だけで保持する */ }
                    }}
                />
            )}
        </main>
    );
}

// ============================================================
// ローカル対戦設定画面（人数 + バージョン + CPU設定）
// ============================================================
type RulePage = {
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
        <div className="game-bg rules-screen phone-text" style={{ minHeight: '100vh', overflowY: 'auto', padding: '20px 16px 32px' }}>
            <FullscreenToggleButton className="menu-fullscreen-toggle" />
            <div className="animate-slide-up" style={{ margin: '0 auto', width: '100%' }}>
                <div className="rules-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
                    <button className="rules-back" onClick={() => { soundManager.playSFX('click'); onBack(); }} style={{
                        background: 'none',
                        border: '1px solid var(--glass-border)',
                        borderRadius: 999,
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        padding: '8px 14px',
                        fontSize: 'var(--fs-xl)',
                    }}>
                        ← 戻る
                    </button>
                    <h1 style={{ margin: 0, color: 'var(--text-primary)', fontSize: 'var(--fs-4xl)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <IconClipboard size={'1em'} /> 遊び方
                    </h1>
                    <div style={{ width: 76, textAlign: 'right', color: 'var(--gold-light)', fontSize: 'var(--fs-2xl)', fontWeight: 800 }}>
                        {pageIndex + 1}/{RULE_PAGES.length}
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

function LocalSetupScreen({ onStart, onBack }: {
    onStart: (n: number, version: GameVersion, cpuConfig: CPUConfig) => void;
    onBack: () => void;
}) {
    const [numPlayers, setNumPlayers] = useState<number>(4);
    const [version, setVersion] = useState<GameVersion>('glory');
    const [cpuDifficulty, setCpuDifficulty] = useState<AIDifficulty>('heuristic');
    const [cpuMoveDelay, setCpuMoveDelay] = useState(soundManager.getSettings().cpuMoveDelay);
    const [opponent, setOpponent] = useState<'learned' | 'cpu' | 'passplay'>('learned');
    // メセナの相手の強さ：従来のCPU（やさしい）・Copper（ふつう）・Bronze（強い）
    const [mecenatOpponent, setMecenatOpponent] = useState<MecenatModelId | 'classic'>('copper');
    const mecenatModel = mecenatOpponent === 'classic' ? null : MECENAT_MODELS[mecenatOpponent];
    const useCopper = opponent === 'cpu' && version === 'mecenat' && mecenatModel !== null;
    const [selection, setSelection] = useState<LearnedSelection>('argmax');
    const [searchEnabled, setSearchEnabled] = useState(false);
    const [assist, setAssist] = useState(() => {
        try { return localStorage.getItem('ne-assist-mode') === '1'; } catch { return false; }
    });
    const [mecenatHint, setMecenatHint] = useState(() => {
        try { return localStorage.getItem('ne-mecenat-hint') === '1'; } catch { return false; }
    });
    const [loading, setLoading] = useState(false);
    const [startError, setStartError] = useState('');
    const savedReplay = opponent === 'learned' ? latestLearnedReplay() : null;

    const handleStart = async () => {
        soundManager.playSFX('click');
        soundManager.playRandomBGM();
        if (opponent === 'learned') {
            setLoading(true);
            setStartError('');
            try {
                const net = await loadLearnedPolicy();
                const seed = crypto.getRandomValues(new Uint32Array(1))[0];
                const searchSeed = searchEnabled ? crypto.getRandomValues(new Uint32Array(1))[0] : undefined;
                soundManager.setCPUMoveDelay(cpuMoveDelay);
                try { localStorage.setItem('ne-assist-mode', assist ? '1' : '0'); } catch { /* 保存できなくても始められる */ }
                onStart(4, 'glory', {
                    enabled: true, cpuPlayers: ['1', '2', '3'], difficulty: 'heuristic',
                    moveDelay: cpuMoveDelay, learned: { net, seed, selection: searchEnabled ? 'argmax' : selection, searchSeed, assist },
                });
            } catch {
                setStartError('学習AIを読み込めませんでした。もう一度お試しください。');
            } finally {
                setLoading(false);
            }
            return;
        }

        soundManager.setCPUMoveDelay(cpuMoveDelay);
        if (useCopper) {
            setLoading(true);
            setStartError('');
            try {
                const net = await loadMecenatPolicy(mecenatModel!.id);
                const hint = mecenatHint ? await loadMecenatPolicy(MECENAT_HINT_MODEL) : undefined;
                const seed = crypto.getRandomValues(new Uint32Array(1))[0];
                try { localStorage.setItem('ne-mecenat-hint', mecenatHint ? '1' : '0'); } catch { /* 保存できなくても始められる */ }
                onStart(4, 'mecenat', {
                    enabled: true, cpuPlayers: ['1', '2', '3'], difficulty: cpuDifficulty,
                    moveDelay: cpuMoveDelay, mecenatLearned: { net, seed, model: mecenatModel!.id, hint },
                });
            } catch {
                setStartError(`${mecenatModel!.nickname} を読み込めませんでした。もう一度お試しください。`);
            } finally {
                setLoading(false);
            }
            return;
        }
        if (opponent === 'cpu') {
            const cpuPlayers = Array.from({ length: numPlayers - 1 }, (_, i) => String(i + 1));
            onStart(numPlayers, version, {
                enabled: true,
                cpuPlayers,
                difficulty: cpuDifficulty,
                moveDelay: cpuMoveDelay,
            });
            return;
        }

        onStart(numPlayers, version, { enabled: false, cpuPlayers: [], difficulty: 'heuristic', moveDelay: cpuMoveDelay });
    };

    return (
        <div className="game-bg local-setup-screen" style={{ position: 'relative', display: 'flex', flexDirection: 'column' as const, overflow: 'auto' }}>
            <FullscreenToggleButton className="menu-fullscreen-toggle" />
            <div className="local-setup-title" style={{ textAlign: 'center', paddingTop: 'calc(var(--fs) * 3)', paddingBottom: 'calc(var(--fs) * 1.5)' }}>
                <h1 style={{ fontSize: 'var(--fs-4xl)', fontWeight: 900, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <IconGamepad size={'1em'} /> ローカル対戦
                </h1>
            </div>

            <div className="local-setup-content">
                <div className={`local-setup-card local-setup-card-${opponent === 'learned' ? 'learned' : 'passplay'}`}>
                    <div className="local-setup-lead">
                        <div className="local-ai-options" role="group" aria-label="対戦形式">
                            <button type="button" className="btn-ghost" aria-label={`${LEARNED_MODEL_NICKNAME} と対戦`} aria-pressed={opponent === 'learned'}
                                disabled={loading} onClick={() => setOpponent('learned')}><span className="nw">{LEARNED_MODEL_NICKNAME}</span> <span className="nw">と対戦</span></button>
                            <button type="button" className="btn-ghost" aria-label="CPU と対戦" aria-pressed={opponent === 'cpu'}
                                disabled={loading} onClick={() => setOpponent('cpu')}><span className="nw">CPU</span> <span className="nw">と対戦</span></button>
                            <button type="button" className="btn-ghost" aria-label="みんなで対戦" aria-pressed={opponent === 'passplay'}
                                disabled={loading} onClick={() => setOpponent('passplay')}><span className="nw">みんなで</span><span className="nw">対戦</span></button>
                        </div>
                        {opponent === 'learned' ? (
                            <div className="local-ai-summary">
                                <span className="local-ai-badge">Glory・4人戦 · AI {LEARNED_MODEL_NICKNAME}</span>
                                <p className="local-ai-matchup">P1があなた、P2〜P4が強化学習AI「{LEARNED_MODEL_NICKNAME}」です。</p>
                                {savedReplay && <button type="button" className="btn-ghost local-replay-btn" onClick={() => downloadLearnedReplay(savedReplay)}>
                                    前の対局ログを書き出す
                                </button>}
                            </div>
                        ) : opponent === 'cpu' ? (
                            <div className="local-ai-summary">
                                <span className="local-ai-badge">CPU対戦 · Basic / Mécénat / Glory</span>
                                <p className="local-ai-matchup">P1があなた、P2〜P{numPlayers}がCPUです。メセナや基本版も1人で遊べます。</p>
                            </div>
                        ) : (
                            <div className="local-ai-summary">
                                <span className="local-ai-badge">オフライン対戦</span>
                                <p className="local-ai-matchup">1台の端末を順番に回して、人間同士で遊びます。</p>
                            </div>
                        )}
                    </div>

                    {opponent === 'learned' ? (
                        <div className="local-ai-settings">
                            <div className="local-field">
                                <span className="local-field-label">AIの強さ</span>
                                <div className="local-seg-row" role="group" aria-label="探索モード">
                                    <button type="button" className="btn-ghost" aria-label="速い（探索なし）" aria-pressed={!searchEnabled}
                                        disabled={loading} onClick={() => setSearchEnabled(false)}><span className="nw">速い</span><span className="nw">（探索なし）</span></button>
                                    <button type="button" className="btn-ghost" aria-label="強い（先読みあり）" aria-pressed={searchEnabled}
                                        disabled={loading} onClick={() => setSearchEnabled(true)}><span className="nw">強い</span><span className="nw">（先読みあり）</span></button>
                                </div>
                            </div>
                            {searchEnabled ? (
                                <p className="local-ai-note">労働者を置く前に先を読みます。研究版と局面が合わない手番では、探索なしで打ちます。</p>
                            ) : (
                                <label className="local-field">
                                    <span className="local-field-label">AIの手の選び方</span>
                                    <select value={selection} aria-label="AIの手の選び方" onChange={event => setSelection(event.target.value as LearnedSelection)}>
                                        <option value="argmax">最有力の手を選ぶ</option>
                                        <option value="sample">評価に応じて抽選する</option>
                                    </select>
                                </label>
                            )}
                            <div className="local-field">
                                <span className="local-field-label">上達モード</span>
                                <div className="local-seg-row" role="group" aria-label="上達モード">
                                    <button type="button" className="btn-ghost" aria-pressed={!assist}
                                        disabled={loading} onClick={() => setAssist(false)}>オフ</button>
                                    <button type="button" className="btn-ghost" aria-pressed={assist}
                                        disabled={loading} onClick={() => setAssist(true)}>オン</button>
                                </div>
                                {assist && <p className="local-ai-note">候補のカードに勝率が出ます。一手ごとの判定と、対局後の振り返りもあります。</p>}
                            </div>
                            <label className="local-field">
                                <span className="local-field-label-row">
                                    <span>AIの追加待ち時間</span>
                                    <strong>{(cpuMoveDelay / 1000).toFixed(2).replace(/\.?0+$/, '')}秒</strong>
                                </span>
                                <input type="range" min={0} max={2000} step={50} value={cpuMoveDelay}
                                    onChange={event => setCpuMoveDelay(Number(event.target.value))} />
                            </label>
                        </div>
                    ) : (
                        <div className="local-passplay-settings">
                            <div className="local-field">
                                <span className="local-field-label">プレイヤー数</span>
                                <div className="local-seg-row" role="group" aria-label="プレイヤー数">
                                    {[2, 3, 4].map(n => (
                                        <button key={n} type="button" className="btn-ghost" aria-pressed={useCopper ? n === 4 : numPlayers === n}
                                            disabled={useCopper && n !== 4}
                                            onClick={() => { soundManager.playSFX('click'); setNumPlayers(n); }}>{n}人</button>
                                    ))}
                                </div>
                            </div>
                            <div className="local-field">
                                <span className="local-field-label">ゲームバージョン</span>
                                <div className="local-seg-row" role="group" aria-label="ゲームバージョン">
                                    <button type="button" className="btn-ghost" aria-label="Basic（基本）" aria-pressed={version === 'base'}
                                        onClick={() => { soundManager.playSFX('click'); setVersion('base'); }}><span className="nw">Basic</span><span className="nw">（基本）</span></button>
                                    <button type="button" className="btn-ghost" aria-label="Mécénat（メセナ）" aria-pressed={version === 'mecenat'}
                                        onClick={() => { soundManager.playSFX('click'); setVersion('mecenat'); }}><span className="nw">Mécénat</span><span className="nw">（メセナ）</span></button>
                                    <button type="button" className="btn-ghost" aria-label="Glory（拡張）" aria-pressed={version === 'glory'}
                                        onClick={() => { soundManager.playSFX('click'); setVersion('glory'); }}><span className="nw">Glory</span><span className="nw">（拡張）</span></button>
                                </div>
                            </div>
                            {opponent === 'cpu' && version === 'mecenat' && (
                                <div className="local-field">
                                    <span className="local-field-label">メセナの相手（強さ）</span>
                                    <div className="local-seg-row local-seg-strength" role="group" aria-label="メセナの相手">
                                        {([
                                            ['classic', 'やさしい', '従来のCPU'],
                                            ['copper', 'ふつう', MECENAT_MODELS.copper.nickname],
                                            ['bronze', '強い', MECENAT_MODELS.bronze.nickname],
                                        ] as const).map(([id, level, name]) => (
                                            <button key={id} type="button" className="btn-ghost" aria-label={`${level}：${name}`} aria-pressed={mecenatOpponent === id}
                                                disabled={loading} onClick={() => { soundManager.playSFX('click'); setMecenatOpponent(id); }}>
                                                <span className="seg-level">{level}</span><span className="seg-name">{name}</span>
                                            </button>
                                        ))}
                                    </div>
                                    {mecenatModel && <p className="local-ai-note">P2〜P4を強化学習AI「{mecenatModel.nickname}」が打ちます。4人戦で遊びます。{mecenatModel.id === 'bronze' && 'Copper を学習で鍛え直した、いちばん強い相手です。'}</p>}
                                    {mecenatModel && (
                                        <div className="local-field">
                                            <span className="local-field-label">AI のヒント</span>
                                            <div className="local-seg-row" role="group" aria-label="AI のヒント">
                                                <button type="button" className="btn-ghost" aria-pressed={!mecenatHint}
                                                    disabled={loading} onClick={() => setMecenatHint(false)}>オフ</button>
                                                <button type="button" className="btn-ghost" aria-pressed={mecenatHint}
                                                    disabled={loading} onClick={() => setMecenatHint(true)}>オン</button>
                                            </div>
                                            {mecenatHint && <p className="local-ai-note">あなたの手番に、{MECENAT_MODELS[MECENAT_HINT_MODEL].nickname} が選びそうな手を3つ、推奨度つきで出します。先読みはしない「AI の直感」なので、勝率ではありません。</p>}
                                        </div>
                                    )}
                                </div>
                            )}
                            {opponent === 'cpu' && (
                                <>
                                    {!useCopper && <div className="local-field">
                                        <span className="local-field-label">CPUの強さ</span>
                                        <div className="local-seg-row" role="group" aria-label="CPUの強さ">
                                            <button type="button" className="btn-ghost" aria-pressed={cpuDifficulty === 'random'}
                                                onClick={() => { soundManager.playSFX('click'); setCpuDifficulty('random'); }}>標準</button>
                                            <button type="button" className="btn-ghost" aria-pressed={cpuDifficulty === 'heuristic'}
                                                onClick={() => { soundManager.playSFX('click'); setCpuDifficulty('heuristic'); }}>上級</button>
                                            <button type="button" className="btn-ghost" aria-pressed={cpuDifficulty === 'strategic'}
                                                onClick={() => { soundManager.playSFX('click'); setCpuDifficulty('strategic'); }}>戦略</button>
                                        </div>
                                    </div>}
                                    <label className="local-field">
                                        <span className="local-field-label-row">
                                            <span>CPUの追加待ち時間</span>
                                            <strong>{(cpuMoveDelay / 1000).toFixed(2).replace(/\.?0+$/, '')}秒</strong>
                                        </span>
                                        <input type="range" min={0} max={2000} step={50} value={cpuMoveDelay}
                                            onChange={event => setCpuMoveDelay(Number(event.target.value))} />
                                    </label>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div className="local-setup-actions">
                {startError && (opponent === 'learned' || useCopper) && <p role="alert">{startError}</p>}
                <button type="button" onClick={handleStart} disabled={loading} className="local-setup-start">
                    {loading ? `${useCopper ? mecenatModel!.nickname : LEARNED_MODEL_NICKNAME} を読み込み中…` : 'ゲーム開始'}
                </button>
                <button type="button" className="btn-ghost local-setup-back" disabled={loading} onClick={() => { soundManager.playSFX('click'); onBack(); }}>
                    ← メニューに戻る
                </button>
            </div>
        </div>
    );
}

// ============================================================
// オンラインメニュー（ホスト/ゲスト選択）
// ============================================================
function OnlineMenuScreen({ onHost, onJoin, onBack }: { onHost: () => void; onJoin: () => void; onBack: () => void }) {
    return (
        <div className="game-bg local-setup-screen phone-text" style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100dvh', padding: 16 }}>
            <FullscreenToggleButton className="menu-fullscreen-toggle" />
            <div className="animate-slide-up" style={{ maxWidth: 420, width: '100%' }}>
                <div className="local-setup-title" style={{ textAlign: 'center', marginBottom: 20 }}>
                    <LogoFactory size={"calc(var(--fs) * 5.2)"} color="#d9b45f" />
                    <h1 style={{ fontSize: 'var(--fs-4xl)', fontWeight: 800, marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><IconGlobe size={'1em'} /> オンライン対戦</h1>
                    <p style={{ color: '#a89c86', fontSize: 'var(--fs-xl2)', marginTop: 4 }}>PeerJS P2P接続</p>
                </div>
                <div className="local-setup-card" style={{ padding: 20, display: 'flex', flexDirection: 'column' as const, gap: 12, width: '100%' }}>
                    <button type="button" onClick={onHost} className="local-setup-start" style={{ width: '100%', padding: '12px 0' }}>
                        <IconHome size={'1em'} /> ゲームを作成（ホスト）
                    </button>
                    <button type="button" onClick={onJoin} className="local-setup-back" style={{ width: '100%', padding: '12px 0' }}>
                        <IconLink size={'1em'} /> ゲームに参加
                    </button>
                    <button type="button" onClick={onBack} style={{
                        background: 'none', border: 'none', color: '#a89c86',
                        cursor: 'pointer', fontSize: 'var(--fs-xl2)', marginTop: 4, minHeight: 44,
                    }}>
                        ← メニューに戻る
                    </button>
                </div>
            </div>
        </div>
    );
}

// ============================================================
// ホストロビー（P2P）— ゲーム設定統合 + Glory対応
// ============================================================
function HostLobby({ onBack }: { onBack: () => void }) {
    const [peerID, setPeerID] = useState<string>('');
    const [status, setStatus] = useState('PeerJS初期化中...');
    // ゲーム設定
    const [numPlayers, setNumPlayers] = useState(2);
    const [version, setVersion] = useState<GameVersion>('base');
    const [hostName, setHostName] = useState(() => loadStoredPlayerName(HOST_NAME_STORAGE_KEY));
    // ホスト自身のオートプレイ
    const [autoPlay, setAutoPlay] = useState(false);
    const [difficulty, setDifficulty] = useState<AIDifficulty>('heuristic');
    const [cpuMoveDelay, setCpuMoveDelay] = useState(soundManager.getSettings().cpuMoveDelay);

    const [connectedPlayers, setConnectedPlayers] = useState<Record<string, LobbyPlayerInfo>>({});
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
    const hostNameRef = useRef(hostName);

    useEffect(() => {
        numPlayersRef.current = numPlayers;
    }, [numPlayers]);

    useEffect(() => {
        versionRef.current = version;
    }, [version]);

    useEffect(() => {
        gameStartedRef.current = gameStarted;
    }, [gameStarted]);

    useEffect(() => {
        hostStateRef.current = hostState;
    }, [hostState]);

    useEffect(() => {
        hostNameRef.current = hostName;
    }, [hostName]);

    useEffect(() => {
        localStorage.setItem(HOST_NAME_STORAGE_KEY, hostName);
    }, [hostName]);

    useEffect(() => {
        setStatus(peerSeed === 0 ? 'PeerJS接続中...' : 'ルームIDを再取得しています…');
        const peer = new Peer(toInternalRoomId(hostRoomToken), iceConfig);
        peerRef.current = peer;

        peer.on('open', (id) => {
            setPeerID(extractRoomToken(id));
            setStatus('接続待機中');
        });

        peer.on('error', (err) => {
            if (err.type === 'unavailable-id') {
                setHostRoomToken(generateRoomToken());
                setPeerSeed(seed => seed + 1);
                return;
            }
            setStatus(`エラー: ${err.type}`);
        });

        peer.on('connection', (conn) => {
            let assignedPid: string | null = null;
            let assignedSessionToken = '';

            const assignGuest = (sessionToken: string, tabToken: string, guestName: string) => {
                const normalizedName = normalizePlayerName(guestName, defaultPlayerName(assignedPid ?? '1'));
                const assignment = resolveGuestAssignment({
                    requestedSessionToken: sessionToken,
                    tabToken,
                    currentConnection: conn,
                    sessionRegistry: sessionRegistryRef.current,
                    connections: connectionsRef.current,
                    numPlayers: numPlayersRef.current,
                    gameStarted: gameStartedRef.current,
                    createSessionToken: generateGuestSessionToken,
                });
                const pid = assignment.pid;

                if (!pid) {
                    conn.send({ type: 'rejected', reason: 'ロビーが満員です' });
                    conn.close();
                    return null;
                }

                if (assignment.replacedConnection) {
                    try {
                        assignment.replacedConnection.close();
                    } catch {
                        // ignore connection cleanup failure and continue with reconnection
                    }
                }

                assignedPid = pid;
                assignedSessionToken = assignment.sessionToken;
                const info: LobbyPlayerInfo = { pid, name: normalizePlayerName(normalizedName, defaultPlayerName(pid)) };
                sessionRegistryRef.current.set(assignment.sessionToken, info);
                connectionsRef.current.set(pid, conn);
                activeTabTokensRef.current.set(pid, assignment.tabToken);
                setConnectedPlayers(prev => ({ ...prev, [pid]: info }));
                conn.send({ type: 'assigned', playerID: pid, sessionToken: assignment.sessionToken, tabToken: assignment.tabToken });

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
                                Array.from(sessionRegistryRef.current.values()).map((info): [string, LobbyPlayerInfo] => [info.pid, info])
                            )
                        );
                    conn.send({ type: 'gameStart', numPlayers: numPlayersRef.current, version: currentVersion, playerNames: currentPlayerNames });
                    if (currentState) {
                        conn.send({ type: 'state', G: currentState.G, ctx: currentState.ctx });
                    }
                }

                return pid;
            };

            conn.on('open', () => {
                setStatus('ゲスト接続待機中');
            });

            conn.on('data', (data: any) => {
                if (data.type === 'hello') {
                    const nextName = normalizePlayerName(String(data.name ?? ''), defaultPlayerName(assignedPid ?? '1'));
                    if (!assignedPid) {
                        assignGuest(String(data.sessionToken ?? ''), String(data.tabToken ?? ''), nextName);
                        return;
                    }
                    const info: LobbyPlayerInfo = { pid: assignedPid, name: normalizePlayerName(nextName, defaultPlayerName(assignedPid)) };
                    if (assignedSessionToken) {
                        sessionRegistryRef.current.set(assignedSessionToken, info);
                    }
                    setConnectedPlayers(prev => ({ ...prev, [assignedPid!]: info }));
                    return;
                }

                if (!assignedPid) return;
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

            conn.on('close', () => {
                if (!assignedPid) return;
                if (connectionsRef.current.get(assignedPid) === conn) {
                    connectionsRef.current.delete(assignedPid);
                    activeTabTokensRef.current.delete(assignedPid);
                    setConnectedPlayers(prev => {
                        const next = { ...prev };
                        delete next[assignedPid!];
                        return next;
                    });
                }
            });
        });

        return () => {
            if (peerRef.current === peer) peerRef.current = null;
            peer.destroy();
        };
    }, [hostRoomToken, peerSeed]);

    // ゲーム開始
    const startGame = useCallback(() => {
        const playerNames = buildPlayerNames(numPlayers, hostName, connectedPlayers);
        // Glory対応: setupDataにversionを渡すためのラッパー
        const gameWithVersion = {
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

        // 状態変更の購読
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

        // ゲーム開始を全クライアントに通知（バージョン情報も送信）
        for (const [, conn] of connectionsRef.current) {
            conn.send({ type: 'gameStart', numPlayers, version, playerNames });
        }

        soundManager.playRandomBGM();
        setGameStarted(true);
        setShowStartNotification(true);
    }, [connectedPlayers, hostName, numPlayers, version]);



    // ホストのmoves（プロキシ）
    // 常にctx.currentPlayerのclientからmoveを発行
    // endTurnでctx.currentPlayerがcurrentPlayerIndexと同期されるため、常に正しいclientを選択
    const hostMoves = useMemo(() => {
        if (!gameStarted || !clientsRef.current[0]) return {};
        return new Proxy({}, {
            get: (_target, name: string) => {
                return (...args: any[]) => {
                    const client = clientsRef.current[0];
                    // P2P同時操作対応: payday/cleanupではホスト自身のclient(0)からMoveを発行
                    if (client?.moves[name]) client.moves[name](...args);
                };
            },
        });
    }, [gameStarted]);

    // ゲーム画面
    if (gameStarted && hostState) {
        // ホストオートプレイ: ホスト自身をCPUとして扱う
        const cpuConf = autoPlay
            ? { enabled: true, cpuPlayers: ['0'], difficulty, moveDelay: cpuMoveDelay }
            : undefined;
        return (
            <>
                {showStartNotification && (
                    <StartNotification
                        playerName={getResolvedPlayerName(hostState.G.playerNames, '0')}
                        startPlayerName={getResolvedPlayerName(hostState.G.playerNames, hostState.G.startPlayer)}
                        onDismiss={() => setShowStartNotification(false)}
                    />
                )}
                <Board {...{ G: hostState.G, ctx: hostState.ctx, moves: hostMoves, playerID: '0', cpuConfig: cpuConf } as any} />
            </>
        );
    }

    const connectedGuestCount = Object.keys(connectedPlayers).length;
    const humanSlots = connectedGuestCount + 1; // +1 はホスト
    const canStart = humanSlots >= numPlayers;
    const missingCount = numPlayers - humanSlots;
    const hostDisplayName = normalizePlayerName(hostName, defaultPlayerName(0));
    const handleSetLobbyNumPlayers = (nextNumPlayers: number) => {
        setNumPlayers(Math.max(nextNumPlayers, connectedGuestCount + 1));
    };

    return (
        <div className="game-bg phone-text" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', padding: 16, overflowY: 'auto' }}>
            <div className="animate-slide-up" style={{ maxWidth: 480, width: '100%' }}>
                <div style={{ textAlign: 'center', marginBottom: 24 }}>
                    <LogoFactory size={"calc(var(--fs) * 6.67)"} color="var(--gold)" />
                    <h1 style={{ fontSize: 'var(--fs-4xl)', fontWeight: 900, color: 'var(--text-primary)', marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><IconHome size={'1em'} /> ホストロビー</h1>
                </div>

                <div className="glass-card" style={{ padding: 24, marginBottom: 16 }}>
                    {/* ステータスとPeer ID */}
                    <div style={{ marginBottom: 16 }}>
                        <span style={{ color: 'var(--text-secondary)', fontSize: 'var(--fs-xl2)' }}>ステータス: </span>
                        <span style={{ color: 'var(--teal)', fontSize: 'var(--fs-xl3)', fontWeight: 600 }}>{status}</span>
                    </div>

                    <div style={{ marginBottom: 16 }}>
                        <div style={{ color: 'var(--text-dim)', fontSize: 'var(--fs-xl)', marginBottom: 6 }}>あなたの名前</div>
                        <input
                            type="text"
                            value={hostName}
                            onChange={e => setHostName(e.target.value)}
                            placeholder="プレイヤー名を入力"
                            maxLength={20}
                            style={{
                                width: '100%',
                                background: 'rgba(255,255,255,0.05)',
                                border: '1px solid var(--glass-border)',
                                borderRadius: 12,
                                padding: '12px 16px',
                                color: 'var(--text-primary)',
                                textAlign: 'center',
                                fontSize: 'var(--fs-2xl)',
                                outline: 'none',
                            }}
                        />
                    </div>

                    {peerID && (
                        <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 16, marginBottom: 16 }}>
                            <div style={{ color: 'var(--text-dim)', fontSize: 'var(--fs-xl)', marginBottom: 6 }}>Room ID</div>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <code style={{ color: 'var(--gold)', fontSize: 'var(--fs-xl2)', fontFamily: 'monospace', flex: 1, wordBreak: 'break-all' as const }}>{peerID}</code>
                                <button onClick={() => navigator.clipboard.writeText(peerID)} style={{
                                    background: 'var(--teal)', color: '#000', border: 'none',
                                    padding: '4px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 'var(--fs-xl)', fontWeight: 700,
                                }}>
                                    <IconClipboard size={'1em'} />コピー
                                </button>
                            </div>
                        </div>
                    )}

                    {/* 接続状況 */}
                    <div style={{ marginBottom: 16 }}>
                        <span style={{ color: 'var(--text-secondary)', fontSize: 'var(--fs-xl2)' }}>接続中: </span>
                        <span style={{ color: 'var(--teal)', fontWeight: 700 }}>{humanSlots}/{numPlayers}人</span>
                        <div style={{ fontSize: 'var(--fs-xl)', color: 'var(--text-dim)', marginTop: 4 }}>
                            <div>
                                P1: {hostDisplayName}（ホスト） {autoPlay && <IconRobot size={'1em'} />}
                            </div>
                            {Array.from({ length: numPlayers - 1 }, (_, i) => {
                                const pid = String(i + 1);
                                const guest = connectedPlayers[pid];
                                return (
                                    <div key={pid}>
                                        P{i + 2}: {guest ? `${guest.name} 接続済み ✅` : '待機中...'}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* ゲーム設定（ホットシートと同一のUI、CPU設定は非表示） */}
                <div className="glass-card" style={{ padding: 24, marginBottom: 16 }}>
                    <h2 style={{ fontSize: 'var(--fs-2xl)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><IconGear size={'1em'} /> ゲーム設定</h2>
                    <GameSettingsPanel
                        numPlayers={numPlayers} setNumPlayers={handleSetLobbyNumPlayers}
                        version={version} setVersion={setVersion}
                        showCpuSettings={false}
                    />
                </div>

                {/* ホストオートプレイ */}
                <div className="glass-card" style={{ padding: 24, marginBottom: 16 }}>
                    <h2 style={{ fontSize: 'var(--fs-2xl)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><IconRobot size={'1em'} /> ホスト設定</h2>
                    <div>
                        <button onClick={() => setAutoPlay(!autoPlay)} style={{
                            width: '100%', padding: '10px', borderRadius: 10, fontWeight: 700, fontSize: 'var(--fs-xl3)',
                            background: autoPlay ? 'rgba(139, 92, 246, 0.3)' : 'rgba(255,255,255,0.05)',
                            color: autoPlay ? '#a78bfa' : 'var(--text-dim)',
                            border: autoPlay ? '1px solid rgba(139, 92, 246, 0.4)' : '1px solid rgba(255,255,255,0.1)',
                            cursor: 'pointer', transition: 'all 0.2s',
                        }}>
                            {autoPlay ? <><IconRobot size={'1em'} /> ホスト自動プレイ: ON</> : <><IconRobot size={'1em'} /> ホスト自動プレイ: OFF</>}
                        </button>
                        {autoPlay && <div style={{ fontSize: 'var(--fs-lg)', color: '#a78bfa', marginTop: 4 }}>自分の手番をCPUが自動操作します</div>}
                    </div>
                </div>

                {/* ゲーム開始ボタン */}
                <button onClick={startGame} disabled={!canStart} style={{
                    width: '100%', padding: '14px', borderRadius: 12, fontWeight: 700, fontSize: 'var(--fs-3xl)',
                    background: canStart ? 'var(--teal)' : 'rgba(255,255,255,0.05)',
                    color: canStart ? '#000' : 'var(--text-dim)',
                    border: 'none', cursor: canStart ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s',
                    boxShadow: canStart ? '0 0 15px var(--teal-glow)' : 'none',
                    marginBottom: 12,
                }}>
                    {canStart
                        ? <><IconRocket size={'1em'} /> ゲーム開始！</>
                        : `あと${missingCount}人の接続を待っています...`}
                </button>

                <button onClick={onBack} style={{
                    background: 'none', border: 'none', color: 'var(--text-dim)',
                    cursor: 'pointer', fontSize: 'var(--fs-xl2)', display: 'block', margin: '0 auto 24px',
                }}>
                    ← 戻る
                </button>
            </div>
        </div>
    );
}

// ============================================================
// ゲスト参加ロビー（P2P）
// ============================================================
function JoinLobby({ onBack }: { onBack: () => void }) {
    const [hostID, setHostID] = useState('');
    const [status, setStatus] = useState('接続準備中...');
    const [playerName, setPlayerName] = useState(() => loadStoredPlayerName(GUEST_NAME_STORAGE_KEY));
    const [tabToken] = useState(() => loadOrCreateSessionStoredValue(GUEST_TAB_STORAGE_KEY, generateGuestSessionToken));
    const [, setSessionToken] = useState('');
    const [playerID, setPlayerID] = useState<string | null>(null);
    const [gameStarted, setGameStarted] = useState(false);
    const [gameState, setGameState] = useState<{ G: GameState; ctx: Ctx } | null>(null);
    const [showStartNotification, setShowStartNotification] = useState(false);
    const [autoPlay, setAutoPlay] = useState(false);
    const [connected, setConnected] = useState(false);
    const peerRef = useRef<Peer | null>(null);
    const connRef = useRef<DataConnection | null>(null);

    useEffect(() => {
        const peer = new Peer(iceConfig);
        peerRef.current = peer;
        peer.on('open', () => setStatus('接続準備完了'));
        peer.on('error', (err) => setStatus(`エラー: ${err.type}`));
        return () => { peer.destroy(); };
    }, []);

    useEffect(() => {
        localStorage.setItem(GUEST_NAME_STORAGE_KEY, playerName);
    }, [playerName]);

    const connect = useCallback(() => {
        const roomId = sanitizeRoomId(hostID);
        if (!peerRef.current || !roomId.trim()) return;
        const nextSessionToken = loadOrCreateGuestSessionTokenForRoom(roomId, generateGuestSessionToken);
        setSessionToken(nextSessionToken);
        setConnected(true);
        setStatus('ホストに接続中...');

        if (connRef.current && connRef.current.open) {
            connRef.current.close();
        }
        const conn = peerRef.current.connect(toInternalRoomId(roomId.trim()));
        connRef.current = conn;

        conn.on('open', () => {
            conn.send({ type: 'hello', name: playerName.trim(), sessionToken: nextSessionToken, tabToken });
            setStatus('接続完了、ゲーム開始を待機中...');
        });

        conn.on('data', (data: any) => {
            switch (data.type) {
                case 'rejected':
                    setStatus(data.reason || '接続を拒否されました');
                    setConnected(false);
                    conn.close();
                    break;
                case 'assigned':
                    setPlayerID(data.playerID);
                    if (data.sessionToken) {
                        const assignedSessionToken = String(data.sessionToken);
                        persistGuestSessionTokenForRoom(roomId, assignedSessionToken);
                        setSessionToken(assignedSessionToken);
                    }
                    setStatus(`P${parseInt(data.playerID) + 1}として接続完了。ゲーム開始を待機中...`);
                    break;
                case 'gameStart':
                    setGameStarted(true);
                    setShowStartNotification(true);
                    break;
                case 'state':
                    setGameState({ G: data.G, ctx: data.ctx });
                    break;
            }
        });

        conn.on('close', () => {
            setStatus(prev => (prev.includes('拒否') || prev.includes('満員')) ? prev : 'ホストとの接続が切断されました');
            setConnected(false);
            setGameStarted(false);
            connRef.current = null;
        });

        conn.on('error', (err) => {
            setStatus(`接続エラー: ${err.type}`);
            setConnected(false);
            connRef.current = null;
        });
    }, [hostID, playerName, tabToken]);

    // ゲスト側のmovesプロキシ（ホストへ転送）
    const remoteMoves = useMemo(() => {
        if (!connRef.current || !playerID) return {};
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

    // ゲーム画面
    if (gameStarted && gameState && playerID) {
        const cpuConf = autoPlay ? { enabled: true, cpuPlayers: [playerID], difficulty: 'heuristic' as const, moveDelay: 500 } : undefined;
        return (
            <>
                {showStartNotification && (
                    <StartNotification
                        playerName={getResolvedPlayerName(gameState.G.playerNames, playerID)}
                        startPlayerName={getResolvedPlayerName(gameState.G.playerNames, gameState.G.startPlayer)}
                        onDismiss={() => setShowStartNotification(false)}
                    />
                )}
                <Board {...{ G: gameState.G, ctx: gameState.ctx, moves: remoteMoves, playerID, cpuConfig: cpuConf } as any} />
            </>
        );
    }

    // 参加画面
    return (
        <div className="game-bg phone-text" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', padding: 16 }}>
            <FullscreenToggleButton className="menu-fullscreen-toggle" />
            <div className="animate-slide-up" style={{ maxWidth: 420, width: '100%' }}>
                <div className="glass-card" style={{ padding: 24, textAlign: 'center' }}>
                    <h1 style={{ fontSize: 'var(--fs-4xl)', fontWeight: 900, color: 'var(--gold)', marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><IconLink size={'1em'} /> ゲームに参加</h1>

                    <div style={{ marginBottom: 16 }}>
                        <span style={{ color: 'var(--text-secondary)', fontSize: 'var(--fs-xl2)' }}>ステータス: </span>
                        <span style={{ color: 'var(--teal)', fontSize: 'var(--fs-xl3)', fontWeight: 600 }}>{status}</span>
                    </div>

                    <input
                        type="text"
                        value={playerName}
                        onChange={e => setPlayerName(e.target.value)}
                        placeholder="あなたの名前"
                        maxLength={20}
                        style={{
                            width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)',
                            borderRadius: 12, padding: '12px 16px', color: 'var(--text-primary)',
                            textAlign: 'center', fontSize: 'var(--fs-2xl)',
                            marginBottom: 12, outline: 'none',
                        }}
                    />

                    <input
                        type="tel"
                        value={hostID}
                        onChange={e => setHostID(sanitizeRoomId(e.target.value))}
                        placeholder="Room ID"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={ROOM_ID_LENGTH}
                        enterKeyHint="done"
                        autoComplete="off"
                        autoCapitalize="characters"
                        style={{
                            width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)',
                            borderRadius: 12, padding: '12px 16px', color: 'var(--text-primary)',
                            textAlign: 'center', fontFamily: 'monospace', fontSize: 'var(--fs-2xl)',
                            marginBottom: 12, outline: 'none',
                        }}
                    />

                    {/* CPUオートプレイ切替（接続前のみ表示） */}
                    {!connected && (
                        <div style={{ marginBottom: 12 }}>
                            <button onClick={() => setAutoPlay(!autoPlay)} style={{
                                width: '100%', padding: '10px', borderRadius: 10, fontWeight: 700, fontSize: 'var(--fs-xl3)',
                                background: autoPlay ? 'rgba(139, 92, 246, 0.3)' : 'rgba(255,255,255,0.05)',
                                color: autoPlay ? '#a78bfa' : 'var(--text-dim)',
                                border: autoPlay ? '1px solid rgba(139, 92, 246, 0.4)' : '1px solid rgba(255,255,255,0.1)',
                                cursor: 'pointer', transition: 'all 0.2s',
                            }}>
                                {autoPlay ? <><IconRobot size={'1em'} /> CPUオートプレイ: ON</> : <><IconRobot size={'1em'} /> CPUオートプレイ: OFF</>}
                            </button>
                            {autoPlay && <div style={{ fontSize: 'var(--fs-lg)', color: '#a78bfa', marginTop: 4 }}>自分の手番をCPUが自動操作します</div>}
                        </div>
                    )}

                    <button onClick={connect} disabled={!hostID.trim() || connected} style={{
                        width: '100%', padding: '12px', borderRadius: 12, fontWeight: 700, fontSize: 'var(--fs-3xl)',
                        background: (hostID.trim() && !connected) ? 'var(--teal)' : 'rgba(255,255,255,0.05)',
                        color: (hostID.trim() && !connected) ? '#000' : 'var(--text-dim)',
                        border: 'none', cursor: (hostID.trim() && !connected) ? 'pointer' : 'not-allowed',
                        transition: 'all 0.2s',
                    }}>
                        {connected ? <><IconCheck size={'1em'} /> 接続済み</> : <><IconLink size={'1em'} /> 接続する</>}
                    </button>

                    <button onClick={onBack} style={{
                        background: 'none', border: 'none', color: 'var(--text-dim)',
                        cursor: 'pointer', fontSize: 'var(--fs-xl2)', marginTop: 12,
                    }}>
                        ← 戻る
                    </button>
                </div>
            </div>
        </div>
    );
}

// ============================================================
// App メイン
// ============================================================
export default function App() {
    useEffect(startLearnedReplayUpload, []);
    const [screen, setScreen] = useState<Screen>('menu');
    const [config, setConfig] = useState<{ numPlayers: number; version: GameVersion; cpuConfig: CPUConfig; previousReplay?: string } | null>(null);

    // テーマ切り替え（localStorage永続化・5テーマ対応）
    const [theme, setTheme] = useState<ThemeName>(() => {
        return resolveInitialTheme(localStorage);
    });
    // スマホ横向きは、選んだテーマに関係なく専用の見た目（紙版の絵）で遊ぶ。
    // 向きが変わったときの切り替えは Board 側で行う（ここで state を持つと、対戦中に App が描き直されて対戦が最初からになるため）
    useLayoutEffect(() => {
        const appliedTheme: ThemeName = matchesPhoneUi() ? 'paper' : theme;
        const titleBackgroundAsset = getThemeBackgroundAsset(appliedTheme, 'title');
        const gameBackgroundAsset = getThemeBackgroundAsset(appliedTheme, 'game');
        if (appliedTheme === 'default') {
            delete document.documentElement.dataset.theme;
        } else {
            document.documentElement.dataset.theme = appliedTheme;
        }
        if (titleBackgroundAsset) {
            document.documentElement.style.setProperty('--theme-title-bg-image', `url('${import.meta.env.BASE_URL}${titleBackgroundAsset}')`);
        } else {
            document.documentElement.style.removeProperty('--theme-title-bg-image');
        }
        if (gameBackgroundAsset) {
            document.documentElement.style.setProperty('--theme-game-bg-image', `url('${import.meta.env.BASE_URL}${gameBackgroundAsset}')`);
        } else {
            document.documentElement.style.removeProperty('--theme-game-bg-image');
        }
    }, [theme]);
    useEffect(() => {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
    }, [theme]);
    // ローカルゲーム開始
    const handleStartLocal = (numPlayers: number, version: GameVersion, cpuConfig: CPUConfig) => {
        setConfig({ numPlayers, version, cpuConfig });
        setScreen('playing');
    };

    useEffect(() => {
        const shouldWarnBeforeUnload = screen === 'playing' || screen === 'host' || screen === 'join';
        if (!shouldWarnBeforeUnload) return;
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [screen]);

    // 画面ルーティング
    switch (screen) {
        case 'menu':
            return <MainMenuScreen onLocal={() => setScreen('local_setup')} onOnline={() => setScreen('online_menu')} onRules={() => setScreen('rules')} onGallery={() => setScreen('card_gallery')} theme={matchesPhoneUi() ? 'paper' : theme} onThemeChange={setTheme} />;
        case 'rules':
            return <RulesScreen onBack={() => setScreen('menu')} />;
        case 'card_gallery':
            return <CardGallery onBack={() => setScreen('menu')} />;
        case 'local_setup':
            return <LocalSetupScreen onStart={handleStartLocal} onBack={() => setScreen('menu')} />;
        case 'online_menu':
            return <OnlineMenuScreen onHost={() => setScreen('host')} onJoin={() => setScreen('join')} onBack={() => setScreen('menu')} />;
        case 'host':
            return <HostLobby onBack={() => setScreen('online_menu')} />;
        case 'join':
            return <JoinLobby onBack={() => setScreen('online_menu')} />;
        case 'playing': {
            if (!config) return null;
            const rematch = (previousReplay?: string) => {
                const { cpuConfig } = config;
                const learned = cpuConfig.learned;
                const mecenat = cpuConfig.mecenatLearned;
                if (mecenat) {
                    const randomSeed = crypto.getRandomValues(new Uint32Array(1))[0];
                    const seed = randomSeed === mecenat.seed ? (randomSeed + 1) >>> 0 : randomSeed;
                    setConfig({ ...config, cpuConfig: { ...cpuConfig, mecenatLearned: { ...mecenat, seed } } });
                    return;
                }
                if (!learned) {
                    setConfig({ ...config });
                    return;
                }
                const randomSeed = crypto.getRandomValues(new Uint32Array(1))[0];
                const seed = randomSeed === learned.seed ? (randomSeed + 1) >>> 0 : randomSeed;
                const searchSeed = learned.searchSeed === undefined ? undefined : crypto.getRandomValues(new Uint32Array(1))[0];
                setConfig({ ...config, cpuConfig: { ...cpuConfig, learned: { ...learned, seed, searchSeed, retry: undefined } }, previousReplay });
            };
            const retry = (actions: NonNullable<GameState['learnedMatch']>['actions']) => {
                const learned = config.cpuConfig.learned;
                if (!learned) return;
                setConfig({ ...config, cpuConfig: { ...config.cpuConfig, learned: { ...learned, retry: actions } } });
            };
            const BoardWithCPU = (props: any) => <Board {...props} cpuConfig={config.cpuConfig}
                onRematch={rematch} onRetry={config.cpuConfig.learned ? retry : undefined}
                onExit={() => setScreen('menu')} previousReplay={config.previousReplay} />;

            // ゲーム初期化時にversionを渡すためのラッパー
            const learnedConfig = config.cpuConfig.learned;
            const gameWithVersion = learnedConfig
                ? createLearnedGame(learnedConfig.seed, learnedConfig.selection, learnedConfig.searchSeed,
                    { assist: learnedConfig.assist, retryFrom: learnedConfig.retry?.length })
                : config.cpuConfig.mecenatLearned
                ? {
                    ...NationalEconomy,
                    setup: (ctx: any) => {
                        // メセナの学習AI戦：研究側と同じ配り方（dealSeed）。対局ログの最初に、使ったモデルとハッシュを残す
                        const { seed, model } = config.cpuConfig.mecenatLearned!;
                        const G = NationalEconomy.setup!(ctx, { version: 'mecenat', dealSeed: seed });
                        G.log.unshift({ round: G.round, text: mecenatModelLogText(seed, model) });
                        return G;
                    },
                }
                : {
                    ...NationalEconomy,
                    setup: (ctx: any) => NationalEconomy.setup!(ctx, { version: config.version }),
                };

            // やり直し：記録した手で途中まで進めた状態を、最初の状態として差し込む
            let enhancer: any;
            if (learnedConfig?.retry) {
                const preloaded = buildRetryState(gameWithVersion as any, learnedConfig.retry);
                enhancer = (createStore: any) => (reducer: any, _initial: any, enh: any) => createStore(reducer, preloaded, enh);
            }
            const NationalEconomyClient = Client({
                game: gameWithVersion,
                board: BoardWithCPU,
                numPlayers: config.numPlayers,
                debug: false,
                ...(enhancer ? { enhancer } : {}),
            });

            return <NationalEconomyClient />;
        }
    }
}
