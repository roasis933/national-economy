// ============================================================
// LocalSetup.tsx — ローカル対戦設定画面（紙の質感・1画面完結）
// ============================================================
import { useEffect, useRef, useState } from 'react';
import type { AIDifficulty } from './bots';
import type { GameVersion } from './types';
import type { CPUConfig } from './App';
import { soundManager } from './SoundManager';
import {
    downloadLearnedReplay,
    latestLearnedReplay,
    LEARNED_MODEL_NICKNAME,
    loadLearnedPolicy,
    type LearnedSelection,
} from './learnedMatch';
import { loadMecenatPolicy, MECENAT_MODELS, type MecenatModelId } from './mecenatModel';
import { Desk } from './Desk';
import { Meeple, seatColor } from './phone/PhoneIcons';
import './localSetup.css';

// ============================================================
// 型・定数
// ============================================================
type SeatRole = 'human' | AIDifficulty;
type OpponentMode = 'learned' | 'seats';
type SeatTuple = [SeatRole, SeatRole, SeatRole, SeatRole];

interface SavedLocalSetup {
    version: GameVersion;
    numPlayers: 2 | 3 | 4;
    opponentMode: OpponentMode;
    seats: SeatTuple;
    lastCpuSeats: SeatTuple;
    mecenatModel: MecenatModelId;
    garnetSearch: boolean;
    garnetSelection: LearnedSelection;
    garnetAssist: boolean;
    mecenatAssist: boolean;
    cpuMoveDelay: number;
}

const LOCAL_SETUP_STORAGE_KEY = 'ne-local-setup-v1';
const LEGACY_GLORY_ASSIST_KEY = 'ne-assist-mode';
const LEGACY_MECENAT_ASSIST_KEY = 'ne-mecenat-assist';
const LEGACY_CPU_DELAY_KEY = 'ne_cpu_delay';

const DEFAULT_CPU_SEATS: SeatTuple = ['human', 'heuristic', 'heuristic', 'heuristic'];
const ALL_HUMAN_SEATS: SeatTuple = ['human', 'human', 'human', 'human'];

const EDITIONS: ReadonlyArray<{
    id: GameVersion;
    name: string;
    ja: string;
    backImg: string;
    ariaLabel: string;
}> = [
    {
        id: 'base',
        name: 'Basic',
        ja: '無印',
        backImg: 'cards/paper_png/common/progress_back.png',
        ariaLabel: 'Basic（無印）',
    },
    {
        id: 'mecenat',
        name: 'Mécénat',
        ja: 'メセナ',
        backImg: 'cards/paper_png/common/mecenat_back.png',
        ariaLabel: 'Mécénat（メセナ）',
    },
    {
        id: 'glory',
        name: 'Glory',
        ja: 'グローリー',
        backImg: 'cards/paper_png/common/glory_back.png',
        ariaLabel: 'Glory（グローリー）',
    },
];

const CLASSIC_DIFFICULTIES: ReadonlyArray<{ id: AIDifficulty; label: string }> = [
    { id: 'random', label: '標準' },
    { id: 'heuristic', label: '上級' },
    { id: 'strategic', label: '戦略' },
];

const SEAT_ROLES: ReadonlyArray<{ id: SeatRole; label: string }> = [
    { id: 'human', label: '人間' },
    ...CLASSIC_DIFFICULTIES,
];

// ============================================================
// 前回設定の検証・保存・復元
// ============================================================
function isGameVersion(value: unknown): value is GameVersion {
    return value === 'base' || value === 'mecenat' || value === 'glory';
}

function isPlayerCount(value: unknown): value is 2 | 3 | 4 {
    return value === 2 || value === 3 || value === 4;
}

function isSeatRole(value: unknown): value is SeatRole {
    return value === 'human' || value === 'random' || value === 'heuristic' || value === 'strategic';
}

function isMecenatModelId(value: unknown): value is MecenatModelId {
    return value === 'copper' || value === 'bronze';
}

