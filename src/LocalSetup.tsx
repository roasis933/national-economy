// ============================================================
// LocalSetup.tsx — ローカル対戦設定画面（紙の質感・ミニマル1画面）
// ============================================================
import { useEffect, useRef, useState } from 'react';
import type { GameVersion } from './types';
import type { CPUConfig } from './App';
import { soundManager } from './SoundManager';
import { loadLearnedPolicy } from './learnedMatch';
import { loadMecenatPolicy } from './mecenatModel';
import { preloadDirectAdvice } from './directAdviceClient';
import { Desk } from './Desk';
import './localSetup.css';

// ============================================================
// 型・定数
// ============================================================
export type PlayableEdition = GameVersion | 'tokyo';

interface SavedLocalSetup {
    version: PlayableEdition;
    assist: boolean;
}

const LOCAL_SETUP_STORAGE_KEY = 'ne-local-setup-v1';
const LEGACY_GLORY_ASSIST_KEY = 'ne-assist-mode';
const LEGACY_MECENAT_ASSIST_KEY = 'ne-mecenat-assist';
const START_ERROR_MESSAGE = '対局の準備に失敗しました。もう一度お試しください。';

const EDITIONS: ReadonlyArray<{
    id: PlayableEdition;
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
    {
        id: 'tokyo',
        name: 'Tokyo',
        ja: 'トウキョウ',
        backImg: 'cards/tokyo/tokyo_back.png',
        ariaLabel: 'Tokyo（トウキョウ）',
    },
];

// ============================================================
// 乱数・前回設定の検証・保存・復元
// ============================================================
function randomSeed(): number {
    return crypto.getRandomValues(new Uint32Array(1))[0];
}

function isPlayableEdition(value: unknown): value is PlayableEdition {
    return value === 'base' || value === 'mecenat' || value === 'glory' || value === 'tokyo';
}

function readLegacyBool(key: string): boolean {
    try {
        return localStorage.getItem(key) === '1';
    } catch {
        return false;
    }
}

function readLegacyAssist(): boolean {
    return readLegacyBool(LEGACY_GLORY_ASSIST_KEY) || readLegacyBool(LEGACY_MECENAT_ASSIST_KEY);
}

function validateSavedSetup(raw: unknown): SavedLocalSetup {
    const legacyAssist = readLegacyAssist();

    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        return {
            version: 'glory',
            assist: legacyAssist,
        };
    }

    const data = raw as Record<string, unknown>;
    const version: PlayableEdition = isPlayableEdition(data.version) ? data.version : 'glory';

    let assist: boolean;
    if (typeof data.assist === 'boolean') {
        assist = data.assist;
    } else if (version === 'glory' && typeof data.garnetAssist === 'boolean') {
        assist = data.garnetAssist;
    } else if (version === 'mecenat' && typeof data.mecenatAssist === 'boolean') {
        assist = data.mecenatAssist;
    } else if (typeof data.garnetAssist === 'boolean' || typeof data.mecenatAssist === 'boolean') {
        assist = data.garnetAssist === true || data.mecenatAssist === true;
    } else {
        assist = legacyAssist;
    }

    return { version, assist };
}

function loadSavedSetup(): SavedLocalSetup {
    try {
        const rawText = localStorage.getItem(LOCAL_SETUP_STORAGE_KEY);
        if (!rawText) return validateSavedSetup(null);
        return validateSavedSetup(JSON.parse(rawText));
    } catch {
        return validateSavedSetup(null);
    }
}

function persistSetup(setup: SavedLocalSetup): void {
    try {
        localStorage.setItem(LOCAL_SETUP_STORAGE_KEY, JSON.stringify({
            version: setup.version,
            assist: setup.assist,
        }));
        const assistFlag = setup.assist ? '1' : '0';
        localStorage.setItem(LEGACY_GLORY_ASSIST_KEY, assistFlag);
        localStorage.setItem(LEGACY_MECENAT_ASSIST_KEY, assistFlag);
    } catch {
        // 保存できなくても対局の開始は妨げない
    }
}

