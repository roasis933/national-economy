// ============================================================
// App.tsx  –  ナショナルエコノミー（プレミアムUI + CPU対戦 + P2Pオンライン）
// v9: 導線改善 + P2P Glory対応 + CPU埋め機能
// ============================================================
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Client } from 'boardgame.io/react';
import { NationalEconomy } from './game';
import { Board } from './Board';
import type { AIDifficulty } from './bots';
import type { GameVersion, GameState } from './types';
import { MainMenuScreen } from './Home';
import { CardGallery } from './CardGallery';
import { resolveInitialTheme, THEME_STORAGE_KEY } from './themeUtils';
import { matchesPhoneUi } from './browserPlatform';
import { buildRetryState, createLearnedGame, type LearnedSelection } from './learnedMatch';
import { startLearnedReplayUpload } from './learnedReplayUpload';
import type { Net } from './learnedPolicy';
import { mecenatModelLogText, type MecenatModelId } from './mecenatModel';
import { createMecenatRecordedGame } from './mecenatRecord';
import { LocalSetupScreen, type PlayableEdition } from './LocalSetup';
import { Online } from './Online';
import { GuideWithManual } from './Reference';
import { TokyoSession } from './modes/tokyo/TokyoSession';


// ============================================================
// 型定義
// ============================================================
export type CPUConfig = {
    /** CPU対戦有効 */
    enabled: boolean;
    /** CPUプレイヤーのID一覧（例: ["1"] = P2がCPU） */
    cpuPlayers: string[];
    difficulty: AIDifficulty;
    difficultyBySeat?: Record<string, AIDifficulty>;
    moveDelay: number;
    learned?: {
        net: Net; seed: number; selection: LearnedSelection; searchSeed?: number;
        /** 上達モード（勝率の札・判定・振り返り） */
        assist?: boolean;
        /** 振り返りから「この場面からやり直す」：同じ配りで、この手まで進めた状態から始める */
        retry?: NonNullable<GameState['learnedMatch']>['actions'];
    };
    /** メセナの学習AI（Copper）。P2〜P4 を Copper が打つ（4人戦・方策だけ、先読みなし） */
    /** assist：上達モード（労働フェーズの先読みの推奨・判定・振り返り。先読みは Bronze） */
    mecenatLearned?: { net: Net; seed: number; model: MecenatModelId; assist?: boolean };
};

type Screen = 'menu' | 'local_setup' | 'online_menu' | 'playing' | 'card_gallery' | 'rules';

function getThemeBackgroundAsset(theme: ThemeName, kind: 'title' | 'game'): string {
    const suffix = kind === 'title' ? 'bg_title.png' : 'bg_game.png';
    if (theme === 'default' || theme === 'paper') return '';
    if (theme === 'steampunk') return suffix;
    return `${theme}_${suffix}`;
}

export type ThemeName = 'default' | 'paper' | 'steampunk' | 'japanese' | 'watercolor';