function isLearnedSelection(value: unknown): value is LearnedSelection {
    return value === 'argmax' || value === 'sample';
}

function clampDelay(value: unknown, fallback: number): number {
    const raw = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    const clamped = Math.max(0, Math.min(2000, raw));
    return Math.round(clamped / 50) * 50;
}

function validateSeatTuple(value: unknown, fallback: SeatTuple): SeatTuple {
    if (!Array.isArray(value)) return [...fallback] as SeatTuple;
    return [0, 1, 2, 3].map(i => (isSeatRole(value[i]) ? value[i] : fallback[i])) as SeatTuple;
}

function hasAnyCpu(seats: readonly SeatRole[], count: number): boolean {
    for (let i = 0; i < count; i++) {
        if (seats[i] !== 'human') return true;
    }
    return false;
}

function readLegacyBool(key: string): boolean {
    try {
        return localStorage.getItem(key) === '1';
    } catch {
        return false;
    }
}

function hasStoredCpuDelay(): boolean {
    try {
        return localStorage.getItem(LEGACY_CPU_DELAY_KEY) !== null;
    } catch {
        return false;
    }
}

function validateSavedSetup(raw: unknown, soundDelay: number): SavedLocalSetup {
    const legacyGloryAssist = readLegacyBool(LEGACY_GLORY_ASSIST_KEY);
    const legacyMecenatAssist = readLegacyBool(LEGACY_MECENAT_ASSIST_KEY);
    const fallbackDelay = clampDelay(soundDelay, 500);

    const defaults: SavedLocalSetup = {
        version: 'glory',
        numPlayers: 4,
        opponentMode: 'learned',
        seats: [...DEFAULT_CPU_SEATS] as SeatTuple,
        lastCpuSeats: [...DEFAULT_CPU_SEATS] as SeatTuple,
        mecenatModel: 'copper',
        garnetSearch: false,
        garnetSelection: 'argmax',
        garnetAssist: legacyGloryAssist,
        mecenatAssist: legacyMecenatAssist,
        cpuMoveDelay: fallbackDelay,
    };

    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        return defaults;
    }

    const data = raw as Record<string, unknown>;
    const version: GameVersion = isGameVersion(data.version) ? data.version : defaults.version;
    const numPlayers: 2 | 3 | 4 = isPlayerCount(data.numPlayers) ? data.numPlayers : defaults.numPlayers;
    let opponentMode: OpponentMode = data.opponentMode === 'learned' || data.opponentMode === 'seats'
        ? data.opponentMode
        : defaults.opponentMode;

    // Basic には学習AIがないため席設定モードに補正する
    if (version === 'base' && opponentMode === 'learned') {
        opponentMode = 'seats';
    }

    const seats = validateSeatTuple(data.seats, defaults.seats);
    const candidateLastCpu = validateSeatTuple(data.lastCpuSeats, hasAnyCpu(seats, 4) ? seats : DEFAULT_CPU_SEATS);
    const lastCpuSeats = hasAnyCpu(candidateLastCpu, 4) ? candidateLastCpu : ([...DEFAULT_CPU_SEATS] as SeatTuple);

    const cpuMoveDelay = hasStoredCpuDelay()
        ? fallbackDelay
        : clampDelay(data.cpuMoveDelay, fallbackDelay);

    return {
        version,
        numPlayers,
        opponentMode,
        seats,
        lastCpuSeats,
        mecenatModel: isMecenatModelId(data.mecenatModel) ? data.mecenatModel : defaults.mecenatModel,
        garnetSearch: typeof data.garnetSearch === 'boolean' ? data.garnetSearch : defaults.garnetSearch,
        garnetSelection: isLearnedSelection(data.garnetSelection) ? data.garnetSelection : defaults.garnetSelection,
        garnetAssist: typeof data.garnetAssist === 'boolean' ? data.garnetAssist : legacyGloryAssist,
        mecenatAssist: typeof data.mecenatAssist === 'boolean' ? data.mecenatAssist : legacyMecenatAssist,
        cpuMoveDelay,
    };
}