// ============================================================
// ローカル対戦設定画面
// ============================================================
export function LocalSetupScreen({ onStart, onBack }: {
    onStart: (n: number, version: PlayableEdition, cpuConfig: CPUConfig) => void;
    onBack: () => void;
}) {
    const [setup, setSetup] = useState<SavedLocalSetup>(loadSavedSetup);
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

    useEffect(() => {
        if (!setup.assist) return;
        if (setup.version !== 'glory' && setup.version !== 'mecenat') return;
        try {
            void preloadDirectAdvice(setup.version).catch(() => {});
        } catch {
            // 事前ロードに失敗しても画面表示には影響させない
        }
    }, [setup.assist, setup.version]);

    const click = () => soundManager.playSFX('click');

    const handleBack = () => {
        if (loading) return;
        click();
        onBack();
    };

    const selectVersion = (nextVersion: PlayableEdition) => {
        if (loading) return;
        click();
        setStartError('');
        setSetup(prev => ({ ...prev, version: nextVersion }));
    };

    const selectAssist = (nextAssist: boolean) => {
        if (loading) return;
        click();
        setSetup(prev => ({ ...prev, assist: nextAssist }));
    };

    const handleStart = async () => {
        if (loading) return;
        click();
        persistSetup(setup);

        if (setup.version === 'glory') {
            setLoading(true);
            setStartError('');
            try {
                const net = await loadLearnedPolicy();
                if (unmountedRef.current) return;
                const seed = randomSeed();
                const searchSeed = randomSeed();
                soundManager.setScene('early');
                onStart(4, 'glory', {
                    enabled: true,
                    cpuPlayers: ['1', '2', '3'],
                    difficulty: 'heuristic',
                    moveDelay: 0,
                    learned: {
                        net,
                        seed,
                        selection: 'argmax',
                        searchSeed,
                        assist: setup.assist,
                    },
                });
            } catch {
                if (!unmountedRef.current) {
                    setStartError(START_ERROR_MESSAGE);
                }
            } finally {
                if (!unmountedRef.current) setLoading(false);
            }
            return;
        }

        if (setup.version === 'mecenat') {
            setLoading(true);
            setStartError('');
            try {
                const net = await loadMecenatPolicy('bronze');
                if (unmountedRef.current) return;
                const seed = randomSeed();
                soundManager.setScene('early');
                onStart(4, 'mecenat', {
                    enabled: true,
                    cpuPlayers: ['1', '2', '3'],
                    difficulty: 'heuristic',
                    moveDelay: 0,
                    mecenatLearned: {
                        net,
                        seed,
                        model: 'bronze',
                        assist: setup.assist,
                    },
                });
            } catch {
                if (!unmountedRef.current) {
                    setStartError(START_ERROR_MESSAGE);
                }
            } finally {
                if (!unmountedRef.current) setLoading(false);
            }
            return;
        }

        if (setup.version === 'tokyo') {
            soundManager.setScene('tokyo_early');
            onStart(4, 'tokyo', {
                enabled: true,
                cpuPlayers: ['1', '2', '3'],
                difficulty: 'heuristic',
                moveDelay: 0,
            });
            return;
        }

        soundManager.setScene('early');
        onStart(4, 'base', {
            enabled: true,
            cpuPlayers: ['1', '2', '3'],
            difficulty: 'heuristic',
            moveDelay: 0,
        });
    };

    return (
        <Desk title="ローカル対戦" onBack={handleBack}>
            <div className="ls-root">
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

                {(setup.version === 'glory' || setup.version === 'mecenat') && (
                    <div className="desk-row ls-option-row">
                        <div className="ls-row-head">
                            <span className="ls-row-label">上達モード</span>
                            <span className="ls-row-hint">おすすめの行動を表示</span>
                        </div>
                        <div className="ls-seg ls-seg-two" role="group" aria-label="上達モード">
                            <button
                                type="button"
                                className="ls-seg-btn"
                                aria-pressed={!setup.assist}
                                disabled={loading}
                                onClick={() => selectAssist(false)}
                            >
                                オフ
                            </button>
                            <button
                                type="button"
                                className="ls-seg-btn"
                                aria-pressed={setup.assist}
                                disabled={loading}
                                onClick={() => selectAssist(true)}
                            >
                                オン
                            </button>
                        </div>
                    </div>
                )}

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
                        {loading ? '準備中…' : 'ゲーム開始'}
                    </button>
                </div>
            </div>
        </Desk>
    );
}