export default function App() {
    useEffect(startLearnedReplayUpload, []);
    useLayoutEffect(() => {
        const meta = document.querySelector('meta[name=theme-color]');
        const root = document.getElementById('root');
        if (!root) return;
        const sync = () => {
            const color = document.querySelector('.rs-overlay')
                ? '#0e1f24'
                : document.querySelector('.game-layout, .ne-online-wait-screen')
                    ? '#0f2124'
                    : '#f5f2eb';
            meta?.setAttribute('content', color);
        };
        const observer = new MutationObserver(sync);
        observer.observe(root, { childList: true, subtree: true });
        sync();
        return () => observer.disconnect();
    }, []);
    const [screen, changeScreen] = useState<Screen>(() => {
        if (/^(?:NE-)?\d{4}$/.test(new URLSearchParams(location.search).get('room') ?? '')) return 'online_menu';
        const saved = history.state?.screen;
        return ['rules','card_gallery','local_setup','online_menu'].includes(saved) ? saved : 'menu';
    });
    const screenRef = useRef<Screen>(screen);
    screenRef.current = screen;
    const leaving = useRef(false);
    const [onlineBusy,setOnlineBusy] = useState(false);
    const setScreen = (next:Screen) => {
        if (next === 'menu') {
            leaving.current = screen === 'playing';
            if (history.state?.screen && history.state.screen !== 'menu') { history.back(); return; }
            history.replaceState({screen:next},'',location.pathname);
        } else if(next === 'playing') history.replaceState({screen:next},'');
        else history.pushState({screen:next},'');
        changeScreen(next);
    };
    useLayoutEffect(()=>{
        if (screen !== 'menu' && !history.state?.screen) {
            const original = location.href;
            history.replaceState({screen:'menu'},'',location.pathname);
            history.pushState({screen},'',original);
         } else if (history.state?.depth && history.state.screen === screen) {
            // Overlays are transient. Restore their base entry when the page reloads.
            history.go(-history.state.depth);
        } else history.replaceState({screen},'');
        const pop = (e:PopStateEvent) => {
            const next:Screen = e.state?.screen ?? 'menu';
            const leavingMatch = next === 'menu' || (next === 'online_menu' && !e.state?.layer);
            if (!leaving.current && document.querySelector('.game-layout') && leavingMatch) {
                e.stopImmediatePropagation();
                if (screenRef.current === 'playing') {
                    history.pushState({ screen: 'playing' }, '');
                } else {
                    history.forward();
                }
                window.dispatchEvent(new CustomEvent('ne:request-exit-confirm'));
                return;
            }
            leaving.current = false;
            if (next === 'playing') {
                if (!document.querySelector('.game-layout')) {
                    history.replaceState({screen:'local_setup'},'');
                    changeScreen('local_setup');
                }
                return;
            }
            changeScreen(next);
        };
        window.addEventListener('popstate',pop,true);
        return ()=>window.removeEventListener('popstate',pop,true);
    },[]);

    const [config, setConfig] = useState<{ numPlayers: number; version: PlayableEdition; cpuConfig: CPUConfig; previousReplay?: string; tokyoSeed?: number; tutorial?: boolean } | null>(null);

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
    const handleStartLocal = (numPlayers: number, version: PlayableEdition, cpuConfig: CPUConfig) => {
        const tokyoSeed = version === 'tokyo' ? crypto.getRandomValues(new Uint32Array(1))[0] : undefined;
        setConfig({ numPlayers, version, cpuConfig, tokyoSeed });
        setScreen('playing');
    };
    // チュートリアル：基本版の4人戦（あなた＋CPU3人）。案内は Board の上に重ねる
    const handleStartTutorial = () => {
        setConfig({
            numPlayers: 4,
            version: 'base',
            cpuConfig: { enabled: true, cpuPlayers: ['1', '2', '3'], difficulty: 'heuristic', moveDelay: 0 },
            tutorial: true,
        });
        setScreen('playing');
    };

    useEffect(() => {
        const shouldWarnBeforeUnload = screen === 'playing' || onlineBusy;
        if (!shouldWarnBeforeUnload) return;
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [screen,onlineBusy]);

    // 画面ルーティング
    switch (screen) {
        case 'menu':
            return <MainMenuScreen onTutorial={handleStartTutorial} onLocal={() => setScreen('local_setup')} onOnline={() => setScreen('online_menu')} onRules={() => setScreen('rules')} onGallery={() => setScreen('card_gallery')} theme={theme} onThemeChange={setTheme} />;
        case 'rules':
            return <GuideWithManual onBack={() => setScreen('menu')} />;
        case 'card_gallery':
            return <CardGallery onBack={() => setScreen('menu')} />;
        case 'local_setup':
            return <LocalSetupScreen onStart={handleStartLocal} onBack={() => setScreen('menu')} />;
        case 'online_menu':
            return <Online onBack={() => setScreen('menu')} onBusy={setOnlineBusy} />;
        case 'playing': {
            if (!config) return null;
            if (config.version === 'tokyo') {
                const seed = config.tokyoSeed ?? 1;
                const rematchTokyo = () => {
                    const nextSeed = crypto.getRandomValues(new Uint32Array(1))[0];
                    setConfig({ ...config, tokyoSeed: nextSeed === seed ? (nextSeed + 1) >>> 0 : nextSeed });
                };
                return (
                    <TokyoSession
                        key={seed}
                        seed={seed}
                        numPlayers={config.numPlayers}
                        cpuConfig={config.cpuConfig}
                        onRematch={rematchTokyo}
                        onExit={() => setScreen('menu')}
                    />
                );
            }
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
                    // チュートリアルの「もう一度」は、案内なしの普通の対戦にする
                    setConfig({ ...config, tutorial: false });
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
                onExit={() => setScreen('menu')} previousReplay={config.previousReplay} tutorial={!!config.tutorial} />;

            // ゲーム初期化時にversionを渡すためのラッパー
            const learnedConfig = config.cpuConfig.learned;
            const gameWithVersion = learnedConfig
                ? createLearnedGame(learnedConfig.seed, learnedConfig.selection, learnedConfig.searchSeed,
                    { assist: learnedConfig.assist, retryFrom: learnedConfig.retry?.length })
                : config.cpuConfig.mecenatLearned
                // メセナの学習AI戦：研究側と同じ配り方（dealSeed）。対局ログの最初に、使ったモデルとハッシュを残す。
                // 手を記録する（上達モードの先読みが、配りの番号と記録から局面を作り直すため）
                ? createMecenatRecordedGame(config.cpuConfig.mecenatLearned.seed, !!config.cpuConfig.mecenatLearned.assist,
                    mecenatModelLogText(config.cpuConfig.mecenatLearned.seed, config.cpuConfig.mecenatLearned.model))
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