function loadSavedSetup(): SavedLocalSetup {
    const soundDelay = soundManager.getSettings().cpuMoveDelay;
    try {
        const rawText = localStorage.getItem(LOCAL_SETUP_STORAGE_KEY);
        if (!rawText) return validateSavedSetup(null, soundDelay);
        return validateSavedSetup(JSON.parse(rawText), soundDelay);
    } catch {
        return validateSavedSetup(null, soundDelay);
    }
}

function persistSetup(setup: SavedLocalSetup): void {
    try {
        localStorage.setItem(LOCAL_SETUP_STORAGE_KEY, JSON.stringify(setup));
        localStorage.setItem(LEGACY_GLORY_ASSIST_KEY, setup.garnetAssist ? '1' : '0');
        localStorage.setItem(LEGACY_MECENAT_ASSIST_KEY, setup.mecenatAssist ? '1' : '0');
    } catch {
        // 保存できなくても対局の開始は妨げない
    }
}

function formatDelaySeconds(ms: number): string {
    return `${(ms / 1000).toFixed(2).replace(/\.?0+$/, '')}秒`;
}

// ============================================================
// ローカル対戦設定画面
// ============================================================
export function LocalSetupScreen({ onStart, onBack }: {
    onStart: (n: number, version: GameVersion, cpuConfig: CPUConfig) => void;
    onBack: () => void;
}) {
    const [setup, setSetup] = useState<SavedLocalSetup>(loadSavedSetup);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [startError, setStartError] = useState('');
    const unmountedRef = useRef(false);

    useEffect(() => {
        unmountedRef.current = false;
        return () => { unmountedRef.current = true; };
    }, []);

    useEffect(() => {
        persistSetup(setup);
    }, [setup]);

    const isGarnet = setup.version === 'glory' && setup.opponentMode === 'learned';
    const isMecenatLearned = setup.version === 'mecenat' && setup.opponentMode === 'learned';
    const isLearned = isGarnet || isMecenatLearned;
    const activeNumPlayers = isLearned ? 4 : setup.numPlayers;
    const activeSeats = setup.seats.slice(0, activeNumPlayers);
    const seatsHasCpu = hasAnyCpu(setup.seats, setup.numPlayers);
    const isPassplay = !isLearned && !seatsHasCpu;
    const isClassicCpu = !isLearned && seatsHasCpu;

    const mecenatModelInfo = MECENAT_MODELS[setup.mecenatModel];
    const learnedNickname = isGarnet ? LEARNED_MODEL_NICKNAME : mecenatModelInfo.nickname;
    const savedReplay = isGarnet ? latestLearnedReplay() : null;

    // CPU一括の現在一致状態
    const uniformCpuDiff: AIDifficulty | null = (() => {
        if (isLearned || setup.seats[0] !== 'human') return null;
        const first = setup.seats[1];
        if (first === 'human') return null;
        for (let i = 2; i < setup.numPlayers; i++) {
            if (setup.seats[i] !== first) return null;
        }
        return first;
    })();

    const click = () => soundManager.playSFX('click');

    const handleBack = () => {
        if (loading) return;
        click();
        onBack();
    };

    const selectVersion = (nextVersion: GameVersion) => {
        if (loading) return;
        click();
        setStartError('');
        setSetup(prev => {
            if (nextVersion === 'base') {
                return { ...prev, version: nextVersion, opponentMode: 'seats' };
            }
            return { ...prev, version: nextVersion };
        });
    };

    const selectNumPlayers = (n: 2 | 3 | 4) => {
        if (loading || isLearned) return;
        click();
        setSetup(prev => ({ ...prev, numPlayers: n }));
    };

    const selectGarnet = () => {
        if (loading) return;
        click();
        setStartError('');
        setSetup(prev => ({ ...prev, version: 'glory', opponentMode: 'learned' }));
    };

    const selectMecenatModel = (model: MecenatModelId) => {
        if (loading) return;
        click();
        setStartError('');
        setSetup(prev => ({ ...prev, version: 'mecenat', opponentMode: 'learned', mecenatModel: model }));
    };

    const selectClassicCpu = () => {
        if (loading) return;
        click();
        setStartError('');
        setSetup(prev => {
            const restored = hasAnyCpu(prev.seats, prev.numPlayers)
                ? prev.seats
                : (hasAnyCpu(prev.lastCpuSeats, prev.numPlayers) ? prev.lastCpuSeats : DEFAULT_CPU_SEATS);
            return {
                ...prev,
                opponentMode: 'seats',
                seats: [...restored] as SeatTuple,
            };
        });
    };

    const selectPassplay = () => {
        if (loading) return;
        click();
        setStartError('');
        setSetup(prev => ({
            ...prev,
            opponentMode: 'seats',
            lastCpuSeats: hasAnyCpu(prev.seats, 4) ? prev.seats : prev.lastCpuSeats,
            seats: [...ALL_HUMAN_SEATS] as SeatTuple,
        }));
    };

    const applyBulkRole = (role: SeatRole) => {
        if (loading) return;
        click();
        setStartError('');
        setSetup(prev => {
            const nextSeats: SeatTuple = role === 'human'
                ? ([...ALL_HUMAN_SEATS] as SeatTuple)
                : ['human', role, role, role];
            return {
                ...prev,
                opponentMode: 'seats',
                seats: nextSeats,
                lastCpuSeats: role === 'human'
                    ? (hasAnyCpu(prev.seats, 4) ? prev.seats : prev.lastCpuSeats)
                    : nextSeats,
            };
        });
    };

    const setSeatRole = (seatIndex: number, role: SeatRole) => {
        if (loading) return;
        click();
        setStartError('');
        setSetup(prev => {
            const nextSeats = [...prev.seats] as SeatTuple;
            nextSeats[seatIndex] = role;
            return {
                ...prev,
                opponentMode: 'seats',
                seats: nextSeats,
                lastCpuSeats: hasAnyCpu(nextSeats, 4) ? nextSeats : prev.lastCpuSeats,
            };
        });
    };

    const handleDelayChange = (delay: number) => {
        const clamped = clampDelay(delay, 500);
        soundManager.setCPUMoveDelay(clamped);
        setSetup(prev => ({ ...prev, cpuMoveDelay: clamped }));
    };

    const handleStart = async () => {
        if (loading) return;
        click();
        soundManager.playBGM();
        soundManager.setCPUMoveDelay(setup.cpuMoveDelay);
        persistSetup(setup);

        if (isGarnet) {
            setLoading(true);
            setStartError('');
            try {
                const net = await loadLearnedPolicy();
                if (unmountedRef.current) return;
                const seed = crypto.getRandomValues(new Uint32Array(1))[0];
                const searchSeed = setup.garnetSearch ? crypto.getRandomValues(new Uint32Array(1))[0] : undefined;
                onStart(4, 'glory', {
                    enabled: true,
                    cpuPlayers: ['1', '2', '3'],
                    difficulty: 'heuristic',
                    moveDelay: setup.cpuMoveDelay,
                    learned: {
                        net,
                        seed,
                        selection: setup.garnetSearch ? 'argmax' : setup.garnetSelection,
                        searchSeed,
                        assist: setup.garnetAssist,
                    },
                });
            } catch {
                if (!unmountedRef.current) {
                    setStartError('学習AIを読み込めませんでした。もう一度お試しください。');
                }
            } finally {
                if (!unmountedRef.current) setLoading(false);
            }
            return;
        }

        if (isMecenatLearned) {
            setLoading(true);
            setStartError('');
            try {
                const net = await loadMecenatPolicy(mecenatModelInfo.id);
                if (unmountedRef.current) return;
                const seed = crypto.getRandomValues(new Uint32Array(1))[0];
                onStart(4, 'mecenat', {
                    enabled: true,
                    cpuPlayers: ['1', '2', '3'],
                    difficulty: 'heuristic',
                    moveDelay: setup.cpuMoveDelay,
                    mecenatLearned: {
                        net,
                        seed,
                        model: mecenatModelInfo.id,
                        assist: setup.mecenatAssist,
                    },
                });
            } catch {
                if (!unmountedRef.current) {
                    setStartError(`${mecenatModelInfo.nickname} を読み込めませんでした。もう一度お試しください。`);
                }
            } finally {
                if (!unmountedRef.current) setLoading(false);
            }
            return;
        }

        const cpuPlayers: string[] = [];
        const difficultyBySeat: Record<string, AIDifficulty> = {};
        for (let i = 0; i < setup.numPlayers; i++) {
            const role = setup.seats[i];
            if (role !== 'human') {
                const pid = String(i);
                cpuPlayers.push(pid);
                difficultyBySeat[pid] = role;
            }
        }

        if (cpuPlayers.length === 0) {
            onStart(setup.numPlayers, setup.version, {
                enabled: false,
                cpuPlayers: [],
                difficulty: 'heuristic',
                moveDelay: setup.cpuMoveDelay,
            });
            return;
        }

        onStart(setup.numPlayers, setup.version, {
            enabled: true,
            cpuPlayers,
            difficulty: difficultyBySeat[cpuPlayers[0]] ?? 'heuristic',
            difficultyBySeat,
            moveDelay: setup.cpuMoveDelay,
        });
    };

    const detailsSummary = (() => {
        const parts: string[] = [];
        if (isLearned || isClassicCpu) {
            parts.push(`待ち ${formatDelaySeconds(setup.cpuMoveDelay)}`);
        }
        if (isGarnet) {
            parts.push(setup.garnetSearch ? '先読み' : setup.garnetSelection === 'sample' ? '抽選' : '最有力');
        }
        if (savedReplay) parts.push('ログあり');
        return parts.length > 0 ? parts.join('・') : '設定なし';
    })();

    return (
        <Desk title="ローカル対戦" onBack={handleBack}>
            <div className="ls-root">
                <div className="ls-main-grid">
                    {/* 左カラム（縦画面では上）：3作品実カード裏面 + 人数 */}
                    <div className="ls-col-rules">
                        <section className="ls-editions" role="group" aria-label="ゲームバージョン">
                            {EDITIONS.map(edition => {
                                const selected = setup.version === edition.id;
                                return (
                                    <button
                                        key={edition.id}
                                        type="button"
                                        className={`ls-edition${selected ? ' is-selected' : ''}`}
                                        aria-label={edition.ariaLabel}
                                        aria-pressed={selected}
                                        disabled={loading}
                                        onClick={() => selectVersion(edition.id)}
                                    >
                                        <span className="ls-card-frame">
                                            <img
                                                src={`${import.meta.env.BASE_URL}${edition.backImg}`}
                                                alt=""
                                                aria-hidden="true"
                                                draggable={false}
                                                decoding="async"
                                            />
                                        </span>
                                        <span className="ls-edition-name">{edition.name}</span>
                                        <span className="ls-edition-ja">{edition.ja}</span>
                                    </button>
                                );
                            })}
                        </section>

                        <div className="desk-row ls-players-row">
                            <div className="ls-row-head">
                                <span className="ls-row-label">人数</span>
                                {isLearned && (
                                    <span className="ls-fixed-badge">学習AIは4人固定</span>
                                )}
                            </div>
                            <div className="ls-seg ls-seg-players" role="group" aria-label="プレイヤー数">
                                {([2, 3, 4] as const).map(n => {
                                    const pressed = activeNumPlayers === n;
                                    const locked = isLearned && n !== 4;
                                    return (
                                        <button
                                            key={n}
                                            type="button"
                                            className="ls-seg-btn"
                                            aria-pressed={pressed}
                                            disabled={loading || locked}
                                            title={locked ? '学習AI対戦は4人固定です' : undefined}
                                            onClick={() => selectNumPlayers(n)}
                                        >
                                            {n}人
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* 右カラム（縦画面では下）：対戦相手 + 席設定 / 学習AI設定 + 詳細折り畳み */}
                    <div className="ls-col-seats">
                        <section className="ls-mode-section">
                            <h2 className="desk-section ls-section-tight">対戦相手</h2>
                            <div className="ls-mode-row" role="group" aria-label="対戦形式">
                                {setup.version === 'glory' && (
                                    <button
                                        type="button"
                                        className="ls-mode-btn"
                                        aria-label={`${LEARNED_MODEL_NICKNAME} と対戦`}
                                        aria-pressed={isGarnet}
                                        disabled={loading}
                                        onClick={selectGarnet}
                                    >
                                        <span className="ls-mode-main">{LEARNED_MODEL_NICKNAME}</span>
                                        <span className="ls-mode-sub">学習AI・4人</span>
                                    </button>
                                )}
                                {setup.version === 'mecenat' && (
                                    <>
                                        <button
                                            type="button"
                                            className="ls-mode-btn"
                                            aria-label={`ふつう：${MECENAT_MODELS.copper.nickname}`}
                                            aria-pressed={isMecenatLearned && setup.mecenatModel === 'copper'}
                                            disabled={loading}
                                            onClick={() => selectMecenatModel('copper')}
                                        >
                                            <span className="ls-mode-main">{MECENAT_MODELS.copper.nickname}</span>
                                            <span className="ls-mode-sub">学習AI・4人</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="ls-mode-btn"
                                            aria-label={`強い：${MECENAT_MODELS.bronze.nickname}`}
                                            aria-pressed={isMecenatLearned && setup.mecenatModel === 'bronze'}
                                            disabled={loading}
                                            onClick={() => selectMecenatModel('bronze')}
                                        >
                                            <span className="ls-mode-main">{MECENAT_MODELS.bronze.nickname}</span>
                                            <span className="ls-mode-sub">学習AI・強</span>
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    className="ls-mode-btn"
                                    aria-label="CPU と対戦"
                                    aria-pressed={isClassicCpu}
                                    disabled={loading}
                                    onClick={selectClassicCpu}
                                >
                                    <span className="ls-mode-main">従来CPU</span>
                                    <span className="ls-mode-sub">席別設定</span>
                                </button>
                                <button
                                    type="button"
                                    className="ls-mode-btn"
                                    aria-label="みんなで対戦"
                                    aria-pressed={isPassplay}
                                    disabled={loading}
                                    onClick={selectPassplay}
                                >
                                    <span className="ls-mode-main">みんなで</span>
                                    <span className="ls-mode-sub">全員人間</span>
                                </button>
                            </div>
                        </section>

                        {isLearned ? (
                            <section className="ls-learned-block" aria-label="学習AI設定">
                                <div className="ls-learned-seats" aria-label="4人固定の席構成">
                                    {[0, 1, 2, 3].map(i => (
                                        <div key={i} className={`ls-seat-chip${i === 0 ? ' is-human' : ''}`}>
                                            <Meeple color={seatColor(i)} size={14} />
                                            <span className="ls-seat-chip-pid">P{i + 1}</span>
                                            <span className="ls-seat-chip-role">{i === 0 ? 'あなた' : learnedNickname}</span>
                                        </div>
                                    ))}
                                </div>

                                {isGarnet && (
                                    <div className="desk-row ls-option-row">
                                        <span className="ls-row-label">強さ</span>
                                        <div className="ls-seg ls-seg-two" role="group" aria-label="探索モード">
                                            <button
                                                type="button"
                                                className="ls-seg-btn ls-seg-stacked"
                                                aria-label="速い（探索なし）"
                                                aria-pressed={!setup.garnetSearch}
                                                disabled={loading}
                                                onClick={() => { click(); setSetup(prev => ({ ...prev, garnetSearch: false })); }}
                                            >
                                                <span>速い</span>
                                                <small>探索なし</small>
                                            </button>
                                            <button
                                                type="button"
                                                className="ls-seg-btn ls-seg-stacked"
                                                aria-label="強い（先読みあり）"
                                                aria-pressed={setup.garnetSearch}
                                                disabled={loading}
                                                onClick={() => { click(); setSetup(prev => ({ ...prev, garnetSearch: true })); }}
                                            >
                                                <span>強い</span>
                                                <small>先読みあり</small>
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <div className="desk-row ls-option-row">
                                    <div className="ls-row-head">
                                        <span className="ls-row-label">上達モード</span>
                                        <span className="ls-row-hint">
                                            {isGarnet ? '勝率ヒント・振り返り' : `${MECENAT_MODELS.bronze.nickname}先読みヒント`}
                                        </span>
                                    </div>
                                    <div className="ls-seg ls-seg-two" role="group" aria-label="上達モード">
                                        <button
                                            type="button"
                                            className="ls-seg-btn"
                                            aria-pressed={isGarnet ? !setup.garnetAssist : !setup.mecenatAssist}
                                            disabled={loading}
                                            onClick={() => {
                                                click();
                                                setSetup(prev => isGarnet
                                                    ? { ...prev, garnetAssist: false }
                                                    : { ...prev, mecenatAssist: false });
                                            }}
                                        >
                                            オフ
                                        </button>
                                        <button
                                            type="button"
                                            className="ls-seg-btn"
                                            aria-pressed={isGarnet ? setup.garnetAssist : setup.mecenatAssist}
                                            disabled={loading}
                                            onClick={() => {
                                                click();
                                                setSetup(prev => isGarnet
                                                    ? { ...prev, garnetAssist: true }
                                                    : { ...prev, mecenatAssist: true });
                                            }}
                                        >
                                            オン
                                        </button>
                                    </div>
                                </div>

                                {isGarnet && setup.garnetAssist && (
                                    <p className="ls-assist-desc">
                                        候補に勝率を表示し、一手ごとの判定と振り返りが見られます。
                                    </p>
                                )}
                                {isMecenatLearned && setup.mecenatAssist && (
                                    <p className="ls-assist-desc">
                                        ワーカー配置で {MECENAT_MODELS.bronze.nickname} の先読みが推奨の手と平均順位・判定を出します。
                                    </p>
                                )}
                            </section>
                        ) : (
                            <section className="ls-seats-block" aria-label="席とCPU難易度">
                                <div className="desk-row ls-bulk-row">
                                    <span className="ls-seat-col-label">CPU一括</span>
                                    <div className="ls-seat-seg ls-bulk-seg" role="group" aria-label="CPU一括設定">
                                        <button
                                            type="button"
                                            className="ls-bulk-btn"
                                            aria-label="全員を人間に一括設定"
                                            aria-pressed={isPassplay}
                                            disabled={loading}
                                            onClick={() => applyBulkRole('human')}
                                        >
                                            全員人間
                                        </button>
                                        {CLASSIC_DIFFICULTIES.map(d => (
                                            <button
                                                key={d.id}
                                                type="button"
                                                className="ls-bulk-btn"
                                                aria-label={`P2〜P${setup.numPlayers}を${d.label}CPUに一括設定`}
                                                aria-pressed={uniformCpuDiff === d.id}
                                                disabled={loading}
                                                onClick={() => applyBulkRole(d.id)}
                                            >
                                                {d.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="ls-seat-list">
                                    {activeSeats.map((role, index) => (
                                        <div key={index} className="desk-row ls-seat-row">
                                            <div className="ls-seat-id">
                                                <Meeple color={seatColor(index)} size={15} />
                                                <span className="ls-seat-name">
                                                    <span>P{index + 1}</span>
                                                    {index === 0 && role === 'human' && (
                                                        <small>あなた</small>
                                                    )}
                                                </span>
                                            </div>
                                            <div
                                                className="ls-seat-seg"
                                                role="group"
                                                aria-label={`P${index + 1}の担当`}
                                            >
                                                {SEAT_ROLES.map(opt => (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        className={`ls-seat-btn${opt.id === 'human' ? ' is-human' : ''}`}
                                                        aria-pressed={role === opt.id}
                                                        disabled={loading}
                                                        onClick={() => setSeatRole(index, opt.id)}
                                                    >
                                                        {opt.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}

                        {/* 詳細設定（折り畳み）またはみんなで対戦の案内 */}
                        {isPassplay ? (
                            <p className="ls-passplay-note">
                                1台の端末を順番に回して、{setup.numPlayers}人で対戦します。
                            </p>
                        ) : (
                            <section className="ls-details">
                                <button
                                    type="button"
                                    className="desk-row ls-details-toggle"
                                    aria-expanded={detailsOpen}
                                    onClick={() => { click(); setDetailsOpen(open => !open); }}
                                >
                                    <span className="ls-row-label">詳細設定</span>
                                    <span className="ls-details-meta">
                                        <span>{detailsSummary}</span>
                                        <svg
                                            className={`ls-chevron${detailsOpen ? ' is-open' : ''}`}
                                            width="16"
                                            height="16"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2.2"
                                            aria-hidden="true"
                                        >
                                            <path d="M6 9l6 6 6-6" />
                                        </svg>
                                    </span>
                                </button>

                                {detailsOpen && (
                                    <div className="ls-details-body">
                                        <label className="ls-delay-field">
                                            <span className="ls-delay-head">
                                                <span>{isLearned ? 'AIの追加待ち時間' : 'CPUの追加待ち時間'}</span>
                                                <strong>{formatDelaySeconds(setup.cpuMoveDelay)}</strong>
                                            </span>
                                            <input
                                                type="range"
                                                aria-label={isLearned ? 'AIの追加待ち時間' : 'CPUの追加待ち時間'}
                                                min={0}
                                                max={2000}
                                                step={50}
                                                value={setup.cpuMoveDelay}
                                                disabled={loading}
                                                onChange={e => handleDelayChange(Number(e.target.value))}
                                            />
                                            <span className="ls-delay-scale" aria-hidden="true">
                                                <span>0秒（即座）</span>
                                                <span>2秒</span>
                                            </span>
                                        </label>

                                        {isGarnet && (
                                            setup.garnetSearch ? (
                                                <p className="ls-detail-note">
                                                    配置前に先読みします（局面不一致時は探索なし）。
                                                </p>
                                            ) : (
                                                <label className="ls-select-row">
                                                    <span>AIの手の選び方</span>
                                                    <select
                                                        aria-label="AIの手の選び方"
                                                        value={setup.garnetSelection}
                                                        disabled={loading}
                                                        onChange={e => setSetup(prev => ({
                                                            ...prev,
                                                            garnetSelection: e.target.value as LearnedSelection,
                                                        }))}
                                                    >
                                                        <option value="argmax">最有力の手を選ぶ</option>
                                                        <option value="sample">評価に応じて抽選する</option>
                                                    </select>
                                                </label>
                                            )
                                        )}

                                        {savedReplay && (
                                            <button
                                                type="button"
                                                className="desk-secondary ls-replay-btn"
                                                onClick={() => { click(); downloadLearnedReplay(savedReplay); }}
                                            >
                                                前の対局ログを書き出す
                                            </button>
                                        )}
                                    </div>
                                )}
                            </section>
                        )}
                    </div>
                </div>

                {/* 即開始フッター */}
                <div className="ls-footer">
                    {startError && (
                        <p className="ls-error" role="alert">{startError}</p>
                    )}
                    <button
                        type="button"
                        className="desk-primary ls-start-btn"
                        disabled={loading}
                        onClick={handleStart}
                    >
                        {loading ? `${learnedNickname} を読み込み中…` : 'ゲーム開始'}
                    </button>
                </div>
            </div>
        </Desk>
    );
}
