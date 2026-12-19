// ============================================================
// Board.tsx  –  メインUI (v8: 3カラムレイアウト + エフェクト)
// ============================================================
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import type { BoardProps } from 'boardgame.io/react';
import type { GameState, Card, PlayerState, Workplace } from './types';
import {
    getConstructionCost as baseGetConstructionCost,
    isConsumable,
    getWagePerWorker,
    humanWorkerCount,
    canBuildFarmFree,
    canDualConstruct,
    canPlacePublicWorkplace as baseCanPlacePublicWorkplace,
    canPlaceOwnedWorkplace as baseCanPlaceOwnedWorkplace,
    getRoundWorkplaceInfo,
    getPaydaySale as baseGetPaydaySale,
    usesModernismPayment,
    discardPaymentValue,
    isValidModernismPayment,
} from './game';
import { getMecenatEarthConstructionTotalCost as baseGetMecenatEarthConstructionTotalCost } from './mecenat_rules';
import { asTokyoState, isTokyoState, resolveUiCardDef } from './uiCardResolver';
import { getTokyoConstructionCost } from './modes/tokyo/tokyoCards';
import {
    canPlaceTokyoOwnBuilding,
    canPlaceTokyoPublicWorkplace,
    getMarunouchiPairCost,
    getTokyoPaydaySale,
} from './modes/tokyo/tokyoGame';
import { chooseTokyoBotMove } from './modes/tokyo/tokyoBot';
import { TokyoSpecialModal } from './modes/tokyo/TokyoSpecialModal';
import type { TokyoGameState, TokyoPaydayPlayerState, TokyoPlayerState, TokyoWorkplace } from './modes/tokyo/tokyoTypes';
import { chooseCpuActor } from './cpuActor';
import { chooseMecenatMove } from './mecenatObservation';
import { TIMING, FEATURE_DEFAULTS } from './constants';
import type { FeatureFlags } from './constants';
import { DebugPanel } from './components/DebugPanel';
import { decideCPUMove } from './bots';
import { chooseLearnedMove, learnedReplayJSON, saveLearnedReplay } from './learnedMatch';
import { learnedFrame } from './learnedObservation';
import { createLearnedSearchClient } from './learnedSearchClient';
import { AssistHintBar, AssistHud, useAssist } from './AssistLayer';
import { MecenatAssistHud, MecenatHintBar, useMecenatAssist } from './MecenatAssistLayer';
import { resetDirectAdviceCache } from './directAdviceClient';
import { mecenatRecord } from './mecenatRecord';
import type { CPUConfig } from './App';
import { soundManager, roundToBgmScene, roundToTokyoBgmScene } from './SoundManager';
import { planSfx, takeSfxSnapshot, type SfxSnapshot } from './sfxEvents';
import { SettingsPanel } from './SettingsPanel';
import { useAnimations } from './components/AnimationLayer';
import { BoardEffectsLayer } from './components/BoardEffectsLayer';
import { ResultScreen } from './components/ResultScreen';
import { diffDisplayEvents, takeDisplaySnapshot, type DisplayEvent, type DisplaySnapshot } from './board/displayEvents';
import { getCpuPaceMs, getSpeedProfile, type CpuActionPaceKind } from './board/speedConfig';
import { perfMetrics } from './board/perfMetrics';
import { triggerHaptic } from './board/haptics';
import { evaluateProvisionalPoint, type ScorePoint } from './board/scoreTimeline';
import { BgImageOverlay } from './components/BgImageOverlay';
import {
    buildPaperAutomatonVariantMap,
    getCurrentTheme,
    preloadAssetImages,
    getSoldWorkplaceCardUid,
    getResolvedDeckFaceAssetPath,
    getThemeCardAspectRatio,
    getThemedCardImagePath,
    getThemedCardImagePathForCard,
    getResolvedWorkplaceImagePath,
    isPaperTheme,
    resolveInitialTheme,
} from './themeUtils';
import type { ThemedCardImageRef } from './themeUtils';
import {
    canUseHoverInteractions,
    getFullscreenFallbackMessage,
    isLikelyIPhoneBrowser,
    isLikelyIOSBrowser,
    isStandaloneDisplayMode,
    matchesTouchOptimizedUi,
    watchInteractionModeChanges,
    matchesPhoneUi,
    matchesPortraitPhoneUi,
} from './browserPlatform';
import './cpu-anim.css';
import './phone.css';
import { Meeple, Robot, Coin, Shovel, VpCard, DebtCard, HandIcon, seatColor } from './phone/PhoneIcons';
import { TutorialCoach } from './tutorial/TutorialCoach';
import { readInstantPlace, writeInstantPlace } from './board/instantPlace';
import { MatchReference } from './Reference';
// HandScene3D は現在未使用（ポンチ絵ベースのHTMLレイアウトに置換済み）
import {
    IconMoney, IconWorker, IconHouse, IconDeck, IconDiscard, IconLog,
    IconHammer, IconRobot, IconPlayer, IconSearch,
    IconTrophy, IconSoundOn, IconSoundOff, IconFullscreen, IconFullscreenExit,
    TagFarm, TagFactory, TagLock
} from './components/Icons';

import { CONSUMABLE_DEF_ID } from './cards';

const getCardDef = resolveUiCardDef;

function getConstructionCost(p: PlayerState, defId: string, costReduction: number): number {
    if (defId.startsWith('tk_') || (p as unknown as TokyoPlayerState).yamanoteUsedThisRound !== undefined) {
        return getTokyoConstructionCost(p as unknown as TokyoPlayerState, defId, costReduction);
    }
    return baseGetConstructionCost(p, defId, costReduction);
}

function canPlacePublicWorkplace(G: GameState, p: PlayerState, wp: Workplace): boolean {
    const tkG = asTokyoState(G);
    if (tkG) {
        const pid = Object.entries(tkG.players).find(([, pl]) => pl === (p as unknown))?.[0] ?? String(tkG.activePlayer);
        return canPlaceTokyoPublicWorkplace(tkG, pid, wp as unknown as TokyoWorkplace);
    }
    return baseCanPlacePublicWorkplace(G, p, wp);
}

function canPlaceOwnedWorkplace(G: GameState, p: PlayerState, slot: PlayerState['buildings'][number]): boolean {
    const tkG = asTokyoState(G);
    if (tkG) {
        const pid = Object.entries(tkG.players).find(([, pl]) => pl === (p as unknown))?.[0] ?? String(tkG.activePlayer);
        const bi = p.buildings.findIndex(b => b.card.uid === slot.card.uid);
        return bi >= 0 && canPlaceTokyoOwnBuilding(tkG, pid, bi);
    }
    return baseCanPlaceOwnedWorkplace(G, p, slot);
}

function getPaydaySale(player: PlayerState, payday: NonNullable<GameState['paydayState']>['playerStates'][string]) {
    if ((player as unknown as TokyoPlayerState).yamanoteUsedThisRound !== undefined) {
        return getTokyoPaydaySale(player as unknown as TokyoPlayerState, payday as unknown as TokyoPaydayPlayerState);
    }
    return baseGetPaydaySale(player, payday);
}

function getMecenatEarthConstructionTotalCost(p: PlayerState, idx1: number, idx2: number): number {
    if ((p as unknown as TokyoPlayerState).yamanoteUsedThisRound !== undefined) {
        return getMarunouchiPairCost(p as unknown as TokyoPlayerState, idx1, idx2);
    }
    return baseGetMecenatEarthConstructionTotalCost(p, idx1, idx2);
}
/** P2P: playerViewで隠されたカードの判定 */
const isHidden = (c: Card) => c.defId === 'HIDDEN';
const cName = (defId: string) => defId === CONSUMABLE_DEF_ID ? '消費財' : getCardDef(defId).name;
type CardTagKind = 'farm' | 'factory' | 'lock';
const TAG_META: Record<CardTagKind, {
    label: string;
    className: string;
    Icon: typeof TagFarm;
}> = {
    farm: { label: '農園', className: 'tag-farm', Icon: TagFarm },
    factory: { label: '工場', className: 'tag-factory', Icon: TagFactory },
    lock: { label: '売却不可', className: 'tag-lock', Icon: TagLock },
};
function renderTagBadge(kind: CardTagKind, options: { compact?: boolean; size?: number | string } = {}) {
    const { compact = false, size = "calc(var(--fs) * 1.11)" } = options;
    const meta = TAG_META[kind];
    const Icon = meta.Icon;
    return (
        <span
            className={`tag-badge ${meta.className}${compact ? ' tag-badge-compact' : ''} tag-badge-icon-only`}
            title={meta.label}
            aria-label={meta.label}
        >
            <Icon size={size} />
        </span>
    );
}
function getPlayerDisplayName(playerNames: GameState['playerNames'] | undefined, playerId: string | number): string {
    const pid = String(playerId);
    const fallback = `P${Number(pid) + 1}`;
    const rawName = playerNames?.[pid];
    if (typeof rawName !== 'string') return fallback;
    const trimmed = rawName.trim();
    return trimmed || fallback;
}
function shortenPlayerDisplayName(name: string, maxLength: number = 10): string {
    if (name.length <= maxLength) return name;
    return `${name.slice(0, Math.max(1, maxLength - 1))}…`;
}
const opponentConsumableCardStyle: React.CSSProperties = {
    background: 'linear-gradient(170deg, rgba(87, 83, 78, 1) 0%, rgba(50, 46, 42, 1) 100%)',
    borderColor: 'rgba(168, 162, 158, 0.15)',
};
const opponentRevealedCardStyle: React.CSSProperties = {
    background: 'linear-gradient(135deg, var(--teal-15), rgba(30,30,40,0.9))',
};
const OPPONENT_HAND_CARD_WIDTH_DESKTOP = 16;
const OPPONENT_HAND_CARD_WIDTH_MOBILE = 11;
const OPPONENT_BUILDING_COMPACT_MAX_HEIGHT = 36;
const OPPONENT_BUILDING_MOBILE_FALLBACK_SCALE = 0.72;
const OPPONENT_BUILDING_VERTICAL_GUTTER_DESKTOP = 4;
const OPPONENT_BUILDING_VERTICAL_GUTTER_MOBILE = 2;
const MOBILE_PUBLIC_FIT_MIN_SCALE = 0.58;
const MOBILE_PUBLIC_FIT_MARGIN_PX = 1;
type FullscreenCapableDocument = Document & {
    webkitFullscreenElement?: Element | null;
    webkitFullscreenEnabled?: boolean;
    webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenCapableElement = HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
};

/** ラウンドごとの追加職場名マッピング (game.ts getRoundWorkplaceInfoから取得) */
function getRoundWorkplaceName(round: number): string {
    return getRoundWorkplaceInfo(round)?.name ?? '';
}

type PhoneSheetSpec =
    | { kind: 'workplace'; wpId: string }
    | { kind: 'building'; uid: string }
    | { kind: 'card'; card: ThemedCardImageRef };

type RoundWorkplaceReferenceRow = {
    round: number;
    wage: number;
    name: string;
    effect: string;
};

function getRoundWorkplaceReferenceRows(version: GameState['version']): RoundWorkplaceReferenceRow[] {
    const initialEffect = version === 'glory'
        ? '採石場、鉱山、学校、大工、遺跡'
        : (version as string) === 'tokyo'
            ? '採石場、鉱山、学校、大工、新宿駅'
            : '採石場、鉱山、学校、大工';
    return [
        { round: 1, wage: getWagePerWorker(1), name: '初期一般職場カード', effect: initialEffect },
        { round: 2, wage: getWagePerWorker(2), name: '露店', effect: '手札を1枚捨てて家計から$6を得る' },
        { round: 3, wage: getWagePerWorker(3), name: '市場', effect: '手札を2枚捨てて家計から$12を得る' },
        { round: 4, wage: getWagePerWorker(4), name: '高等学校', effect: '労働者を4人になるよう雇用する' },
        { round: 5, wage: getWagePerWorker(5), name: 'スーパーマーケット', effect: '手札を3枚捨てて家計から$18を得る' },
        { round: 6, wage: getWagePerWorker(6), name: '大学', effect: '労働者を5人になるよう雇用する' },
        { round: 7, wage: getWagePerWorker(7), name: '百貨店', effect: '手札を4枚捨てて家計から$24を得る' },
        { round: 8, wage: getWagePerWorker(8), name: '専門学校', effect: '労働者を1人雇用する（このラウンドから配置できる）' },
        { round: 9, wage: getWagePerWorker(9), name: '万博', effect: '手札を5枚捨てて家計から$30を得る' },
    ];
}

function RoundWorkplaceReferenceCard({
    currentRound,
    version,
}: {
    currentRound: number;
    version: GameState['version'];
}) {
    const rows = getRoundWorkplaceReferenceRows(version);
    return (
        <div className="round-reference-card">
            <div className="round-reference-head">
                <span>R</span>
                <span className="round-reference-worker-head"><IconWorker size="1em" /></span>
                <span>追加される職場 / 効果</span>
            </div>
            <div className="round-reference-body">
                {rows.map(row => (
                    <div
                        key={row.round}
                        className={`round-reference-row${row.round === currentRound ? ' current' : ''}`}
                    >
                        <div className="round-reference-round">{row.round}</div>
                        <div className="round-reference-wage">${row.wage}</div>
                        <div className="round-reference-text">
                            <div className="round-reference-name">{row.name}</div>
                            <div className="round-reference-effect">{row.effect}</div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function RoundWorkplaceReference({
    currentRound,
    version,
    width,
    height,
}: {
    currentRound: number;
    version: GameState['version'];
    width?: number;
    height?: number;
}) {
    const [isLongPressActive, setIsLongPressActive] = useState(false);
    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const cancelLongPress = useCallback(() => {
        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
        setIsLongPressActive(false);
    }, []);

    useEffect(() => {
        return () => {
            if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
        };
    }, []);

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === 'mouse') return;
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = setTimeout(() => {
            setIsLongPressActive(true);
            longPressTimerRef.current = null;
        }, 420);
    };

    return (
        <div
            className={`round-reference-widget${isLongPressActive ? ' long-press-active' : ''}`}
            tabIndex={0}
            aria-label="ラウンド職場早見表"
            style={width && height ? { width, height } : undefined}
            onPointerDown={handlePointerDown}
            onPointerUp={cancelLongPress}
            onPointerCancel={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onContextMenu={(event) => {
                if (isLongPressActive) event.preventDefault();
            }}
        >
            <div className="round-reference-mini round-reference-mini-desktop" aria-hidden="true">
                <RoundWorkplaceReferenceCard currentRound={currentRound} version={version} />
            </div>
            <div className="round-reference-mini-mobile" aria-hidden="true">
                <span className="round-reference-mini-mobile-icon"><IconLog size="0.9em" color="#e2bc6b" /></span>
            </div>
            <div className="round-reference-popover" role="tooltip">
                <RoundWorkplaceReferenceCard currentRound={currentRound} version={version} />
            </div>
        </div>
    );
}

/** タグバッジ JSX */
function TagBadges({ defId, compact = false }: { defId: string; compact?: boolean }) {
    if (defId === CONSUMABLE_DEF_ID) return null;
    const d = getCardDef(defId);
    return (
        <div style={{ display: 'flex', gap: compact ? 2 : 4, flexWrap: 'wrap', marginTop: compact ? 2 : 4, position: 'relative', zIndex: 1 }}>
            {d.tags.includes('farm') && renderTagBadge('farm', { compact })}
            {d.tags.includes('factory') && renderTagBadge('factory', { compact })}
            {d.unsellable && renderTagBadge('lock', { compact })}
        </div>
    );
}

/** effectText内の数値・キーワードを自動ハイライトして表示（Slay the Spire風） */
function renderEffectText(text: string): React.ReactNode {
    if (!text) return null;
    // 数値パターン: $15, 5枚, 3枚, +3VP, +6VP, -1, 2つ, 1人, 4枚
    // キーワード: 消費財, 農園, 工場, 売却不可, 手札, 山札, 捨て札, 家計, 負債, 労働者
    const pattern = /(\$\d+|\d+枚|\d+つ|\d+人|[+\-]\d+VP|\d+VP|コスト[+\-]?\d+|[※]?農園|[※]?工場|売却不可|消費財|手札|山札|捨て札|家計|負債トークン|負債|労働者|建物|建設|無料)/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let key = 0;
    while ((match = pattern.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(text.slice(lastIndex, match.index));
        }
        const m = match[0];
        // 数値系: ゴールドで太字, キーワード系: ティール色
        const isNumeric = /^\$?\d|^[+\-]\d|^コスト/.test(m);
        parts.push(
            <b key={key++} style={{
                color: isNumeric ? 'var(--gold-light)' : 'var(--teal)',
                fontWeight: 700,
            }}>{m}</b>
        );
        lastIndex = pattern.lastIndex;
    }
    if (lastIndex < text.length) {
        parts.push(text.slice(lastIndex));
    }
    return parts;
}

function isPaperThemeActive(): boolean {
    return isPaperTheme();
}

function toAssetUrl(path: string): string {
    return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

function collectCardsForPaperVariantMap(G: GameState): Array<Pick<Card, 'uid' | 'defId'>> {
    return [
        ...G.deck,
        ...G.discard,
        ...Object.values(G.players).flatMap(player => [
            ...player.hand,
            ...player.buildings.map(slot => slot.card),
        ]),
        ...(G.designOfficeState?.revealedCards ?? []),
    ];
}

function buildGamePaperAutomatonVariantMap(G: GameState): Record<string, string> {
    return buildPaperAutomatonVariantMap(collectCardsForPaperVariantMap(G), G.publicWorkplaces);
}

function toDisplayCardRef(card: Pick<Card, 'uid' | 'defId'>, paperAutomatonVariantMap: Record<string, string>): ThemedCardImageRef {
    return {
        uid: card.uid,
        defId: card.defId,
        paperVariant: card.defId === 'gl_automaton' ? paperAutomatonVariantMap[card.uid] : undefined,
    };
}

function toSoldWorkplaceDisplayCardRef(
    workplace: Pick<Workplace, 'id' | 'fromBuildingDefId'>,
    paperAutomatonVariantMap: Record<string, string>,
): ThemedCardImageRef | null {
    if (!workplace.fromBuildingDefId) return null;
    const soldCardUid = getSoldWorkplaceCardUid(workplace.id);
    return {
        defId: workplace.fromBuildingDefId,
        paperVariant: workplace.fromBuildingDefId === 'gl_automaton' && soldCardUid
            ? paperAutomatonVariantMap[soldCardUid]
            : undefined,
    };
}

function PaperFaceImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
    return (
        <img
            src={toAssetUrl(src)}
            alt={alt}
            loading="eager"
            decoding="async"
            className={className}
            style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: 'calc(100% + 2px)',
                height: 'calc(100% + 2px)',
                transform: 'translate(-50%, -50%)',
                objectFit: 'contain',
                pointerEvents: 'none',
                userSelect: 'none',
            }}
        />
    );
}

/** カード背景画像: 通常テーマでは半透明背景、紙版では完成カード面をそのまま表示 */
function CardBgImage({ card }: { card: ThemedCardImageRef }) {
    const themedPath = getThemedCardImagePathForCard(card);
    if (!themedPath) return null;
    const alt = card.defId === CONSUMABLE_DEF_ID ? '消費財' : getCardDef(card.defId).name;
    if (isPaperThemeActive()) {
        return <PaperFaceImage src={themedPath} alt={alt} className="paper-card-face-image" />;
    }
    return <BgImageOverlay src={toAssetUrl(themedPath)} />;
}

/** ラウンド番号 → 職場ID マッピング (game.ts getRoundWorkplaceInfoから取得) */
function getRoundWorkplaceId(round: number): string {
    return getRoundWorkplaceInfo(round)?.id ?? '';
}

/** 職場ID → カード画像パス マッピング */
function getWorkplaceImage(wpId: string): string | null {
    const map: Record<string, string> = {
        quarry: 'cards/quarry.png',
        mine: 'cards/mine.png',
        school: 'cards/school.png',
        carpenter: 'cards/carpenter.png',
        ruins: 'cards/ruins.png',
        shinjuku: 'cards/tokyo/shinjuku_station.png',
        stall: 'cards/stall.png',
        market: 'cards/market.png',
        high_school: 'cards/highschool.png',
        supermarket: 'cards/supermarket.png',
        university: 'cards/university.png',
        dept_store: 'cards/department_store.png',
        vocational: 'cards/vocational_school.png',
        expo: 'cards/world_expo.png',
    };
    // carpenter_2, carpenter_3 等の派生IDにも対応
    if (wpId.startsWith('carpenter')) return map.carpenter;
    return map[wpId] ?? null;
}

/** 職場カード背景画像: テキストの背面に半透明で表示 */
function WorkplaceBgImage({ wpId }: { wpId: string }) {
    const img = getWorkplaceImage(wpId);
    if (!img) return null;
    const themedImg = getResolvedWorkplaceImagePath(img);
    if (isPaperThemeActive()) {
        return <PaperFaceImage src={`/${themedImg.replace(/^\//, '')}`} alt={wpId} className="paper-card-face-image" />;
    }
    return <BgImageOverlay src={`${import.meta.env.BASE_URL}${themedImg}`} />;
}

function PaperDeckFaceImage({
    deckKind,
    version,
}: {
    deckKind: 'building' | 'consumable';
    version: GameState['version'];
}) {
    const src = getResolvedDeckFaceAssetPath(deckKind, version);
    if (!src) return null;
    const alt = deckKind === 'building' ? '建物デッキ' : '消費財デッキ';
    return <PaperFaceImage src={src} alt={alt} className="paper-card-face-image paper-deck-face-image" />;
}

/** CPU自動プレイ用: GameStateのフェーズ・選択状態を一意表現する文字列を生成
 *  P2Pの非同期更新で同じstateに対してmoveを重複発行するのを防止する */
function computeCpuStateSignature(G: GameState, activePid: string): string {
    const parts: string[] = [G.phase, String(G.round), String(G.activePlayer), activePid, String(G.log.length)];
    if (G.discardState) parts.push('ds', String(G.discardState.count), ...G.discardState.selectedIndices.map(String));
    if (G.paydayState) {
        const pps = G.paydayState.playerStates[activePid];
        if (pps) parts.push(
            'ps',
            pps.step,
            String(pps.confirmed),
            String(pps.excessCount),
            ...pps.selectedBuildingIndices.map(String),
            ...pps.selectedIndices.map(i => `d${i}`)
        );
    }
    if (G.cleanupState) {
        const cps = G.cleanupState.playerStates[activePid];
        if (cps) parts.push('cs', String(cps.confirmed), ...cps.selectedIndices.map(String));
    }
    if (G.dualConstructionState) parts.push('dc', ...G.dualConstructionState.selectedCardIndices.map(String));
    if (G.designOfficeState) parts.push('do', String(G.designOfficeState.revealedCards.length));
    if (G.buildState) parts.push('bs', G.buildState.action);
    const tkG = asTokyoState(G);
    if (tkG) {
        if (tkG.shinjukuState) parts.push('sj', String(tkG.shinjukuState.revealedCards.length));
        if (tkG.kasumigasekiState) parts.push('ks', String(tkG.kasumigasekiState.targets.length));
        if (tkG.yamanoteState) parts.push('ym', String(tkG.yamanoteState.eligibleBuildingIndices.length));
        if (tkG.roppongiState) parts.push('rp', String(tkG.roppongiState.options.length));
        if (tkG.towamanState) parts.push('tw', String(tkG.towamanState.selectedDemolishIndex ?? -1));
    }
    return parts.join('|');
}



// ============================================================
// メインBoard
// ============================================================
export function Board({ G: rawG, ctx, moves, playerID, cpuConfig, onRematch, onExit, exitLabel, tutorial }: BoardProps<GameState> & { cpuConfig?: CPUConfig; tutorial?: boolean; onRematch?: (replay?: string) => void; onRetry?: (actions: NonNullable<GameState['learnedMatch']>['actions']) => void; onExit?: () => void; exitLabel?: string; previousReplay?: string }) {
    const currentTheme = getCurrentTheme();
    const paperTheme = currentTheme === 'paper';
    const cardAspectRatio = getThemeCardAspectRatio(currentTheme);
    const [showDiscard, setShowDiscard] = useState(false);
    // NPC手札表示トグル（pid → 表示中かどうか）
    const [npcHandVisible, setNpcHandVisible] = useState<Record<string, boolean>>({});
    // CPUミープル飛行アニメーション中フラグ（useEffect再発火防止用）
    const cpuAnimInProgressRef = useRef(false);
    // フィーチャーフラグ (デバッグパネルでリアルタイム切替可能)
    const [featureFlags, setFeatureFlags] = useState<FeatureFlags>({ ...FEATURE_DEFAULTS });
    const [showDebugPanel, setShowDebugPanel] = useState(false);
    const [isMobileTouchUi, setIsMobileTouchUi] = useState(matchesTouchOptimizedUi);
    const [isLandscapePhone, setIsLandscapePhone] = useState(matchesPhoneUi);
    const [isPortraitPhone, setIsPortraitPhone] = useState(matchesPortraitPhoneUi);
    const [opponentDetailsPid, setOpponentDetailsPid] = useState<string | null>(null);
    const [showPhoneRoundReference, setShowPhoneRoundReference] = useState(false);
    // スマホ横向き：カードを押したときの詳しい表示と、メニュー
    const [phoneSheet, setPhoneSheet] = useState<PhoneSheetSpec | null>(null);
    // 長押しで浮き上がるカード（指を離すと消える。説明を見るだけで、配置や建設は起きない）
    const [phoneLift, setPhoneLift] = useState<{
        spec: PhoneSheetSpec;
        rect: { x: number; y: number; w: number; h: number };
        safe: { t: number; r: number; b: number; l: number };
    } | null>(null);
    const [showPhoneMenu, setShowPhoneMenu] = useState(false);
    // 即配置（オフが既定：職場をタップすると説明を出し「ここに置く」で配置する）
    // チュートリアルは、職場の説明を読んでから置けるよう即配置を切って始める
    const [instantPlace, setInstantPlace] = useState(() => !tutorial && readInstantPlace());
    const [showMatchGuide, setShowMatchGuide] = useState(false);
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const exitDialog = useRef<HTMLDialogElement>(null);
    useLayoutEffect(() => {
        if (showExitConfirm && exitDialog.current && !exitDialog.current.open) {
            exitDialog.current.showModal();
            exitDialog.current.focus({ preventScroll: true });
        }
    }, [showExitConfirm]);
    useEffect(() => {
        const handleRequestExitConfirm = () => setShowExitConfirm(true);
        window.addEventListener('ne:request-exit-confirm', handleRequestExitConfirm);
        return () => window.removeEventListener('ne:request-exit-confirm', handleRequestExitConfirm);
    }, []);
    useEffect(() => {
        if (!showPhoneMenu && !phoneSheet && opponentDetailsPid === null) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (showPhoneMenu) setShowPhoneMenu(false);
            else if (phoneSheet) setPhoneSheet(null);
            else if (opponentDetailsPid !== null) setOpponentDetailsPid(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [showPhoneMenu, phoneSheet, opponentDetailsPid]);
    const [fullscreenNotice, setFullscreenNotice] = useState<string | null>(null);
    const fullscreenNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const showFullscreenNotice = useCallback((message: string) => {
        setFullscreenNotice(message);
        if (fullscreenNoticeTimerRef.current) clearTimeout(fullscreenNoticeTimerRef.current);
        fullscreenNoticeTimerRef.current = setTimeout(() => {
            fullscreenNoticeTimerRef.current = null;
            setFullscreenNotice(null);
        }, 4000);
    }, []);
    useEffect(() => () => {
        if (fullscreenNoticeTimerRef.current) clearTimeout(fullscreenNoticeTimerRef.current);
    }, []);
    const [showPhoneBuildings, setShowPhoneBuildings] = useState(false);
    const [showDebtCards, setShowDebtCards] = useState(false);
    // スマホ横向きは、選んだテーマに関係なく専用の見た目（紙版の絵）にする。向きが変わったら付け替えて描き直す
    const [, forceThemeRender] = useState(0);
    useLayoutEffect(() => {
        const root = document.documentElement;
        let want: string = 'paper';
        if (!isLandscapePhone) {
            try { want = resolveInitialTheme(localStorage); } catch { want = 'paper'; }
        }
        const current = root.dataset.theme ?? 'default';
        if (current === want) return;
        if (want === 'default') delete root.dataset.theme; else root.dataset.theme = want;
        forceThemeRender(n => n + 1);
    }, [isLandscapePhone]);
    const [hoverInteractionsEnabled, setHoverInteractionsEnabled] = useState(canUseHoverInteractions);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isFullscreenSupported, setIsFullscreenSupported] = useState(false);
    const [showFullscreenFallback, setShowFullscreenFallback] = useState(false);
    const [showReloadWarningHint, setShowReloadWarningHint] = useState(() => isLikelyIOSBrowser());
    const boardLayoutRef = useRef<HTMLDivElement | null>(null);
    const workplacesAreaRef = useRef<HTMLDivElement | null>(null);
    const [workplacesHasMoreBelow, setWorkplacesHasMoreBelow] = useState(false);
    const myStatusPanelRef = useRef<HTMLDivElement | null>(null);
    const myStatusBadgesRef = useRef<HTMLDivElement | null>(null);
    const [roundReferenceSize, setRoundReferenceSize] = useState({ width: 74, height: 108 });
    // 手札長押し/ホバープレビュー用
    // プレビューデータ型: カード or 公共職場
    type PreviewData =
        | { type: 'card'; card: ThemedCardImageRef }
        | { type: 'workplace'; wpId: string; name: string; effectText: string; multipleAllowed: boolean };
    type HoverPreviewMode = 'auto' | 'above-hand';
    type PlacementDelta =
        | { playerId: string; moveName: 'placeWorker'; targetId: string }
        | { playerId: string; moveName: 'placeWorkerOnBuilding'; targetId: string };
    const [previewData, setPreviewData] = useState<PreviewData | null>(null);
    const previewDataRef = useRef<PreviewData | null>(null);
    const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const previewSourceRef = useRef<'press' | 'hover' | null>(null);
    const isMobileTouchUiRef = useRef(isMobileTouchUi);
    // pressingCardIdxはuseRefで管理（再レンダリングによるonPointerLeave発火を防ぐ）
    const pressingCardIdxRef = useRef<number | null>(null);
    const hoverPreviewModeRef = useRef<HoverPreviewMode>('auto');
    // ホバープレビュー中かどうかのフラグ（閉じ方の制御用）
    const isHoverPreviewRef = useRef(false);
    // ホバープレビュー元カードの位置（カーソル離脱検知用）
    const hoverCardRectRef = useRef<DOMRect | null>(null);
    const animationRectCacheRef = useRef<{
        players: Record<string, DOMRect>;
        workplaces: Record<string, DOMRect>;
        buildings: Record<string, DOMRect>;
    }>({
        players: {},
        workplaces: {},
        buildings: {},
    });
    const handledPlacementAnimationSeqRef = useRef(rawG.lastPlacementEvent?.seq ?? 0);
    const activePlacementAnimationSeqRef = useRef<number | null>(null);
    useEffect(() => {
        previewDataRef.current = previewData;
    }, [previewData]);
    useEffect(() => {
        isMobileTouchUiRef.current = isMobileTouchUi;
    }, [isMobileTouchUi]);
    useEffect(() => {
        const update = () => {
            setIsMobileTouchUi(matchesTouchOptimizedUi());
            setIsLandscapePhone(matchesPhoneUi());
            setIsPortraitPhone(matchesPortraitPhoneUi());
            setHoverInteractionsEnabled(canUseHoverInteractions());
        };
        update();
        return watchInteractionModeChanges(update);
    }, []);
    useEffect(() => {
        if (!isPortraitPhone) {
            setWorkplacesHasMoreBelow(false);
            return;
        }
        const el = workplacesAreaRef.current;
        if (!el) return;
        // 縦向きは幅基準の4列固定（手番・建物・ヒントでカードサイズが跳ねない）。後半はトレイ内スクロールで全て届く。
        const update = () => {
            const hasMore = el.scrollHeight > el.clientHeight + 2 && (el.scrollTop + el.clientHeight < el.scrollHeight - 2);
            setWorkplacesHasMoreBelow(prev => (prev === hasMore ? prev : hasMore));
        };
        update();
        el.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update, { passive: true });
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
        ro?.observe(el);
        const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(update) : null;
        mo?.observe(el, { childList: true, subtree: true });
        return () => {
            el.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
            ro?.disconnect();
            mo?.disconnect();
        };
    }, [isPortraitPhone, rawG.publicWorkplaces.length, rawG.round, rawG.phase]);

    const syncFullscreenState = useCallback(() => {
        if (typeof document === 'undefined') return;
        const doc = document as FullscreenCapableDocument;
        const target = boardLayoutRef.current as FullscreenCapableElement | null;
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
        setShowFullscreenFallback(shouldUseIPhoneFallback);
    }, []);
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
        const target = boardLayoutRef.current as FullscreenCapableElement | null;
        if (!target) return;
        soundManager.playSFX('click');
        try {
            if (showFullscreenFallback) {
                showFullscreenNotice(getFullscreenFallbackMessage());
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
            if (showFullscreenFallback) {
                showFullscreenNotice(getFullscreenFallbackMessage());
            }
        } catch (error) {
            console.warn('Failed to toggle fullscreen mode.', error);
            if (showFullscreenFallback) {
                showFullscreenNotice(getFullscreenFallbackMessage());
            }
        }
    }, [showFullscreenFallback, showFullscreenNotice]);
    const clearPreviewTimer = () => {
        if (previewTimerRef.current) { clearTimeout(previewTimerRef.current); previewTimerRef.current = null; }
    };
    // カード用プレビュー開始
    const startCardPreview = (card: Pick<Card, 'uid' | 'defId'>, cardIdx?: number, previewMode: HoverPreviewMode = 'auto') => {
        if (isLandscapePhone) return;
        clearPreviewTimer();
        isHoverPreviewRef.current = false;
        hoverPreviewModeRef.current = previewMode;
        previewSourceRef.current = 'press';
        pressingCardIdxRef.current = cardIdx ?? null;
        previewTimerRef.current = setTimeout(() => {
            setPreviewData({ type: 'card', card: getDisplayCardRef(card) });
        }, TIMING.LONG_PRESS_MS);
    };
    // 公共職場用プレビュー開始
    const startWorkplacePreview = (wp: { id: string; name: string; effectText: string; multipleAllowed: boolean; fromBuildingDefId?: string }, cardIdx: number) => {
        if (isLandscapePhone) return;
        clearPreviewTimer();
        isHoverPreviewRef.current = false;
        hoverPreviewModeRef.current = 'auto';
        previewSourceRef.current = 'press';
        pressingCardIdxRef.current = cardIdx;
        previewTimerRef.current = setTimeout(() => {
            // 売却建物（fromBuildingDefIdあり）はCardDefフォーマットで表示
            if (wp.fromBuildingDefId) {
                const soldCard = getSoldWorkplaceDisplayCard(wp);
                if (soldCard) setPreviewData({ type: 'card', card: soldCard });
            } else {
                setPreviewData({ type: 'workplace', wpId: wp.id, name: wp.name, effectText: wp.effectText, multipleAllowed: wp.multipleAllowed });
            }
        }, TIMING.LONG_PRESS_MS);
    };
    // ホバーによるカードプレビュー開始（eから元カードの位置を記録）
    const startHoverCardPreview = (card: Pick<Card, 'uid' | 'defId'>, cardIdx: number, e: React.PointerEvent) => {
        if (!featureFlags.HOVER_PREVIEW || !hoverInteractionsEnabled) return;
        clearPreviewTimer();
        // 既存のホバープレビューがあれば閉じてから新しいプレビューを開始
        if (isHoverPreviewRef.current) {
            isHoverPreviewRef.current = false;
            setPreviewData(null);
        }
        hoverCardRectRef.current = (e.currentTarget as HTMLElement).getBoundingClientRect();
        hoverPreviewModeRef.current = 'auto';
        previewSourceRef.current = 'hover';
        pressingCardIdxRef.current = cardIdx;
        previewTimerRef.current = setTimeout(() => {
            isHoverPreviewRef.current = true;
            setPreviewData({ type: 'card', card: getDisplayCardRef(card) });
        }, TIMING.HOVER_PREVIEW_MS);
    };
    const startHoverCardPreviewWithMode = (card: Pick<Card, 'uid' | 'defId'>, cardIdx: number, e: React.PointerEvent, hoverMode: HoverPreviewMode) => {
        if (!featureFlags.HOVER_PREVIEW || !hoverInteractionsEnabled) return;
        clearPreviewTimer();
        if (isHoverPreviewRef.current) {
            isHoverPreviewRef.current = false;
            setPreviewData(null);
        }
        hoverCardRectRef.current = (e.currentTarget as HTMLElement).getBoundingClientRect();
        hoverPreviewModeRef.current = hoverMode;
        previewSourceRef.current = 'hover';
        pressingCardIdxRef.current = cardIdx;
        previewTimerRef.current = setTimeout(() => {
            isHoverPreviewRef.current = true;
            setPreviewData({ type: 'card', card: getDisplayCardRef(card) });
        }, TIMING.HOVER_PREVIEW_MS);
    };
    // ホバーによる職場プレビュー開始（eから元カードの位置を記録）
    const startHoverWorkplacePreview = (wp: { id: string; name: string; effectText: string; multipleAllowed: boolean; fromBuildingDefId?: string }, cardIdx: number, e: React.PointerEvent) => {
        if (!featureFlags.HOVER_PREVIEW || !hoverInteractionsEnabled) return;
        clearPreviewTimer();
        if (isHoverPreviewRef.current) {
            isHoverPreviewRef.current = false;
            setPreviewData(null);
        }
        hoverCardRectRef.current = (e.currentTarget as HTMLElement).getBoundingClientRect();
        hoverPreviewModeRef.current = 'auto';
        previewSourceRef.current = 'hover';
        pressingCardIdxRef.current = cardIdx;
        previewTimerRef.current = setTimeout(() => {
            isHoverPreviewRef.current = true;
            if (wp.fromBuildingDefId) {
                const soldCard = getSoldWorkplaceDisplayCard(wp);
                if (soldCard) setPreviewData({ type: 'card', card: soldCard });
            } else {
                setPreviewData({ type: 'workplace', wpId: wp.id, name: wp.name, effectText: wp.effectText, multipleAllowed: wp.multipleAllowed });
            }
        }, TIMING.HOVER_PREVIEW_MS);
    };
    // ホバープレビュー中にカーソルが元カード領域外に出たか判定（暗転モード用: オーバーレイがポインタイベントを受ける場合）
    const handlePreviewPointerMove = (e: React.PointerEvent) => {
        if (!isHoverPreviewRef.current || !hoverCardRectRef.current) return;
        const r = hoverCardRectRef.current;
        const margin = 20; // 少し余裕を持たせる
        if (e.clientX < r.left - margin || e.clientX > r.right + margin ||
            e.clientY < r.top - margin || e.clientY > r.bottom + margin) {
            closePreview();
        }
    };
    // ホバー離脱時のプレビュー終了
    // no-darkenモード: オーバーレイがpointer-events:noneなのでカードのonPointerLeaveが正常発火→プレビューを閉じる
    // darkenモード: オーバーレイがポインタを奪うため即発火→タイマーキャンセルのみ（handlePreviewPointerMoveで閉じる）
    const endHoverPreview = () => {
        clearPreviewTimer();
        pressingCardIdxRef.current = null;
        if (previewSourceRef.current === 'hover') previewSourceRef.current = null;
        if (isHoverPreviewRef.current && !featureFlags.DARKEN_ON_PREVIEW) {
            isHoverPreviewRef.current = false;
            hoverPreviewModeRef.current = 'auto';
            hoverCardRectRef.current = null;
            setPreviewData(null);
        }
    };
    const endPreview = () => {
        clearPreviewTimer();
        pressingCardIdxRef.current = null;
        if (previewSourceRef.current === 'press' && !previewDataRef.current) previewSourceRef.current = null;
        // プレビュー表示済みの場合は閉じない（オーバーレイのクリックで閉じる）
    };
    const closePreview = () => {
        clearPreviewTimer();
        pressingCardIdxRef.current = null;
        isHoverPreviewRef.current = false;
        hoverPreviewModeRef.current = 'auto';
        hoverCardRectRef.current = null;
        previewSourceRef.current = null;
        setPreviewData(null);
    };
    // no-darkenモードのホバープレビュー中: documentクリックで閉じる
    // （プレビューカードがpointer-events:noneのため、onClickでは閉じられない）
    useEffect(() => {
        if (!previewData || !isHoverPreviewRef.current || featureFlags.DARKEN_ON_PREVIEW) return;
        const handler = () => closePreview();
        document.addEventListener('pointerdown', handler);
        return () => document.removeEventListener('pointerdown', handler);
    });
    useEffect(() => {
        const handlePressPreviewRelease = () => {
            if (previewSourceRef.current !== 'press') return;
            clearPreviewTimer();
            pressingCardIdxRef.current = null;
            if (isMobileTouchUiRef.current && previewDataRef.current) {
                isHoverPreviewRef.current = false;
                hoverPreviewModeRef.current = 'auto';
                hoverCardRectRef.current = null;
                previewSourceRef.current = null;
                setPreviewData(null);
                return;
            }
            if (!previewDataRef.current) previewSourceRef.current = null;
        };
        document.addEventListener('pointerup', handlePressPreviewRelease, true);
        document.addEventListener('pointercancel', handlePressPreviewRelease, true);
        return () => {
            document.removeEventListener('pointerup', handlePressPreviewRelease, true);
            document.removeEventListener('pointercancel', handlePressPreviewRelease, true);
        };
    }, []);
    // 統一タッチ・長押し・二重入力防止ガード（§12, §15, §37）
    const touchGestureRef = useRef<{ x: number; y: number; moved: boolean; longPressed: boolean } | null>(null);
    const longPressSuppressedUntilRef = useRef<number>(0);
    const lastPlaceLockRef = useRef<number>(0);
    const phoneLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearPhoneLongPress = useCallback(() => {
        if (phoneLongPressTimerRef.current) {
            clearTimeout(phoneLongPressTimerRef.current);
            phoneLongPressTimerRef.current = null;
        }
    }, []);

    const beginTouchTrack = useCallback((e: React.PointerEvent, onLongPress?: (pressed: HTMLElement) => void) => {
        clearPhoneLongPress();
        touchGestureRef.current = { x: e.clientX, y: e.clientY, moved: false, longPressed: false };
        const pressed = e.currentTarget as HTMLElement;
        if (onLongPress) {
            phoneLongPressTimerRef.current = setTimeout(() => {
                phoneLongPressTimerRef.current = null;
                if (touchGestureRef.current && !touchGestureRef.current.moved) {
                    touchGestureRef.current.longPressed = true;
                    longPressSuppressedUntilRef.current = Date.now() + 450;
                    triggerHaptic('select');
                    soundManager.playSFX('click', { volume: 0.55 });
                    onLongPress(pressed);
                }
            }, 380);
        }
    }, [clearPhoneLongPress]);
    // 長押し：押したカードをその場から浮き上がらせる（指を離すと戻る）
    const liftCard = useCallback((spec: PhoneSheetSpec) => (pressed: HTMLElement) => {
        const r = pressed.getBoundingClientRect();
        // ノッチ・ホームバーを避けるため、画面の安全な範囲をその場で測る
        const probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:env(safe-area-inset-top,0px);right:env(safe-area-inset-right,0px);bottom:env(safe-area-inset-bottom,0px);left:env(safe-area-inset-left,0px)';
        document.body.appendChild(probe);
        const pr = probe.getBoundingClientRect();
        probe.remove();
        const safe = { t: pr.top, l: pr.left, r: Math.max(0, window.innerWidth - pr.right), b: Math.max(0, window.innerHeight - pr.bottom) };
        setPhoneLift({ spec, rect: { x: r.left, y: r.top, w: r.width, h: r.height }, safe });
    }, []);
    useEffect(() => {
        if (!phoneLift) return;
        const release = () => setPhoneLift(null);
        window.addEventListener('pointerup', release, true);
        window.addEventListener('pointercancel', release, true);
        window.addEventListener('blur', release);
        return () => {
            window.removeEventListener('pointerup', release, true);
            window.removeEventListener('pointercancel', release, true);
            window.removeEventListener('blur', release);
        };
    }, [phoneLift]);

    const moveTouchTrack = useCallback((e: React.PointerEvent) => {
        const g = touchGestureRef.current;
        if (!g || g.moved) return;
        const dx = e.clientX - g.x;
        const dy = e.clientY - g.y;
        if (dx * dx + dy * dy > 100) {
            g.moved = true;
            clearPhoneLongPress();
            clearPreviewTimer();
        }
    }, [clearPhoneLongPress]);

    const endTouchTrack = useCallback(() => {
        clearPhoneLongPress();
    }, [clearPhoneLongPress]);

    const shouldSuppressClick = useCallback(() => {
        if (Date.now() < longPressSuppressedUntilRef.current) return true;
        const g = touchGestureRef.current;
        if (g && (g.moved || g.longPressed)) {
            touchGestureRef.current = null;
            return true;
        }
        return false;
    }, []);

    // クリック配置モード: 職場を直接クリックするだけでワーカーを配置
    const handleWorkplaceClickPlace = (wpId: string) => {
        if (!featureFlags.CLICK_PLACE_WORKER) return;
        if (rawG.phase !== 'work' || !canInteract || curPid !== myPid) return;
        const now = Date.now();
        if (now - lastPlaceLockRef.current < 160) return;
        // 利用可能なワーカーがあるか確認
        const realMyPlayer = rawG.players[myPid];
        if (!realMyPlayer || realMyPlayer.availableWorkers <= 0) return;
        // ドラッグ中は無視（ドラッグ操作と競合しないように）
        if (workerDragRef.current) return;
        const targetWp = rawG.publicWorkplaces.find(w => w.id === wpId);
        if (targetWp && !canPlacePublicWorkplace(rawG, realMyPlayer, targetWp)) {
            if (!previewDataRef.current) soundManager.playSFX('error');
            return;
        }
        lastPlaceLockRef.current = now;
        soundManager.playSFX('click');
        triggerHaptic('place');
        prepareDrawDetection();
        const t0 = performance.now();
        moves.placeWorker(wpId);
        perfMetrics.record('gameLogic', performance.now() - t0);
    };
    // スマホ・PC共通：配置可能な職場はタップで即時配置、置けない職場は詳細シートを開く（長押しでも詳細表示可）
    const handleWorkplaceTap = (wpId: string) => {
        if (shouldSuppressClick()) return;
        if (isLandscapePhone && !instantPlace) {
            // 即配置オフ：まず説明を出し、「ここに置く」で配置する
            soundManager.playSFX('click');
            setPhoneSheet({ kind: 'workplace', wpId });
            return;
        }
        if (isLandscapePhone) {
            const realMyPlayer = rawG.players[myPid];
            const targetWp = rawG.publicWorkplaces.find(w => w.id === wpId);
            const canPlaceNow = rawG.phase === 'work' && canInteract && curPid === myPid
                && !!realMyPlayer && realMyPlayer.availableWorkers > 0
                && !!targetWp && canPlacePublicWorkplace(rawG, realMyPlayer, targetWp);
            if (canPlaceNow) {
                handleWorkplaceClickPlace(wpId);
                return;
            }
            soundManager.playSFX('click');
            setPhoneSheet({ kind: 'workplace', wpId });
            return;
        }
        handleWorkplaceClickPlace(wpId);
    };
    const [showLog, setShowLog] = useState(false);
    const [learnedError, setLearnedError] = useState(false);
    const searchClient = useRef<ReturnType<typeof createLearnedSearchClient> | null>(null);
    const currentLearnedMatch = useRef(rawG.learnedMatch);
    currentLearnedMatch.current = rawG.learnedMatch;
    useEffect(() => () => searchClient.current?.dispose(), []);
    useEffect(() => {
        if (rawG.learnedMatch) saveLearnedReplay(rawG.learnedMatch, rawG.finalScores);
    }, [rawG.learnedMatch, rawG.finalScores]);
    const [muted, setMuted] = useState(soundManager.getSettings().isMuted);
    const [showSettings, setShowSettings] = useState(false);
    // ラウンド変化アナウンス
    const [roundAnnounce, setRoundAnnounce] = useState<number | null>(null);
    // ラウンドカードフリップ用
    const [flipRound, setFlipRound] = useState<number | null>(null);
    // ラウンドカード移動アニメーション用
    const [roundCardAnim, setRoundCardAnim] = useState<{ round: number; phase: 'flip' | 'move' | 'settled'; deckRect: DOMRect | null; targetRect: DOMRect | null } | null>(null);
    // ラウンド追加職場のスロット位置参照（移動先取得用）
    const roundWorkplaceRefs = useRef<Record<number, HTMLDivElement | null>>({});
    const prevRoundRef = useRef(rawG.round);
    const soldBuildingsRef = useRef<HTMLDivElement>(null);
    const curPid = ctx.currentPlayer;
    const assist = useAssist(rawG, curPid, !!cpuConfig?.learned?.assist && !!rawG.learnedMatch);
    // メセナの上達モード（労働フェーズの先読み）。学習AI戦で、設定でオンにしたときだけ
    const mecenatAssist = useMecenatAssist(rawG, curPid,
        rawG.version === 'mecenat' && !!cpuConfig?.mecenatLearned?.assist && !!mecenatRecord(rawG)?.assist);
    const curIdx = parseInt(curPid);
    // CPU対戦: 最後に手番だった人間プレイヤーIDを保持（CPUターン中のmyPid固定用）
    const lastHumanPidRef = useRef(
        cpuConfig?.enabled && cpuConfig.cpuPlayers.includes(curPid)
            ? Object.keys(rawG.players).find(pid => !cpuConfig.cpuPlayers.includes(pid)) ?? curPid
            : curPid
    );

    // プレイヤーごとのミープル色マッピング
    const PLAYER_COLORS = ['blue', 'green', 'yellow', 'purple'];
    const getMeepleSrc = (playerIndex: number) => `${import.meta.env.BASE_URL}meeples/p${playerIndex + 1}_${PLAYER_COLORS[playerIndex]}.png`;
    // ワーカードラッグ状態（Refベース: documentリスナーから常に最新値を参照）
    const workerDragRef = useRef<{ x: number; y: number; hoveredUid: string | null; workerIndex: number; width: number; height: number } | null>(null);
    const [workerDragRender, setWorkerDragRender] = useState<typeof workerDragRef.current>(null);
    // movesへの最新参照（マウント時1回のdocumentリスナーから使用）
    const movesRef = useRef(moves);
    movesRef.current = moves;
    // prepareDrawDetectionへの最新参照（ドローモーション発火用）
    const prepareDrawDetectionRef = useRef<(discardCount?: number, drawUpOnly?: boolean) => void>(() => { });

    // Phase 4: アニメーションとゲームロジックの分離（UI凍結を廃止し並列演出で表現）
    const frozenGRef = useRef(rawG);
    const drawAnimRef = useRef(false);
    const [drawAnimTick] = useState(0);
    const lastMoveRef = useRef<{ pid: string; handCount: number; drawUpOnly?: boolean } | null>(null);
    frozenGRef.current = rawG;
    const G = rawG;
    const phoneRoundRef = useRef(G.round);
    const [phoneRoundAnnounce, setPhoneRoundAnnounce] = useState<number | null>(null);
    useEffect(() => {
        const advanced = phoneRoundRef.current !== G.round;
        phoneRoundRef.current = G.round;
        if (!isLandscapePhone) {
            setPhoneRoundAnnounce(null);
            return;
        }
        if (!advanced) return;
        setPhoneRoundAnnounce(G.round);
        const timer = setTimeout(() => setPhoneRoundAnnounce(null), 800);
        return () => clearTimeout(timer);
    }, [G.round, isLandscapePhone]);
    const paperAutomatonVariantMap = useMemo(() => buildGamePaperAutomatonVariantMap(rawG), [rawG]);
    const getDisplayCardRef = useCallback(
        (card: Pick<Card, 'uid' | 'defId'>): ThemedCardImageRef => toDisplayCardRef(card, paperAutomatonVariantMap),
        [paperAutomatonVariantMap],
    );
    const getSoldWorkplaceDisplayCard = useCallback(
        (workplace: Pick<Workplace, 'id' | 'fromBuildingDefId'>): ThemedCardImageRef | null => (
            toSoldWorkplaceDisplayCardRef(workplace, paperAutomatonVariantMap)
        ),
        [paperAutomatonVariantMap],
    );
    const displayPhase = G.phase;
    const wage = getWagePerWorker(G.round);

    // ドローアニメーション中のUI表示凍結用
    // アニメーション中は前プレイヤーの表示を維持（ターンが即遷移して見えない問題の対策）
    const prevCurPidRef = useRef(curPid);
    const displayCurPid = drawAnimRef.current ? prevCurPidRef.current : curPid;
    const displayCurIdx = parseInt(displayCurPid);
    // アニメーション中でない場合のみ前の値を更新
    if (!drawAnimRef.current) {
        prevCurPidRef.current = curPid;
    }

    // ====== P2P対応 ======
    // playerIDがあればP2P（オンライン）モード、なければホットシート/CPU対戦
    // CPU対戦モード: CPUターン中はmyPidを直前の人間プレイヤーに固定（手札丸見え防止）
    // 全員CPUの場合は観戦モード → 従来通り手番プレイヤーに追従
    const allCpu = !!(cpuConfig?.enabled && cpuConfig.cpuPlayers.length >= ctx.numPlayers);
    const isCpuTurn = !!(cpuConfig?.enabled && !allCpu && cpuConfig.cpuPlayers.includes(curPid));
    if (cpuConfig?.enabled && !cpuConfig.cpuPlayers.includes(curPid)) {
        lastHumanPidRef.current = curPid; // 人間ターン時のみ更新
    }
    // ドローアニメーション中はmyPidを前プレイヤーに固定（ホットシートで正しい手札を追跡するため）
    const myPid = playerID ?? (isCpuTurn
        ? lastHumanPidRef.current
        : (drawAnimRef.current ? displayCurPid : curPid));
    const isOnline = playerID !== null && playerID !== undefined;
    // オンラインの給料日・手札整理：無印・メセナ・グローリーは全員が同時に処理する。
    // トウキョウは1人ずつ順番に処理する（ゲーム側が手番のプレイヤーの操作だけを受け付ける）
    const concurrentSettlement = isOnline && !isTokyoState(rawG);
    const isModalPhase = false;

    useLayoutEffect(() => {
        const recalculateRoundReferenceSize = () => {
            const panel = myStatusPanelRef.current;
            const badges = myStatusBadgesRef.current;
            if (!panel || !badges) return;
            const panelRect = panel.getBoundingClientRect();
            const badgesRect = badges.getBoundingClientRect();
            const referenceGap = isMobileTouchUi ? 1 : 8;
            const minHeight = isMobileTouchUi ? 34 : 44;
            const availableHeight = Math.max(minHeight, panelRect.bottom - badgesRect.bottom - referenceGap);
            const height = Math.round(Math.min(108, availableHeight));
            const width = Math.round(height * 74 / 108);
            setRoundReferenceSize(prev => (
                prev.width === width && prev.height === height ? prev : { width, height }
            ));
        };

        recalculateRoundReferenceSize();
        window.addEventListener('resize', recalculateRoundReferenceSize);

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(recalculateRoundReferenceSize);
            if (myStatusPanelRef.current) observer.observe(myStatusPanelRef.current);
            if (myStatusBadgesRef.current) observer.observe(myStatusBadgesRef.current);
        }

        return () => {
            window.removeEventListener('resize', recalculateRoundReferenceSize);
            observer?.disconnect();
        };
    }, [isMobileTouchUi]);

    // モーダルフェーズ中の操作者判定
    // payday/cleanup は同時処理対応: P2Pでは全員が自分の操作をする
    // build/discard/designOffice/dualConstruction は手番プレイヤーの操作なので ctx.currentPlayer を使用
    // payday/cleanupでは各プレイヤーが自分を操作
    // P2P時: 給料日/精算は自分のplayerStatesに基づく
    let effectivePlayer: string;
    let isMyTurn: boolean;
    if (G.phase === 'payday' && G.paydayState) {
        if (concurrentSettlement) {
            const pps = G.paydayState.playerStates[myPid];
            isMyTurn = !!pps && !pps.confirmed && pps.step !== 'done';
            effectivePlayer = myPid;
        } else {
            effectivePlayer = String(G.activePlayer);
            isMyTurn = effectivePlayer === myPid;
        }
    } else if (G.phase === 'cleanup' && G.cleanupState) {
        if (concurrentSettlement) {
            const cps = G.cleanupState.playerStates[myPid];
            isMyTurn = !!cps && !cps.confirmed && cps.excessCount > 0;
            effectivePlayer = myPid;
        } else {
            effectivePlayer = String(G.activePlayer);
            isMyTurn = effectivePlayer === myPid;
        }
    } else {
        effectivePlayer = curPid;
        isMyTurn = effectivePlayer === myPid;
    }

    // 説明シートを自分の番に開いたか（相手の番に開いて自分の番になったときだけ「あなたの番になりました」を出す）
    const phoneSheetOpenedOnMyTurnRef = useRef(false);
    const phoneSheetWasOpenRef = useRef(false);
    if (phoneSheet && !phoneSheetWasOpenRef.current) phoneSheetOpenedOnMyTurnRef.current = isMyTurn && !isCpuTurn;
    phoneSheetWasOpenRef.current = !!phoneSheet;



    // ====== オーディオ管理 (段階的BGM & 効果音) + Phase 4 表示イベント & スコア推移 ======
    useEffect(() => {
        perfMetrics.reset();
        resetDirectAdviceCache();
    }, []);

    useEffect(() => {
        if (rawG.phase === 'gameEnd') return;
        soundManager.setScene(isTokyoState(rawG) ? roundToTokyoBgmScene(rawG.round) : roundToBgmScene(rawG.round));
    }, [rawG.round, rawG.phase]);

    // 表示イベント差分（playerView適用済みのrawGのみから純粋生成）
    const displaySnapshotRef = useRef<DisplaySnapshot | null>(null);
    const [displayEventBatch, setDisplayEventBatch] = useState<{ seq: number; events: DisplayEvent[] }>({ seq: 0, events: [] });
    const [newWorkplaceIds, setNewWorkplaceIds] = useState<Set<string>>(() => new Set());
    const [setupAnimSeq, setSetupAnimSeq] = useState(0);
    const [yourTurnPulseSeq, setYourTurnPulseSeq] = useState(0);
    const prevWasMyActionableTurnRef = useRef(false);

    // 暫定スコア推移（実対局履歴のみ、捏造なし）
    const scoreTimelineRef = useRef<ScorePoint[]>([]);
    const lastRecordedRoundRef = useRef<number>(-1);
    const [showResultLog, setShowResultLog] = useState(false);
    // TOKYO「情報流出」公開手札通知＆閲覧モーダル
    const [dismissedInfoLeakKey, setDismissedInfoLeakKey] = useState<string | null>(null);
    const [infoLeakInspectPid, setInfoLeakInspectPid] = useState<string | null>(null);

    useEffect(() => {
        // 対局開始セットアップ演出（マウント時に1回）
        setSetupAnimSeq(1);
    }, []);

    useEffect(() => {
        // R0開始時スナップショット＋各ラウンド終了／主要イベント時の実暫定得点を記録
        if (rawG.round === 1 && lastRecordedRoundRef.current === -1) {
            scoreTimelineRef.current = [evaluateProvisionalPoint(rawG, 0, '開始', 0)];
            lastRecordedRoundRef.current = 0;
        } else if (rawG.round < lastRecordedRoundRef.current) {
            // 再戦リセット
            scoreTimelineRef.current = [evaluateProvisionalPoint(rawG, 0, '開始', 0)];
            lastRecordedRoundRef.current = 0;
        }
        const statsLen = rawG.stats?.players?.['0']?.length ?? 0;
        if (statsLen > lastRecordedRoundRef.current && rawG.phase !== 'gameEnd') {
            lastRecordedRoundRef.current = statsLen;
            scoreTimelineRef.current.push(evaluateProvisionalPoint(rawG, scoreTimelineRef.current.length, `R${statsLen}`));
        }
        if (rawG.phase === 'gameEnd' && rawG.finalScores) {
            const last = scoreTimelineRef.current[scoreTimelineRef.current.length - 1];
            if (!last || last.label !== '最終') {
                scoreTimelineRef.current.push(evaluateProvisionalPoint(rawG, scoreTimelineRef.current.length, '最終'));
            }
        }
    }, [rawG]);

    useEffect(() => {
        const isActionableHumanTurn = isMyTurn && !isCpuTurn && rawG.phase === 'work';
        if (isActionableHumanTurn && !prevWasMyActionableTurnRef.current) {
            setYourTurnPulseSeq(s => s + 1);
        }
        prevWasMyActionableTurnRef.current = isActionableHumanTurn;
    }, [isMyTurn, isCpuTurn, rawG.phase, curPid]);

    useEffect(() => {
        const ownPidNum = Number.isNaN(Number(myPid)) ? null : Number(myPid);
        const events = diffDisplayEvents(displaySnapshotRef.current, rawG, ownPidNum);
        displaySnapshotRef.current = takeDisplaySnapshot(rawG);
        if (events.length > 0) {
            setDisplayEventBatch(prev => ({ seq: prev.seq + 1, events }));
            const added = new Set<string>();
            for (const ev of events) {
                if (ev.kind === 'round_start') {
                    ev.newWorkplaceIds.forEach(id => added.add(id));
                } else if (ev.kind === 'building_sell') {
                    added.add(ev.workplaceId);
                }
            }
            if (added.size > 0) {
                setNewWorkplaceIds(added);
                const t = setTimeout(() => setNewWorkplaceIds(new Set()), 1400);
                return () => clearTimeout(t);
            }
        }
    }, [rawG, myPid]);

    // 効果音：ゲームの状態を前回と比べて、何が起きたかで鳴らす（ログの文字は見ない）
    // 共通の音（コマを置く・カードを置く・硬貨など）＋そのカードの系統の音を少し遅らせて小さめに重ねる。
    // CPU や相手の手番の音は小さめにし、短い間隔で重なりすぎないように間引く。
    const sfxSnapshotRef = useRef<SfxSnapshot | null>(null);
    useEffect(() => {
        const plan = planSfx(sfxSnapshotRef.current, rawG);
        sfxSnapshotRef.current = takeSfxSnapshot(rawG);
        if (plan.common.length === 0) return;
        const remote = plan.actor !== null && (
            !!(cpuConfig?.enabled && cpuConfig.cpuPlayers.includes(plan.actor))
            || (isOnline && plan.actor !== myPid)
        );
        const volume = remote ? 0.6 : 1;
        const minGapMs = remote ? 150 : 40;
        plan.common.forEach((type, i) => {
            soundManager.playSFX(type, { delay: i * 0.14, volume, minGapMs });
        });
        if (plan.card) {
            soundManager.playCardSFX(plan.card, { delay: 0.08, volume: volume * 0.8, minGapMs: remote ? 300 : 80 });
        }
        // rawG が変わったときだけ比べる（myPid などの変化では鳴らさない）
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rawG]);

    // ====== ラウンド変化検知 → フリップ → 移動 → アナウンス ======
    useEffect(() => {
        if (rawG.round !== prevRoundRef.current) {
            prevRoundRef.current = rawG.round;
            if (isLandscapePhone) return;
            let cancelled = false;
            const pendingOpponentPlacementSeq = isOnline
                && rawG.lastPlacementEvent
                && rawG.lastPlacementEvent.playerId !== myPid
                && rawG.lastPlacementEvent.seq > handledPlacementAnimationSeqRef.current
                ? rawG.lastPlacementEvent.seq
                : null;
            const resolveRoundTargetRect = async (): Promise<DOMRect | null> => {
                for (let attempt = 0; attempt < 10; attempt++) {
                    if (cancelled) return null;
                    const targetEl = roundWorkplaceRefs.current[rawG.round];
                    const targetRect = targetEl?.getBoundingClientRect() ?? null;
                    if (targetRect) return targetRect;
                    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
                }
                return null;
            };
            const startSequence = () => {
                if (paperTheme) {
                    setFlipRound(null);
                    setRoundCardAnim(null);
                    setRoundAnnounce(rawG.round);
                    const announceTimer = setTimeout(() => {
                        setRoundAnnounce((prev) => (prev === rawG.round ? null : prev));
                    }, TIMING.ANNOUNCE_SHOW_MS);
                    return {
                        moveTimer: null as ReturnType<typeof setTimeout> | null,
                        announceTimer,
                        doneTimer: null as ReturnType<typeof setTimeout> | null,
                    };
                }
                // デッキ位置を事前取得
                const deckRect = roundDeckRef.current?.getBoundingClientRect() ?? null;
                // ① フリップ開始
                setFlipRound(rawG.round);
                // フリップ中はまだtargetRectは取れない → moveフェーズで取得
                setRoundCardAnim({ round: rawG.round, phase: 'flip', deckRect, targetRect: null });

                // ② 800ms: フリップ完了 → 移動フェーズ
                const moveTimer = setTimeout(() => {
                    setFlipRound(null);
                    void (async () => {
                        const targetRect = await resolveRoundTargetRect();
                        if (cancelled) return;
                        if (!targetRect) {
                            setRoundCardAnim(null);
                            return;
                        }
                        setRoundCardAnim(prev => prev ? { ...prev, phase: 'move', targetRect } : null);
                        requestAnimationFrame(() => {
                            requestAnimationFrame(() => {
                                if (cancelled) return;
                                setRoundCardAnim(prev => prev ? { ...prev, phase: 'settled' } : null);
                            });
                        });
                    })();
                    return;
                    setFlipRound(null); // デッキのフリップを解除（デッキ表示に戻す）
                    // 移動先のDOMRect取得
                    const targetEl = roundWorkplaceRefs.current[rawG.round];
                    const targetRect = targetEl?.getBoundingClientRect() ?? null;
                    setRoundCardAnim(prev => prev ? { ...prev, phase: 'move', targetRect } : null);
                    // rAF後にsettled → CSSのtransitionで移動
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            setRoundCardAnim(prev => prev ? { ...prev, phase: 'settled' } : null);
                        });
                    });
                }, TIMING.FLIP_DURATION_MS);

                // ③ 1500ms: 移動完了 + アナウンス表示
                const announceTimer = setTimeout(() => {
                    setRoundAnnounce(rawG.round);
                    setTimeout(() => setRoundAnnounce(null), TIMING.ANNOUNCE_SHOW_MS);
                }, TIMING.ANNOUNCE_SHOW_MS);

                // ④ 2000ms: アニメーション終了
                const doneTimer = setTimeout(() => {
                    setRoundCardAnim(null);
                }, TIMING.ROUND_ANIM_TOTAL_MS);

                return { moveTimer, announceTimer, doneTimer };
            };
            if (drawAnimRef.current || pendingOpponentPlacementSeq !== null) {
                const poll = setInterval(() => {
                    if (
                        !drawAnimRef.current
                        && (
                            pendingOpponentPlacementSeq === null
                            || handledPlacementAnimationSeqRef.current >= pendingOpponentPlacementSeq
                        )
                    ) {
                        clearInterval(poll);
                        startSequence();
                    }
                }, 100);
                return () => {
                    cancelled = true;
                    clearInterval(poll);
                };
            } else {
                const { moveTimer, announceTimer, doneTimer } = startSequence();
                return () => {
                    cancelled = true;
                    if (moveTimer) clearTimeout(moveTimer);
                    if (announceTimer) clearTimeout(announceTimer);
                    if (doneTimer) clearTimeout(doneTimer);
                };
            }
        }
    }, [isLandscapePhone, isOnline, myPid, paperTheme, rawG.lastPlacementEvent, rawG.round]);

    // ====== アニメーション管理 ======
    const { triggerRipple, triggerMeepleFlight, triggerDraw, isDrawAnimating, AnimationOverlay } = useAnimations();

    const handAreaRef = useRef<HTMLDivElement>(null);
    const handFanContainerRef = useRef<HTMLDivElement>(null);
    const buildingDeckRef = useRef<HTMLDivElement>(null);
    const consumableDeckRef = useRef<HTMLDivElement>(null);
    const roundDeckRef = useRef<HTMLDivElement>(null);
    const areaPublicRef = useRef<HTMLDivElement>(null);
    const publicCardsAreaRef = useRef<HTMLDivElement>(null);
    const publicFullscreenButtonRef = useRef<HTMLButtonElement>(null);
    const [mobilePublicFitScale, setMobilePublicFitScale] = useState(1);
    // ドロー検知用: move前にデッキ座標を事前保存（move後にDOMが消失する可能性対策）
    const deckRectCacheRef = useRef<{ buildingRect: DOMRect | null; consumableRect: DOMRect | null } | null>(null);

    useLayoutEffect(() => {
        const el = publicCardsAreaRef.current;
        if (!paperTheme || !isMobileTouchUi || isLandscapePhone || !el || typeof window === 'undefined') {
            setMobilePublicFitScale(prev => (prev === 1 ? prev : 1));
            return;
        }

        let rafId = 0;
        const measureAtScale = (scale: number) => {
            el.style.setProperty('--mobile-public-fit-scale', String(scale));
            const areaRect = areaPublicRef.current?.getBoundingClientRect();
            const buttonRect = publicFullscreenButtonRef.current?.getBoundingClientRect();
            const cardsRect = el.getBoundingClientRect();
            const cardElements = Array.from(el.querySelectorAll<HTMLElement>(
                '.deck-card, .workplace-card, .workplace-empty, .sold-buildings-grid .hand-card'
            ));
            const contentRight = cardElements.reduce((right, node) => {
                const rect = node.getBoundingClientRect();
                return Math.max(right, rect.right);
            }, cardsRect.left);
            const limitRight = buttonRect?.right ?? areaRect?.right ?? cardsRect.right;
            return {
                available: Math.max(0, limitRight - cardsRect.left),
                required: Math.max(0, contentRight - cardsRect.left),
            };
        };
        const restoreInlineScale = (value: string, priority: string) => {
            if (value) {
                el.style.setProperty('--mobile-public-fit-scale', value, priority);
            } else {
                el.style.removeProperty('--mobile-public-fit-scale');
            }
        };
        const calculate = () => {
            const previousInlineScale = el.style.getPropertyValue('--mobile-public-fit-scale');
            const previousInlinePriority = el.style.getPropertyPriority('--mobile-public-fit-scale');
            const base = measureAtScale(1);
            let nextScale = 1;

            if (base.available > 0 && base.required > base.available + MOBILE_PUBLIC_FIT_MARGIN_PX) {
                nextScale = Math.max(
                    MOBILE_PUBLIC_FIT_MIN_SCALE,
                    Math.min(1, (base.available - MOBILE_PUBLIC_FIT_MARGIN_PX) / base.required)
                );
                const adjusted = measureAtScale(nextScale);
                if (adjusted.available > 0 && adjusted.required > adjusted.available + MOBILE_PUBLIC_FIT_MARGIN_PX) {
                    nextScale = Math.max(
                        MOBILE_PUBLIC_FIT_MIN_SCALE,
                        nextScale * ((adjusted.available - MOBILE_PUBLIC_FIT_MARGIN_PX) / adjusted.required)
                    );
                }
            }

            restoreInlineScale(previousInlineScale, previousInlinePriority);
            const roundedScale = Number(nextScale.toFixed(3));
            setMobilePublicFitScale(prev => (Math.abs(prev - roundedScale) < 0.003 ? prev : roundedScale));
        };
        const schedule = () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            rafId = window.requestAnimationFrame(calculate);
        };

        schedule();
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
        observer?.observe(el);
        if (areaPublicRef.current) observer?.observe(areaPublicRef.current);
        if (publicFullscreenButtonRef.current) observer?.observe(publicFullscreenButtonRef.current);
        if (el.parentElement) observer?.observe(el.parentElement);
        window.addEventListener('resize', schedule, { passive: true });
        window.visualViewport?.addEventListener('resize', schedule);

        return () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            observer?.disconnect();
            window.removeEventListener('resize', schedule);
            window.visualViewport?.removeEventListener('resize', schedule);
        };
    }, [G.publicWorkplaces.length, G.round, isMobileTouchUi, isLandscapePhone, paperTheme]);

    // hand-fan-containerのサイズをResizeObserverで追跡（レンダリング中のDOM読み取り排除）
    // コールバックrefパターン: DOMノードの再マウント（例: 設計事務所モーダル→閉じ）時にResizeObserverを再設定
    const [containerSize, setContainerSize] = useState<{ w: number; h: number }>({ w: 600, h: 200 });
    const resizeObserverRef = useRef<ResizeObserver | null>(null);
    const [opponentHandZoneSizes, setOpponentHandZoneSizes] = useState<Record<string, { w: number; h: number }>>({});
    const opponentHandZoneObserverRefs = useRef<Record<string, ResizeObserver | null>>({});
    const opponentHandZoneCallbackRefs = useRef<Record<string, (node: HTMLDivElement | null) => void>>({});
    const [opponentBuildingZoneSizes, setOpponentBuildingZoneSizes] = useState<Record<string, { w: number; h: number }>>({});
    const opponentBuildingZoneObserverRefs = useRef<Record<string, ResizeObserver | null>>({});
    const opponentBuildingZoneCallbackRefs = useRef<Record<string, (node: HTMLDivElement | null) => void>>({});
    const handFanContainerCallbackRef = useCallback((node: HTMLDivElement | null) => {
        // 前のResizeObserverをクリーンアップ
        if (resizeObserverRef.current) {
            resizeObserverRef.current.disconnect();
            resizeObserverRef.current = null;
        }
        // refも更新（他のコードがhandFanContainerRef.currentを参照するため）
        handFanContainerRef.current = node;
        if (node) {
            const ro = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    const { width, height } = entry.contentRect;
                    setContainerSize(prev => {
                        if (Math.abs(prev.w - width) < 1 && Math.abs(prev.h - height) < 1) return prev;
                        return { w: width, h: height };
                    });
                }
            });
            ro.observe(node);
            resizeObserverRef.current = ro;
            // 初期サイズ設定
            setContainerSize({ w: node.clientWidth, h: node.clientHeight });
        }
    }, []);
    const getOpponentHandZoneCallbackRef = useCallback((pid: string) => {
        if (!opponentHandZoneCallbackRefs.current[pid]) {
            opponentHandZoneCallbackRefs.current[pid] = (node: HTMLDivElement | null) => {
                const prevObserver = opponentHandZoneObserverRefs.current[pid];
                if (prevObserver) {
                    prevObserver.disconnect();
                    delete opponentHandZoneObserverRefs.current[pid];
                }

                if (!node) {
                    setOpponentHandZoneSizes(prev => {
                        if (!(pid in prev)) return prev;
                        const next = { ...prev };
                        delete next[pid];
                        return next;
                    });
                    return;
                }

                const updateSize = (width: number, height: number) => {
                    setOpponentHandZoneSizes(prev => {
                        const current = prev[pid];
                        if (current && Math.abs(current.w - width) < 1 && Math.abs(current.h - height) < 1) return prev;
                        return { ...prev, [pid]: { w: width, h: height } };
                    });
                };

                const observer = new ResizeObserver((entries) => {
                    for (const entry of entries) {
                        updateSize(entry.contentRect.width, entry.contentRect.height);
                    }
                });
                observer.observe(node);
                opponentHandZoneObserverRefs.current[pid] = observer;
                updateSize(node.clientWidth, node.clientHeight);
            };
        }
        return opponentHandZoneCallbackRefs.current[pid];
    }, []);

    // ドローアニメーション中の追加スロット数
    useEffect(() => {
        return () => {
            Object.values(opponentHandZoneObserverRefs.current).forEach(observer => observer?.disconnect());
            opponentHandZoneObserverRefs.current = {};
            Object.values(opponentBuildingZoneObserverRefs.current).forEach(observer => observer?.disconnect());
            opponentBuildingZoneObserverRefs.current = {};
        };
    }, []);
    const getOpponentBuildingZoneCallbackRef = useCallback((pid: string) => {
        if (!opponentBuildingZoneCallbackRefs.current[pid]) {
            opponentBuildingZoneCallbackRefs.current[pid] = (node: HTMLDivElement | null) => {
                const prevObserver = opponentBuildingZoneObserverRefs.current[pid];
                if (prevObserver) {
                    prevObserver.disconnect();
                    delete opponentBuildingZoneObserverRefs.current[pid];
                }

                if (!node) {
                    setOpponentBuildingZoneSizes(prev => {
                        if (!(pid in prev)) return prev;
                        const next = { ...prev };
                        delete next[pid];
                        return next;
                    });
                    return;
                }

                const updateSize = (width: number, height: number) => {
                    setOpponentBuildingZoneSizes(prev => {
                        const current = prev[pid];
                        if (current && Math.abs(current.w - width) < 1 && Math.abs(current.h - height) < 1) return prev;
                        return { ...prev, [pid]: { w: width, h: height } };
                    });
                };

                const observer = new ResizeObserver((entries) => {
                    for (const entry of entries) {
                        updateSize(entry.contentRect.width, entry.contentRect.height);
                    }
                });
                observer.observe(node);
                opponentBuildingZoneObserverRefs.current[pid] = observer;
                updateSize(node.clientWidth, node.clientHeight);
            };
        }
        return opponentBuildingZoneCallbackRefs.current[pid];
    }, []);
    const [drawAnimSlots] = useState(0);
    // 非ブロッキング手札到着アニメーション（UI・CPUを一切ブロックしない）
    useLayoutEffect(() => {
        if (!lastMoveRef.current) return;
        const { pid: movePid, handCount: beforeHand } = lastMoveRef.current;
        const player = rawG.players[movePid];
        lastMoveRef.current = null;
        drawAnimRef.current = false;
        deckRectCacheRef.current = null;
        if (!player) return;

        const handDiff = player.hand.length - beforeHand;
        if (handDiff <= 0) return;
        const profile = getSpeedProfile(soundManager.getSettings().animSpeed);
        if (profile.cardMoveMs <= 0) return;
        const drawnCards = player.hand.slice(-handDiff);
        const uids = new Set(drawnCards.map(card => card.uid));
        let idx = 0;
        handAreaRef.current?.querySelectorAll<HTMLElement>('[data-hand-uid]').forEach(card => {
            if (!uids.has(card.dataset.handUid ?? '')) return;
            const delay = Math.min(idx * profile.cardStaggerMs, profile.maxStaggerSpreadMs);
            idx += 1;
            card.animate(
                [{ translate: '0 20px', opacity: 0.25 }, { translate: '0 0', opacity: 1 }],
                { duration: profile.cardMoveMs, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' },
            );
        });
    }, [rawG]);

    // 手札スロットの位置を計算するヘルパー
    const getHandSlotPositions = useCallback((totalCards: number): { x: number; y: number; w: number; h: number }[] => {
        if (!handAreaRef.current) return [];
        const containerRect = handAreaRef.current.getBoundingClientRect();
        const containerH = containerRect.height;
        const containerW = containerRect.width;
        const cardH = (containerH - 30) * 0.84;
        const cardW = cardH * cardAspectRatio;

        if (totalCards <= 0) return [];
        if (totalCards === 1) {
            return [{ x: containerRect.left + (containerW - cardW) / 2, y: containerRect.top + 30 + (containerH - 30 - cardH) / 2, w: cardW, h: cardH }];
        }

        const neededSpacing = (containerW - cardW) / (totalCards - 1);
        const spacing = Math.min(neededSpacing, cardW);
        const totalWidth = cardW + spacing * (totalCards - 1);
        const startX = containerRect.left + (containerW - totalWidth) / 2;
        const cardY = containerRect.top + 30 + (containerH - 30 - cardH);

        const slots: { x: number; y: number; w: number; h: number }[] = [];
        for (let i = 0; i < totalCards; i++) {
            slots.push({ x: startX + i * spacing, y: cardY, w: cardW, h: cardH });
        }
        return slots;
    }, [cardAspectRatio]);

    const snapshotAnimationRects = useCallback(() => {
        const players: Record<string, DOMRect> = {};
        const workplaces: Record<string, DOMRect> = {};
        const buildings: Record<string, DOMRect> = {};

        document.querySelectorAll<HTMLElement>('[data-player-id]').forEach((el) => {
            const pid = el.dataset.playerId;
            if (pid) players[pid] = el.getBoundingClientRect();
        });
        document.querySelectorAll<HTMLElement>('[data-workplace-id]').forEach((el) => {
            const workplaceId = el.dataset.workplaceId;
            if (workplaceId) workplaces[workplaceId] = el.getBoundingClientRect();
        });
        document.querySelectorAll<HTMLElement>('[data-building-uid]').forEach((el) => {
            const buildingUid = el.dataset.buildingUid;
            if (buildingUid) buildings[buildingUid] = el.getBoundingClientRect();
        });

        if (
            Object.keys(players).length > 0 ||
            Object.keys(workplaces).length > 0 ||
            Object.keys(buildings).length > 0
        ) {
            animationRectCacheRef.current = { players, workplaces, buildings };
        }
    }, []);

    const getWorkerAnimationStartRect = useCallback((pid: string, preferPlayerPanel: boolean = false): DOMRect | null => {
        const workerToken = !preferPlayerPanel
            ? document.querySelector(`[data-player-id="${pid}"] .worker-token:not(.used)`) as HTMLElement | null
            : null;
        const originEl =
            workerToken
            ?? document.querySelector(`[data-player-id="${pid}"] [data-player-origin="${pid}"]`) as HTMLElement | null
            ?? document.querySelector(`[data-player-id="${pid}"]`) as HTMLElement | null;

        return originEl?.getBoundingClientRect() ?? animationRectCacheRef.current.players[pid] ?? null;
    }, []);

    const getPlacementTargetRect = useCallback((placement: PlacementDelta): DOMRect | null => {
        if (placement.moveName === 'placeWorker') {
            const el = document.querySelector(`[data-workplace-id="${placement.targetId}"]`) as HTMLElement | null;
            return el?.getBoundingClientRect() ?? animationRectCacheRef.current.workplaces[placement.targetId] ?? null;
        }

        const el = document.querySelector(`[data-building-uid="${placement.targetId}"]`) as HTMLElement | null;
        return el?.getBoundingClientRect() ?? animationRectCacheRef.current.buildings[placement.targetId] ?? null;
    }, []);

    const playWorkerPlacementAnimation = useCallback(async (
        pid: string,
        placement: PlacementDelta,
        options?: { preferPlayerPanel?: boolean; rippleColor?: string }
    ): Promise<boolean> => {
        let startRect = getWorkerAnimationStartRect(pid, options?.preferPlayerPanel ?? false);
        let targetRect = getPlacementTargetRect(placement);
        let attempts = 0;
        while ((!startRect || !targetRect) && attempts < 6) {
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            snapshotAnimationRects();
            startRect = getWorkerAnimationStartRect(pid, options?.preferPlayerPanel ?? false);
            targetRect = getPlacementTargetRect(placement);
            attempts += 1;
        }
        if (!startRect || !targetRect) return false;

        await triggerMeepleFlight(startRect, targetRect, getMeepleSrc(parseInt(pid)), { duration: 220 });
        triggerRipple(
            targetRect.left + targetRect.width / 2,
            targetRect.top + targetRect.height / 2,
            '',
            options?.rippleColor ?? 'var(--teal-60)'
        );
        return true;
    }, [getPlacementTargetRect, getWorkerAnimationStartRect, getMeepleSrc, snapshotAnimationRects, triggerMeepleFlight, triggerRipple]);

    const detectPlacementDelta = useCallback((prevState: GameState, nextState: GameState): PlacementDelta | null => {
        for (const nextWp of nextState.publicWorkplaces) {
            const prevWp = prevState.publicWorkplaces.find(wp => wp.id === nextWp.id);
            if (!prevWp) continue;
            if (nextWp.workers.length > prevWp.workers.length) {
                const placedPid = nextWp.workers[nextWp.workers.length - 1];
                return {
                    playerId: String(placedPid),
                    moveName: 'placeWorker',
                    targetId: nextWp.id,
                };
            }
        }

        for (const pid of Object.keys(nextState.players)) {
            const prevBuildings = prevState.players[pid]?.buildings ?? [];
            const nextBuildings = nextState.players[pid]?.buildings ?? [];
            for (const nextSlot of nextBuildings) {
                const prevSlot = prevBuildings.find(slot => slot.card.uid === nextSlot.card.uid);
                if (prevSlot && !prevSlot.workerPlaced && nextSlot.workerPlaced) {
                    return {
                        playerId: pid,
                        moveName: 'placeWorkerOnBuilding',
                        targetId: nextSlot.card.uid,
                    };
                }
            }
        }

        return null;
    }, []);

    // 毎レンダー強制レイアウト再計算を廃止（BoardEffectsLayerが必要な瞬間のみ座標取得する）

    // スケーリングはCSSのみで実現（.game-scalerクラスで制御）
    // JSによるtransform設定は不要。フェーズ遷移時の再マウントでも安定動作する。

    // ドロー検知準備ヘルパー: ドロー発生の可能性があるmove呼び出し前に実行
    // lastMoveRefとdeckRectCacheRefを設定し、move後のuseLayoutEffectでドロー検知を可能にする
    // discardCount: confirmDiscard時に同時に捨てる枚数（工場: 2枚捨て→4枚ドロー等）
    const prepareDrawDetection = useCallback((discardCount: number = 0, drawUpOnly: boolean = false) => {
        lastMoveRef.current = {
            pid: myPid,
            handCount: (rawG.players[myPid]?.hand?.length ?? 0) - discardCount,
            drawUpOnly,
        };
        // 建物デッキと消費財デッキの座標を両方キャッシュ
        // DiscardUI表示中はDOMにデッキが存在しないので、既存キャッシュを保持
        const bRect = buildingDeckRef.current?.getBoundingClientRect() ?? null;
        const cRect = consumableDeckRef.current?.getBoundingClientRect() ?? null;
        if (bRect || cRect) {
            deckRectCacheRef.current = {
                buildingRect: bRect,
                consumableRect: cRect,
            };
        }
        // bRectもcRectもnullの場合は既存キャッシュを維持（handlePlaceWorkerOnBuildingからの保存値）
    }, [myPid, rawG]);
    // ドラッグ用Ref接続（マウント時1回のdocumentリスナーから参照）
    prepareDrawDetectionRef.current = prepareDrawDetection;

    // ワーカー配置ラッパー: 配置時にリップルエフェクトを発火
    const handlePlaceWorker = useCallback((wpId: string, event: React.MouseEvent) => {
        // ドローアニメーション中はワーカー配置をブロック
        if (drawAnimRef.current) return;
        soundManager.playSFX('click');
        const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
        triggerRipple(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
            '',
            'var(--teal-60)'
        );
        // ドロー検知準備（move前の状態保存）
        prepareDrawDetection();
        moves.placeWorker(wpId);
    }, [moves, triggerRipple, myPid, rawG]);

    const handlePlaceWorkerOnBuilding = useCallback((cardUid: string, event: React.MouseEvent) => {
        // ドローアニメーション中はワーカー配置をブロック
        if (drawAnimRef.current) return;
        soundManager.playSFX('click');
        const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
        triggerRipple(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
            '',
            'var(--gold-60)'
        );
        // ドロー検知準備（move前の状態保存）
        prepareDrawDetection();
        moves.placeWorkerOnBuilding(cardUid);
    }, [moves, triggerRipple, myPid, rawG, prepareDrawDetection]);

    // ====== カードドラッグ操作（シャドウバース風・上にドラッグして使用） ======
    const [dragState, setDragState] = useState<{
        cardIndex: number;
        startX: number;
        startY: number;
        currentX: number;
        currentY: number;
    } | null>(null);
    const dragThreshold = 50; // 上方向50px以上でプレイ確定

    const handleCardPointerDown = useCallback((ci: number, e: React.PointerEvent) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setDragState({
            cardIndex: ci,
            startX: e.clientX,
            startY: e.clientY,
            currentX: e.clientX,
            currentY: e.clientY,
        });
    }, []);

    const handleCardPointerMove = useCallback((e: React.PointerEvent) => {
        if (!dragState) return;
        setDragState(prev => prev ? { ...prev, currentX: e.clientX, currentY: e.clientY } : null);
    }, [dragState]);

    const handleCardPointerUp = useCallback((e: React.PointerEvent) => {
        if (!dragState) return;
        const dy = dragState.startY - e.clientY; // 上方向が正
        if (dy > dragThreshold) {
            // ドラッグ成功: カード使用
            soundManager.playSFX('click');
            prepareDrawDetection();
            moves.selectBuildCard(dragState.cardIndex);
        }
        setDragState(null);
    }, [dragState, moves]);

    // ====== CPU自動プレイ（行動速度・認識時間の分離＋複数枚破棄の並列化維持） ======
    const cpuMoveSignatureRef = useRef<string>('');
    const cpuStuckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastCpuPaceKindRef = useRef<CpuActionPaceKind>('normal');
    const discardBatchStartRef = useRef<{ pid: string; startAt: number; count: number } | null>(null);
    const prevCpuStateRef = useRef<{ round: number; phase: GameState['phase']; totalBuildings: number; totalWorkers: number } | null>(null);

    useLayoutEffect(() => {
        const players = Object.values(rawG.players);
        const totalBuildings = players.reduce((sum, p) => sum + p.buildings.length, 0);
        const totalWorkers = players.reduce((sum, p) => sum + p.workers + (p.robotWorkers ?? 0), 0);
        const prev = prevCpuStateRef.current;
        if (prev) {
            if (rawG.round !== prev.round || (rawG.phase === 'payday' && prev.phase !== 'payday')) {
                lastCpuPaceKindRef.current = 'phase';
            } else if (totalBuildings > prev.totalBuildings || totalWorkers > prev.totalWorkers) {
                lastCpuPaceKindRef.current = 'heavy';
            } else if (rawG.phase === 'work' && prev.phase === 'work' && lastCpuPaceKindRef.current === 'submove') {
                lastCpuPaceKindRef.current = 'normal';
            }
        }
        if (rawG.phase === 'work' || rawG.phase === 'gameEnd') {
            discardBatchStartRef.current = null;
        }
        prevCpuStateRef.current = { round: rawG.round, phase: rawG.phase, totalBuildings, totalWorkers };
    }, [rawG]);

    useLayoutEffect(() => {
        if (!cpuConfig?.enabled || learnedError) return;
        if (G.phase === 'gameEnd') return;
        if (showPhoneMenu || showSettings || showExitConfirm) return;
        if (cpuAnimInProgressRef.current) return;

        const activePid = chooseCpuActor(G, curPid, cpuConfig.cpuPlayers, {
            learned: !!cpuConfig.learned,
            online: playerID !== null && playerID !== undefined,
        });

        if (!cpuConfig.cpuPlayers.includes(activePid)) return;

        const sig = computeCpuStateSignature(G, activePid);
        const isOnlineMode = playerID !== null && playerID !== undefined;
        if (isOnlineMode && sig === cpuMoveSignatureRef.current) return;

        const settings = soundManager.getSettings();
        const profile = getSpeedProfile(settings.animSpeed);
        const isSubMove = G.phase !== 'work';

        const HEAVY_WORKPLACE_IDS = new Set([
            'school',
            'high_school',
            'highschool',
            'university',
            'vocational',
            'vocational_school',
            'university_glory',
        ]);
        const IMMEDIATE_CONTINUATION_MOVES = new Set([
            'confirmDiscard',
            'confirmCleanup',
            'selectBuildCard',
            'confirmBuildSelection',
            'toggleDualCard',
            'toggleDualConstructionCard',
            'confirmDualConstruction',
            'selectDesignOfficeCard',
            'pickShinjukuCard',
            'selectKasumigasekiTarget',
            'selectYamanoteBuilding',
            'selectRoppongiBuyout',
            'selectTowamanDemolish',
            'confirmTowamanBuild',
            'selectVillageOption',
            'selectAutomatonOption',
            'cancelAction',
        ]);

        const search = new AbortController();
        let waitTimer: ReturnType<typeof setTimeout> | null = null;
        let cancelled = false;

        const runCpuStep = async () => {
            if (cancelled) return;
            if (isOnlineMode && sig === cpuMoveSignatureRef.current) return;

            const tInferStart = performance.now();
            let action;
            try {
                const learned = cpuConfig.learned;
                if (learned) {
                    const frame = learnedFrame(G, Number(activePid), curPid);
                    action = chooseLearnedMove(learned.net, G, activePid, curPid, frame);
                    const record = G.learnedMatch;
                    if (record?.searchSeed !== undefined && G.dealRuntime && G.phase === 'work' && frame.candidates.length > 1) {
                        const position = record.actions.length;
                        searchClient.current ??= createLearnedSearchClient();
                        const index = await searchClient.current.decide({
                            position, seed: record.seed, searchSeed: record.searchSeed, actions: record.actions,
                            expected: {
                                round: G.round, actor: Number(activePid), dealRuntime: G.dealRuntime,
                                x: frame.x, a: frame.a, moves: frame.candidates.map(candidate => candidate.move),
                            },
                        }, search.signal);
                        if (cancelled || search.signal.aborted || currentLearnedMatch.current?.seed !== record.seed ||
                            currentLearnedMatch.current.actions.length !== position) return;
                        const chosen = index === undefined ? undefined : frame.candidates[index];
                        if (chosen) {
                            const [moveName, arg] = chosen.move;
                            action = { moveName, args: arg === undefined ? [] : [arg] };
                        }
                    }
                } else if (cpuConfig.mecenatLearned && G.version === 'mecenat') {
                    action = chooseMecenatMove(cpuConfig.mecenatLearned.net, G, activePid);
                } else if (isTokyoState(G)) {
                    action = chooseTokyoBotMove(G as unknown as TokyoGameState, activePid);
                } else {
                    action = decideCPUMove(G, activePid, cpuConfig.difficultyBySeat?.[activePid] ?? cpuConfig.difficulty);
                }
            } catch (error) {
                if (!cpuConfig.learned && !cpuConfig.mecenatLearned) throw error;
                console.error(error);
                setLearnedError(true);
                return;
            }
            const inferMs = performance.now() - tInferStart;
            perfMetrics.record('aiInference', inferMs);

            if (cancelled || !action) return;
            const moveFn = (moves as Record<string, ((...a: unknown[]) => void) | undefined>)[action.moveName];
            if (!moveFn) return;

            let currentPaceKind: CpuActionPaceKind;
            if (action.moveName === 'toggleDiscard' || action.moveName === 'toggleDiscardCard' || action.moveName === 'toggleCleanupCard') {
                // 複数枚カード破棄のトグルは人工待機0ms（§4.4）
                currentPaceKind = 'submove';
            } else if (isSubMove && IMMEDIATE_CONTINUATION_MOVES.has(action.moveName)) {
                currentPaceKind = 'submove';
            } else if (action.moveName === 'togglePaydaySell' || action.moveName === 'toggleSellBuilding') {
                currentPaceKind = lastCpuPaceKindRef.current === 'phase' ? 'phase' : 'submove';
            } else if (action.moveName === 'confirmPaydaySell') {
                currentPaceKind = lastCpuPaceKindRef.current === 'submove' ? 'submove' : lastCpuPaceKindRef.current;
            } else {
                currentPaceKind = lastCpuPaceKindRef.current === 'submove' ? 'normal' : lastCpuPaceKindRef.current;
            }

            const minTurnPaceMs = getCpuPaceMs(profile, currentPaceKind);
            const remainingWait = Math.max(0, minTurnPaceMs - inferMs);

            const execute = () => {
                if (cancelled) return;
                if (isOnlineMode && sig === cpuMoveSignatureRef.current) return;
                cpuMoveSignatureRef.current = sig;

                let nextKind: CpuActionPaceKind = 'normal';
                if (action.moveName === 'toggleDiscard') {
                    const prevBatch = discardBatchStartRef.current;
                    if (!prevBatch || prevBatch.pid !== activePid) {
                        discardBatchStartRef.current = { pid: activePid, startAt: performance.now(), count: 1 };
                    } else {
                        prevBatch.count += 1;
                    }
                    nextKind = 'submove';
                } else if (action.moveName === 'togglePaydaySell' || action.moveName === 'toggleDualCard') {
                    nextKind = 'submove';
                } else if (action.moveName === 'confirmDiscard') {
                    const batch = discardBatchStartRef.current;
                    if (batch) {
                        perfMetrics.recordDiscardWallClock(batch.count, performance.now() - batch.startAt);
                        discardBatchStartRef.current = null;
                    }
                    const cb = G.discardState?.callbackAction;
                    nextKind = (cb === 'build_cost' || cb === 'dual_build_cost') ? 'heavy' : 'normal';
                } else if (
                    action.moveName === 'confirmBuildSelection' ||
                    action.moveName === 'confirmDualConstruction' ||
                    action.moveName === 'buildCard' ||
                    action.moveName === 'buildDualSecond' ||
                    (action.moveName === 'selectAutomatonOption' && action.args[0] === 'get_robot') ||
                    (action.moveName === 'placeWorker' && HEAVY_WORKPLACE_IDS.has(String(action.args[0] ?? '')))
                ) {
                    nextKind = 'heavy';
                }
                lastCpuPaceKindRef.current = nextKind;

                perfMetrics.recordCpuAction(isSubMove);
                const tLogicStart = performance.now();
                moveFn(...action.args);
                perfMetrics.record('gameLogic', performance.now() - tLogicStart);
            };

            if (remainingWait > 0) {
                const tWaitStart = performance.now();
                waitTimer = setTimeout(() => {
                    waitTimer = null;
                    perfMetrics.record('artificialWait', performance.now() - tWaitStart);
                    execute();
                }, remainingWait);
            } else {
                // 次フレームを妨げず即時実行（サブムーブも滞留させない）
                waitTimer = setTimeout(execute, 0);
            }
        };

        void runCpuStep();

        if (cpuStuckTimerRef.current) clearTimeout(cpuStuckTimerRef.current);
        cpuStuckTimerRef.current = setTimeout(() => {
            cpuMoveSignatureRef.current = '';
        }, 3000);

        return () => {
            cancelled = true;
            if (waitTimer) clearTimeout(waitTimer);
            search.abort();
            if (cpuStuckTimerRef.current) clearTimeout(cpuStuckTimerRef.current);
        };
    }, [G, curPid, cpuConfig, moves, showPhoneMenu, showSettings, showExitConfirm, playerID, drawAnimTick, learnedError]);

    // 旧オンライン単独飛行エフェクトは BoardEffectsLayer に統合済み（seqのみ更新）
    useEffect(() => {
        const placement = rawG.lastPlacementEvent;
        if (placement && placement.seq > handledPlacementAnimationSeqRef.current) {
            handledPlacementAnimationSeqRef.current = placement.seq;
        }
    }, [rawG.lastPlacementEvent]);

    // ===== ①②③ ポップアップ廃止: payday/cleanup/discard はメインボード上でインライン操作 =====
    // 給料日（建物売却）: メインボードの建物カードから直接選択
    const isPaydayPhase = G.phase === 'payday' && G.paydayState;
    const paydayPlayerState = isPaydayPhase
        ? G.paydayState!.playerStates[concurrentSettlement ? myPid : String(G.activePlayer)]
        : null;
    const needsPaydaySelling = !!(paydayPlayerState && !paydayPlayerState.confirmed && paydayPlayerState.step === 'payday' && paydayPlayerState.needsSelling);

    // 精算（手札クリーンアップ）: メインボードの手札から直接選択
    const isCleanupPhase = false;
    const cleanupPlayerState = isCleanupPhase
        ? G.cleanupState!.playerStates[concurrentSettlement ? myPid : String(G.cleanupState!.currentPlayerIndex)]
        : paydayPlayerState;
    const needsCleanup = !!(
        cleanupPlayerState
        && 'step' in cleanupPlayerState
        && !cleanupPlayerState.confirmed
        && cleanupPlayerState.step === 'cleanup'
        && cleanupPlayerState.excessCount > 0
    );

    // 捨てカード選択: メインボードの手札から直接選択
    const isDiscardPhase = rawG.phase === 'discard' && rawG.discardState;

    // ホットシートでカレントプレイヤー = 自分
    const myIdx = parseInt(myPid);
    const myPlayer = G.players[myPid];
    const { money: currentMoney, vpTokens: currentVp } = rawG.players[myPid];
    const previousPlayers = useRef(rawG.players);
    const [phoneDeltas, setPhoneDeltas] = useState<Record<string, { money: number; vp: number; debt: number }> | null>(null);
    useEffect(() => {
        const previous = previousPlayers.current;
        previousPlayers.current = rawG.players;
        if (!isLandscapePhone) {
            setPhoneDeltas(null);
            return;
        }
        const deltas = Object.entries(rawG.players).flatMap(([pid, player]) => {
            const before = previous[pid];
            if (!before) return [];
            const delta = { money: player.money - before.money, vp: player.vpTokens - before.vpTokens, debt: player.unpaidDebts - before.unpaidDebts };
            return delta.money || delta.vp || delta.debt ? [[pid, delta] as const] : [];
        });
        if (deltas.length) setPhoneDeltas(Object.fromEntries(deltas));
    }, [isLandscapePhone, rawG.players]);
    useEffect(() => {
        if (!phoneDeltas) return;
        const timer = setTimeout(() => setPhoneDeltas(null), 740);
        return () => clearTimeout(timer);
    }, [phoneDeltas]);
    const phoneDelta = phoneDeltas?.[myPid];
    // 建設移動演出は BoardEffectsLayer に統合（毎レンダーDOM計測を廃止）
    const paperPreloadTargets = useMemo(() => {
        if (!paperTheme) return { visible: [] as string[], upcoming: [] as string[] };

        const visible = new Set<string>();
        const upcoming = new Set<string>();
        const addPath = (target: Set<string>, path: string | null | undefined) => {
            const trimmed = path?.trim();
            if (!trimmed) return;
            target.add(trimmed.startsWith('/') ? trimmed : `/${trimmed}`);
        };
        const addCardPath = (target: Set<string>, cardRef: ThemedCardImageRef | null | undefined) => {
            if (!cardRef) return;
            addPath(target, getThemedCardImagePathForCard(cardRef, currentTheme));
        };
        const addWorkplacePath = (target: Set<string>, wpId: string | null | undefined) => {
            if (!wpId) return;
            const img = getWorkplaceImage(wpId);
            if (!img) return;
            addPath(target, getResolvedWorkplaceImagePath(img, currentTheme));
        };

        addPath(visible, getResolvedDeckFaceAssetPath('building', rawG.version, currentTheme));
        addPath(visible, getResolvedDeckFaceAssetPath('consumable', rawG.version, currentTheme));
        addPath(visible, getThemedCardImagePathForCard({ defId: CONSUMABLE_DEF_ID }, currentTheme));

        for (const [pid, player] of Object.entries(rawG.players)) {
            if (pid === myPid || npcHandVisible[pid]) {
                for (const card of player.hand) {
                    if (!isHidden(card)) addCardPath(visible, getDisplayCardRef(card));
                }
            }
            for (const slot of player.buildings) {
                addCardPath(visible, getDisplayCardRef(slot.card));
            }
        }

        const discardCards = showDiscard ? rawG.discard : rawG.discard.slice(-3);
        for (const card of discardCards) {
            addCardPath(visible, getDisplayCardRef(card));
        }
        for (const card of rawG.designOfficeState?.revealedCards ?? []) {
            addCardPath(visible, getDisplayCardRef(card));
        }
        for (const card of rawG.deck.slice(-4)) {
            if (!isHidden(card)) addCardPath(upcoming, getDisplayCardRef(card));
        }
        for (const workplace of rawG.publicWorkplaces) {
            addWorkplacePath(visible, workplace.id);
            addCardPath(visible, getSoldWorkplaceDisplayCard(workplace));
        }
        if (previewData?.type === 'card') {
            addCardPath(visible, previewData.card);
        } else if (previewData?.type === 'workplace') {
            addWorkplacePath(visible, previewData.wpId);
        }

        return { visible: [...visible], upcoming: [...upcoming] };
    }, [
        currentTheme,
        getDisplayCardRef,
        getSoldWorkplaceDisplayCard,
        myPid,
        npcHandVisible,
        paperTheme,
        previewData,
        rawG.deck,
        rawG.designOfficeState?.revealedCards,
        rawG.discard,
        rawG.players,
        rawG.publicWorkplaces,
        rawG.version,
        showDiscard,
    ]);
    useEffect(() => {
        if (!paperTheme || isDrawAnimating || paperPreloadTargets.visible.length === 0) return;

        const idleWindow = window as Window & {
            requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number;
            cancelIdleCallback?: (handle: number) => void;
        };
        let timeoutId: number | null = null;
        let idleId: number | null = null;
        const run = () => preloadAssetImages(paperPreloadTargets.visible, { mode: 'decode' });

        if (idleWindow.requestIdleCallback) {
            idleId = idleWindow.requestIdleCallback(() => run(), { timeout: 300 });
        } else {
            timeoutId = window.setTimeout(run, 32);
        }

        return () => {
            if (idleId !== null && idleWindow.cancelIdleCallback) idleWindow.cancelIdleCallback(idleId);
            if (timeoutId !== null) window.clearTimeout(timeoutId);
        };
    }, [isDrawAnimating, paperPreloadTargets.visible, paperTheme]);
    useEffect(() => {
        if (!paperTheme || isDrawAnimating || paperPreloadTargets.upcoming.length === 0) return;
        preloadAssetImages(paperPreloadTargets.upcoming, { mode: 'load' });
    }, [isDrawAnimating, paperPreloadTargets.upcoming, paperTheme]);
    const playerName = (pid: string | number) => getPlayerDisplayName(G.playerNames, pid);
    const playerChipLabel = (pid: string | number) => shortenPlayerDisplayName(playerName(pid), 8);
    const renderWorkerChip = (pid: number, key: React.Key) => isLandscapePhone ? (
        <span key={key} className="ph-chip" title={playerName(pid)}><Meeple color={seatColor(pid)} size={24} /></span>
    ) : (
        <span key={key} className="worker-chip" title={playerName(pid)}>
            <img src={getMeepleSrc(pid)} className="worker-chip-icon" alt="" />
            {playerChipLabel(pid)}
        </span>
    );
    const getOpponentActivityLabel = (pid: string): string | null => {
        if (G.phase === 'payday' && G.paydayState) {
            const pps = G.paydayState.playerStates[pid];
            if (pps && !pps.confirmed && pps.step !== 'done') return '清算中...';
        }
        if (
            isOnline &&
            pid === curPid &&
            ['discard', 'build', 'designOffice', 'dualConstruction', 'choice_village', 'choice_automaton', 'choice_modernism', 'choice_teleporter', 'choice_skyscraper',
                'shinjuku', 'kasumigaseki', 'yamanote', 'roppongi', 'towaman'].includes(G.phase as string)
        ) {
            return '選択中...';
        }
        return null;
    };

    // ====== ワーカードラッグ: documentレベルのPointerMove/Up/Cancel処理 ======
    // マウント時1回だけリスナー登録。Refで最新値を参照するためレースコンディションなし
    useEffect(() => {
        const onMove = (e: PointerEvent) => {
            if (!workerDragRef.current) return;
            const elBelow = document.elementFromPoint(e.clientX, e.clientY);
            // 自分の建物 or 公共職場を検出
            const buildingEl = elBelow?.closest('[data-worker-placement]') as HTMLElement | null;
            const workplaceEl = elBelow?.closest('[data-workplace-id].workplace-available, [data-workplace-id].hand-card-playable') as HTMLElement | null;
            const hoveredId = buildingEl?.dataset.buildingUid ?? workplaceEl?.dataset.workplaceId ?? null;
            workerDragRef.current = { ...workerDragRef.current, x: e.clientX, y: e.clientY, hoveredUid: hoveredId };
            setWorkerDragRender({ ...workerDragRef.current });
        };
        const onUp = (e: PointerEvent) => {
            if (!workerDragRef.current) return;
            const elBelow = document.elementFromPoint(e.clientX, e.clientY);
            // 自分の建物を検出
            const buildingEl = elBelow?.closest('[data-worker-placement]') as HTMLElement | null;
            if (buildingEl) {
                const uid = buildingEl.dataset.buildingUid!;
                soundManager.playSFX('click');
                prepareDrawDetectionRef.current();
                movesRef.current.placeWorkerOnBuilding(uid);
            }
            // 公共職場を検出
            const workplaceEl = elBelow?.closest('[data-workplace-id].workplace-available, [data-workplace-id].hand-card-playable') as HTMLElement | null;
            if (!buildingEl && workplaceEl) {
                const wpId = workplaceEl.dataset.workplaceId!;
                soundManager.playSFX('click');
                prepareDrawDetectionRef.current();
                movesRef.current.placeWorker(wpId);
            }
            workerDragRef.current = null;
            setWorkerDragRender(null);
        };
        const onCancel = () => {
            workerDragRef.current = null;
            setWorkerDragRender(null);
        };
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onCancel);
        return () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onCancel);
        };
    }, []);

    // ====== 早期return: 全てのフック呼び出しの後に配置（Reactフックルール準拠） ======

    // ゲーム終了：Phase 3・4 リザルト画面（動的折れ線グラフ＋カード展覧）
    if (G.phase === 'gameEnd' && G.finalScores) {
        const ownSeatIdx = rawG.learnedMatch ? 0 : isOnline ? Number(myPid) : (cpuConfig?.enabled && !allCpu ? Number(myPid) : null);
        return (
            <>
                <ResultScreen
                    G={G}
                    timelinePoints={scoreTimelineRef.current}
                    ownSeat={ownSeatIdx}
                    playerNames={G.playerNames}
                    onRematch={onRematch ? () => onRematch(rawG.learnedMatch ? learnedReplayJSON(rawG.learnedMatch, rawG.finalScores) : undefined) : undefined}
                    onExit={onExit}
                    exitLabel={exitLabel ?? (isOnline ? 'オンライン対戦へ' : 'ホームへ')}
                    onOpenLog={() => setShowResultLog(true)}
                />
                {showResultLog && (
                    <LogModal
                        log={G.log}
                        onClose={() => setShowResultLog(false)}
                    />
                )}
            </>
        );
    }

    // P2P: 自分のターンでない場合のモーダル系は「待機中」表示
    if (isOnline && isModalPhase && !isMyTurn) {
        const phaseLabels: Record<string, string> = {
            payday: '給料日の処理',
            cleanup: '手札整理',
            discard: 'カード選択',
            build: '建設',
            designOffice: '設計事務所',
            dualConstruction: G.buildState?.action === 'mc_earth_construction' ? '地球建設' : '二胡市建設',
        };
        return (
            <div className="ne-online-wait-screen">
                <section className="ne-dialog ne-online-wait-card" role="status" aria-live="polite">
                    <div className="ne-wait-indicator" aria-hidden="true" />
                    <h2 className="ne-dialog-title">{playerName(G.activePlayer)} が操作中</h2>
                    <p className="ne-dialog-desc">{phaseLabels[G.phase] || G.phase}を行っています。しばらくお待ちください。</p>
                </section>
            </div>
        );
    }

    // 設計事務所モーダル（rawGで判定: ドロー1_下完了後に表示するためアニメーション中は非表示）
    const choosingDesignCard = rawG.phase === 'designOffice' && rawG.designOfficeState && !drawAnimRef.current && isMyTurn;
    if (choosingDesignCard && !isLandscapePhone) return <DesignOfficeUI G={rawG} moves={moves} onBeforeSelect={() => prepareDrawDetection(0, true)} />;

    // 対戦相手は、自分の次手番プレイヤーから順に循環順で並べる
    const myPidNumber = Number(myPid);
    const opponents = Number.isNaN(myPidNumber)
        ? Array.from({ length: ctx.numPlayers }, (_, i) => String(i)).filter(pid => pid !== myPid)
        : Array.from({ length: Math.max(0, ctx.numPlayers - 1) }, (_, offset) => String((myPidNumber + offset + 1) % ctx.numPlayers));

    // 家計ボックスのプレッシャー判定（ラウンド7以降で家計が少ない場合）
    const totalWorkers = Object.values(G.players).reduce((sum, player) => sum + humanWorkerCount(player), 0);
    const wagePressure = !isLandscapePhone && G.round >= 7 && G.household < totalWorkers * wage;

    // 建設フェーズ判定
    const buildState = G.phase === 'build' && G.buildState ? G.buildState : null;
    const dualConstructionState = G.phase === 'dualConstruction' && G.dualConstructionState ? G.dualConstructionState : null;
    const isBuildPhase = !!buildState;
    const isDualConstructionPhase = !!dualConstructionState;
    const isEarthConstruction = isDualConstructionPhase && (G.buildState?.action === 'mc_earth_construction' || G.buildState?.action === 'tk_marunouchi');
    const isPioneerBuild = !!(buildState && buildState.action === 'pioneer');
    const buildSelectedCardIndex = buildState?.selectedCardIndex ?? null;
    const buildCanConfirm = isPioneerBuild && buildSelectedCardIndex !== null;
    const dualSelectedCardIndices = dualConstructionState?.selectedCardIndices ?? [];
    const dualSelectableCosts = new Set<number>();
    if (isDualConstructionPhase && !isEarthConstruction) {
        const costGroups = new Map<number, number>();
        for (const card of myPlayer.hand) {
            if (isConsumable(card)) continue;
            const cost = getCardDef(card.defId).cost;
            costGroups.set(cost, (costGroups.get(cost) ?? 0) + 1);
        }
        for (const [cost, count] of costGroups.entries()) {
            if (count >= 2) dualSelectableCosts.add(cost);
        }
    }
    const dualFirstSelectedCard = dualSelectedCardIndices.length > 0 ? myPlayer.hand[dualSelectedCardIndices[0]] : null;
    const dualFirstSelectedCost = dualFirstSelectedCard ? getCardDef(dualFirstSelectedCard.defId).cost : null;
    let dualCanConfirm = dualSelectedCardIndices.length === 2;
    if (dualCanConfirm) {
        const firstSelectedCard = myPlayer.hand[dualSelectedCardIndices[0]];
        const secondSelectedCard = myPlayer.hand[dualSelectedCardIndices[1]];
        if (!firstSelectedCard || !secondSelectedCard) {
            dualCanConfirm = false;
        } else if (isEarthConstruction) {
            const totalCost = getMecenatEarthConstructionTotalCost(myPlayer, dualSelectedCardIndices[0], dualSelectedCardIndices[1]);
            dualCanConfirm = (myPlayer.hand.length - 2) >= totalCost;
        } else {
            const selectedCost = getCardDef(firstSelectedCard.defId).cost;
            const secondCost = getCardDef(secondSelectedCard.defId).cost;
            dualCanConfirm = selectedCost === secondCost && (myPlayer.hand.length - 2) >= selectedCost;
        }
    }
    const canInteract = (!isOnline || isMyTurn)
        && (!cpuConfig?.enabled || (isMyTurn && !isCpuTurn && !allCpu))
        && (!isLandscapePhone || (isMyTurn && !drawAnimRef.current));
    const discardState = rawG.discardState;
    const paysWithModernism = usesModernismPayment(rawG);
    const discardSelectionValue = discardPaymentValue(myPlayer.hand, discardState?.selectedIndices ?? [], paysWithModernism);
    const isLearnedMatch = !!rawG.learnedMatch;
    const isCopperMatch = !!cpuConfig?.mecenatLearned && rawG.version === 'mecenat';
    const localTurnLabel = G.phase === 'payday'
        ? (isMyTurn && !isCpuTurn ? '給料日 · あなた' : `給料日 · ${playerName(displayCurPid)}`)
        : isMyTurn && !isCpuTurn
            ? (isLearnedMatch || isCopperMatch ? 'あなたの手番' : `${playerName(displayCurPid)} の手番`)
            : `${playerName(displayCurPid)} の手番`;
    const isOnlineHost = isOnline && playerID === '0';
    const exitConfirmMessage = isOnline
        ? (isOnlineHost
            ? '終了するとルームが閉じ、全員の対局が終了します。再開はできません。'
            : 'この対局から退出します。ルームが開いている間は同じ番号で再参加できます。')
        : 'この対局は途中から再開できません。';
    const canConfirmDiscard = !!discardState && (paysWithModernism
        ? isValidModernismPayment(myPlayer.hand, discardState.selectedIndices, discardState.count)
        : discardSelectionValue === discardState.count);

    // 売却建物（公共職場のうちfromBuilding=true）
    const publicWorkplaces = G.publicWorkplaces as Workplace[];
    const fixedWorkplaces = publicWorkplaces.filter((wp) => !wp.fromBuilding);
    const soldWorkplaces = publicWorkplaces.filter((wp) => wp.fromBuilding);

    // 手札カードの動的重なり計算（コンテナ幅に自動フィット）
    // ResizeObserverで取得したcontainerSizeを使用（レンダリング中のDOM読み取り排除）
    const getMobileBaseCardH = () => {
        const mobileViewportW = typeof window !== 'undefined' ? window.innerWidth : containerSize.w;
        const mobilePubCardW = Math.min(54, Math.max(28, (mobileViewportW - 340) / 8));
        return mobilePubCardW / cardAspectRatio;
    };
    const getMyHandLayout = (total: number) => {
        const horizontalInset = isMobileTouchUi ? (paperTheme ? 0 : 2) : 16;
        const containerW = Math.max(0, containerSize.w - horizontalInset);
        const mobileBaseCardH = getMobileBaseCardH();
        const mobileVerticalGutter = isMobileTouchUi && paperTheme ? 0 : 2;
        const maxCardH = isMobileTouchUi
            ? Math.max(mobileBaseCardH, Math.max(0, containerSize.h - mobileVerticalGutter * 2))
            : Math.max(0, containerSize.h * handCardScale);
        const maxCardW = maxCardH * cardAspectRatio;
        if (total <= 0) {
            return {
                cardH: maxCardH,
                cardW: maxCardW,
                overlapMargin: 0,
                paddingLeft: Math.max(0, (containerW - maxCardW) / 2),
            };
        }

        const cardW = maxCardW;
        const cardH = maxCardH;
        const step = total <= 1 ? 0 : Math.min(cardW, Math.max(0, (containerW - cardW) / (total - 1)));
        const overlapMargin = total <= 1 ? 0 : step - cardW;
        const totalCardsWidth = total <= 1 ? cardW : cardW + (total - 1) * step;
        const paddingLeft = Math.max(0, (containerW - totalCardsWidth) / 2);
        return { cardH, cardW, overlapMargin, paddingLeft };
    };
    const getCardOverlapMargin = (total: number, isMyHand: boolean) => {
        if (total <= 1) return 0;
        if (isMyHand) {
            // containerSizeはResizeObserverで追跡済み（padding 8px*2を除く）
            const containerW = containerSize.w - 16;
            const cardH = containerSize.h * handCardScale;
            const cardW = cardH * cardAspectRatio;
            const neededSpacing = (containerW - cardW) / (total - 1);
            return Math.min(neededSpacing, cardW) - cardW;
        } else {
            // 相手の手札は小さいカードで変更なし
            const cardWidth = 24;
            const containerWidth = 100;
            const neededSpacing = (containerWidth - cardWidth) / (total - 1);
            return Math.min(neededSpacing, cardWidth) - cardWidth;
        }
    };
    const getOpponentHandLayout = (pid: string, total: number) => {
        const cardW = isMobileTouchUi ? OPPONENT_HAND_CARD_WIDTH_MOBILE : OPPONENT_HAND_CARD_WIDTH_DESKTOP;
        const cardH = cardW / cardAspectRatio;
        const zoneSize = opponentHandZoneSizes[pid];
        const containerW = Math.max(cardW, (zoneSize?.w ?? (cardW * 2)) - 4);
        if (total <= 0) {
            return {
                cardW,
                cardH,
                overlapMargin: 0,
                paddingLeft: Math.max(0, (containerW - cardW) / 2),
            };
        }

        const step = total <= 1 ? 0 : Math.min(cardW, Math.max(0, (containerW - cardW) / (total - 1)));
        const overlapMargin = total <= 1 ? 0 : step - cardW;
        const totalCardsWidth = total <= 1 ? cardW : cardW + (total - 1) * step;
        const paddingLeft = Math.max(0, (containerW - totalCardsWidth) / 2);
        return { cardW, cardH, overlapMargin, paddingLeft };
    };

    // デッキの厚みクラス判定
    const deckDepthClass = (count: number) => {
        if (count === 0) return 'empty-deck';
        if (count === 1) return 'single-card';
        return 'has-depth';
    };

    const getOpponentBuildingLayout = (pid: string, total: number) => {
        const zoneSize = opponentBuildingZoneSizes[pid];
        const fallbackCardH = isMobileTouchUi
            ? Math.min(myHandLayout.cardH, mobileBaseCardH * OPPONENT_BUILDING_MOBILE_FALLBACK_SCALE)
            : myHandLayout.cardH;
        const verticalGutter = isMobileTouchUi
            ? OPPONENT_BUILDING_VERTICAL_GUTTER_MOBILE
            : OPPONENT_BUILDING_VERTICAL_GUTTER_DESKTOP;
        const measuredAvailableH = zoneSize ? Math.max(0, zoneSize.h - verticalGutter) : fallbackCardH;
        const rawCardH = Math.min(fallbackCardH, measuredAvailableH);
        const cardH = rawCardH > 0 ? rawCardH : fallbackCardH;
        const compact = isMobileTouchUi && cardH <= OPPONENT_BUILDING_COMPACT_MAX_HEIGHT;
        return {
            cardH,
            cardW: cardH * cardAspectRatio,
            compact,
            showEffectText: !compact && total > 0,
        };
    };

    const boardLayoutClassName = `game-bg game-layout${isMobileTouchUi ? ' mobile-touch-ui' : ''}${isLandscapePhone ? ' phone-landscape' : ''}${isPortraitPhone ? ' phone-portrait' : ''}`;
    const gameScalerClassName = `game-scaler${isMobileTouchUi ? ' mobile-touch-ui' : ''}`;
    const gameScalerStyle = isMobileTouchUi && paperTheme
        ? ({ '--mobile-public-fit-scale': mobilePublicFitScale.toFixed(3) } as React.CSSProperties)
        : undefined;
    const handCardScale = isMobileTouchUi ? 0.9 : (paperTheme ? 1.0 : 0.84);
    const myHandSource = drawAnimRef.current ? (rawG.players[myPid]?.hand ?? myPlayer.hand) : myPlayer.hand;
    const myHandLayout = getMyHandLayout(myHandSource.length);
    const mobileBaseCardH = getMobileBaseCardH();
    const mobileHandScale = isMobileTouchUi && mobileBaseCardH > 0 ? myHandLayout.cardH / mobileBaseCardH : 1;
    const mobileHandAreaWidthPercent = Math.min(70, Math.max(35, 35 * mobileHandScale));
    const mobileMyFieldStyle = isMobileTouchUi && !isLandscapePhone
        ? ({
            '--mobile-self-card-height': `${myHandLayout.cardH}px`,
            '--mobile-hand-area-width': `${mobileHandAreaWidthPercent}%`,
        } as React.CSSProperties)
        : undefined;
    const renderPhoneWorkplaceDetails = (_wp: Workplace): React.ReactNode => {
        // Phase 3 (§10): 常設の「使用中」スタンプは廃止し、駒で占有を表現（スタンプは配置時の一時演出へ転用）
        return null;
    };
    // 作品ごとの存在リソース判定（TOKYOでは勝利点カード・機械人形を非表示）
    const hasVpTokens = rawG.version === 'mecenat' || rawG.version === 'glory';
    const hasRobots = rawG.version === 'glory';
    const tkRawState = asTokyoState(rawG);
    const activeInfoLeak = tkRawState?.lastInfoLeak ?? null;
    const infoLeakKey = activeInfoLeak
        ? `${activeInfoLeak.round}:${activeInfoLeak.playerId}:${activeInfoLeak.cardDefIds.join(',')}`
        : null;
    const getRevealedHandCards = (pid: string): Card[] => {
        const tp = tkRawState?.players[pid];
        if (!tp || !tp.revealedHandUids?.length) return [];
        const uidSet = new Set(tp.revealedHandUids);
        return (rawG.players[pid]?.hand ?? []).filter(c => uidSet.has(c.uid));
    };
    const isBoughtThisRoundUid = (uid: string | undefined): boolean => {
        if (!tkRawState || !uid) return false;
        return Object.values(tkRawState.players).some(pl =>
            pl.buildings.some(slot => slot.card.uid === uid && Boolean(slot.boughtThisRound)),
        );
    };
    const formatHandCostLabel = (defId: string, printedCost: number): string => {
        const reduction = G.phase === 'build' ? (G.buildState?.costReduction ?? 0) : 0;
        const actual = getConstructionCost(myPlayer, defId, reduction);
        return actual !== printedCost ? `通常${printedCost}枚 → 現在${actual}枚` : `${printedCost}枚`;
    };

    // ====== スマホ横向き：押したときの詳しい表示（職場・自分の建物・カード） ======
    const phoneWhyCannotPlace = (wp: Workplace | null): string | null => {
        const me = rawG.players[myPid];
        if (curPid !== myPid || isCpuTurn) return 'あなたの番ではありません';
        if (rawG.phase !== 'work') return 'いまは労働者を置く時間ではありません';
        if (!canInteract) return '少し待ってください';
        if (!me || me.availableWorkers <= 0) return '置ける労働者が残っていません';
        if (!wp) return null;
        if (!wp.multipleAllowed && wp.workers.length > 0) return '使用中です';
        const sell = wp.specialEffect?.match(/^sell_(\d+)_(\d+)$/);
        if (sell) {
            const need = Number(sell[1]);
            const amount = Number(sell[2]);
            if (me.hand.length < need) return `手札があと${need - me.hand.length}枚必要です`;
            if (rawG.household < amount) return `家計のお金が足りません（家計 $${rawG.household}）`;
        }
        if (wp.specialEffect === 'build') return '建てられる建物が手札にありません';
        return 'いまは条件を満たしていません';
    };
    // 職場・建物・カードの説明（タップで出すシートと、長押しで浮き上がるカードで共用）
    const phoneSheetContent = (spec: PhoneSheetSpec, close: () => void) => {
        let art: React.ReactNode = null;
        let title = '';
        let body: React.ReactNode = null;
        let status: string | null = null;
        let place: (() => void) | null = null;
        if (spec.kind === 'workplace') {
            const wp = (rawG.publicWorkplaces as Workplace[]).find(w => w.id === spec.wpId) ?? null;
            if (!wp) return null;
            const soldCard = wp.fromBuildingDefId ? getSoldWorkplaceDisplayCard(wp) : null;
            art = soldCard ? <CardBgImage card={soldCard} /> : <WorkplaceBgImage wpId={wp.id} />;
            title = wp.name;
            body = <p>{renderEffectText(soldCard ? getCardDef(wp.fromBuildingDefId!).effectText : wp.effectText)}</p>;
            const ok = rawG.phase === 'work' && canInteract && curPid === myPid
                && (rawG.players[myPid]?.availableWorkers ?? 0) > 0
                && canPlacePublicWorkplace(rawG, rawG.players[myPid], wp);
            const who = wp.workers.map(w => playerName(w)).join('・');
            status = ok
                ? (wp.multipleAllowed ? '何人でも置けます' : '空いています')
                : phoneWhyCannotPlace(wp);
            if (who) status = `${status ?? ''}${status ? ' ・ ' : ''}置いている人：${who}`;
            if (ok) place = () => { close(); handleWorkplaceClickPlace(wp.id); };
        } else if (spec.kind === 'building') {
            const b = myPlayer.buildings.find(x => x.card.uid === spec.uid);
            if (!b) return null;
            const def = getCardDef(b.card.defId);
            const boughtThisRound = Boolean((b as { boughtThisRound?: boolean }).boughtThisRound);
            art = <CardBgImage card={getDisplayCardRef(b.card)} />;
            title = def.name;
            body = (
                <>
                    <p className="ph-sheet-stats">得点 {def.vp}{def.unsellable ? ' ・ 売れない建物' : ''}</p>
                    <p>{renderEffectText(def.effectText)}</p>
                    {boughtThisRound && <p className="ph-sheet-stats">次のラウンドから使用できます</p>}
                </>
            );
            const ok = curPid === myPid && G.phase === 'work' && canInteract && canPlaceOwnedWorkplace(G, myPlayer, b);
            status = boughtThisRound ? '次のラウンドから使用できます'
                : b.workerPlaced ? '使用中です'
                : ok ? 'ここに置けます'
                : phoneWhyCannotPlace(null) ?? 'この建物の配置条件を満たしていません';
            if (ok) place = () => {
                close();
                const now = Date.now();
                if (now - lastPlaceLockRef.current < 160) return;
                lastPlaceLockRef.current = now;
                soundManager.playSFX('click');
                triggerHaptic('place');
                prepareDrawDetection();
                moves.placeWorkerOnBuilding(b.card.uid);
            };
        } else {
            const card = spec.card;
            const isCons = card.defId === CONSUMABLE_DEF_ID;
            art = <CardBgImage card={card} />;
            title = cName(card.defId);
            if (isCons) {
                body = <p>売ったり、建物を建てるときの支払いに使います。</p>;
            } else {
                const def = getCardDef(card.defId);
                const isOwnHandCard = myPlayer.hand.some(c => c.uid === card.uid);
                const costText = isOwnHandCard ? formatHandCostLabel(card.defId, def.cost) : `${def.cost}枚`;
                const boughtThisRound = isBoughtThisRoundUid(card.uid);
                body = (
                    <>
                        <p className="ph-sheet-stats">建てる費用 {costText} ・ 得点 {def.vp}{def.unsellable ? ' ・ 売れない建物' : ''}</p>
                        <p>{renderEffectText(def.effectText)}</p>
                        {boughtThisRound && <p className="ph-sheet-stats">次のラウンドから使用できます</p>}
                    </>
                );
            }
        }
        return { art, title, body, status, place };
    };
    const renderPhoneSheet = () => {
        if (!isLandscapePhone || !phoneSheet) return null;
        const close = () => setPhoneSheet(null);
        const content = phoneSheetContent(phoneSheet, close);
        if (!content) return null;
        const { art, title, body, status, place } = content;
        return (
            <div className="ph-sheet-backdrop" onClick={close}>
                <div className="ph-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
                    {isMyTurn && !isCpuTurn && rawG.phase === 'work' && !phoneSheetOpenedOnMyTurnRef.current && (
                        <div className="ph-sheet-turn-notice" role="status">あなたの番になりました</div>
                    )}
                    <div className="ph-sheet-art">{art}</div>
                    <div className="ph-sheet-text">
                        <h2 className="ph-sheet-title">{title}</h2>
                        <div className="ph-sheet-body">{body}</div>
                        {status && <p className={`ph-sheet-status${place ? '' : ' muted'}`}>{status}</p>}
                        <div className="ph-sheet-buttons">
                            <button type="button" className="ph-btn" onClick={() => { soundManager.playSFX('click'); close(); }}>{place ? 'やめる' : '閉じる'}</button>
                            {place && <button type="button" className="ph-btn ph-btn-primary" onClick={place}>ここに置く</button>}
                        </div>
                    </div>
                </div>
            </div>
        );
    };
    // ====== スマホ：長押しで浮き上がるカード（指を離すと戻る。操作は起きない） ======
    const renderPhoneLift = () => {
        if (!isLandscapePhone || !phoneLift) return null;
        const content = phoneSheetContent(phoneLift.spec, () => {});
        if (!content) return null;
        const { art, title } = content;
        const { safe } = phoneLift;
        // 画面の安全な範囲（ノッチ・ホームバーを除き、さらに余白）の中央に、カードだけを大きく出す。
        // カードの絵にそのまま効果文が載っているので、同じ説明を枠で重ねない
        const minX = safe.l + 16;
        const minY = safe.t + 16;
        const areaW = window.innerWidth - safe.r - 16 - minX;
        const areaH = window.innerHeight - safe.b - 16 - minY;
        const cardH = Math.max(120, Math.min(areaH * (areaW > areaH ? 1 : 0.62), (areaW * 0.82) * 88 / 57, 460));
        const cardW = cardH * 57 / 88;
        const left = minX + (areaW - cardW) / 2;
        const top = minY + (areaH - cardH) / 2;
        // 押したカードの位置・大きさから浮き上がって見えるよう、開始時の変形を渡す
        const fromX = phoneLift.rect.x + phoneLift.rect.w / 2 - (left + cardW / 2);
        const fromY = phoneLift.rect.y + phoneLift.rect.h / 2 - (top + cardH / 2);
        const fromS = Math.max(0.2, phoneLift.rect.w / cardW);
        return (
            <div className="ph-lift-layer" aria-hidden="true">
                <div className="ph-lift-dim" />
                <div className="ph-lift-card" data-lift-kind={phoneLift.spec.kind} data-lift-title={title} style={{
                    left, top, width: cardW, height: cardH,
                    ['--lift-from-x' as string]: `${fromX}px`,
                    ['--lift-from-y' as string]: `${fromY}px`,
                    ['--lift-from-s' as string]: String(fromS),
                } as React.CSSProperties}>{art}</div>
            </div>
        );
    };
    // ====== スマホ横向き：相手の建物をまとめて見る画面 ======
    const renderPhoneOpponentSheet = () => {
        if (!isLandscapePhone || opponentDetailsPid === null) return null;
        const p = G.players[opponentDetailsPid];
        if (!p) return null;
        const humans = humanWorkerCount(p);
        const revealedCards = getRevealedHandCards(opponentDetailsPid);
        return (
            <div className="ph-sheet-backdrop" onClick={() => setOpponentDetailsPid(null)}>
                <div className="ph-opp-sheet" role="dialog" aria-modal="true" aria-label={`${playerName(opponentDetailsPid)}の建物`} onClick={e => e.stopPropagation()}>
                    <header className="ph-opp-sheet-head">
                        <Meeple color={seatColor(opponentDetailsPid)} size={22} />
                        <h2>{playerName(opponentDetailsPid)}</h2>
                        {Number(opponentDetailsPid) === G.startPlayer && <Shovel size={24} />}
                        <span className="ph-money">${p.money}</span>
                        <span className="ph-stat" aria-label={`労働者 ${humans}`}><Meeple color={seatColor(opponentDetailsPid)} size={13} />{humans}</span>
                        {hasRobots && p.robotWorkers > 0 && <span className="ph-stat" aria-label={`機械人形 ${p.robotWorkers}`}><Robot size={13} />{p.robotWorkers}</span>}
                        <span className="ph-stat" aria-label={`手札 ${p.hand.length}`}><HandIcon />{p.hand.length}</span>
                        {hasVpTokens && <span className="ph-stat" aria-label={`勝利点 ${p.vpTokens}`}><VpCard size={16} />{p.vpTokens}</span>}
                        {p.unpaidDebts > 0 && <span className="ph-stat ph-debt" aria-label={`未払い ${p.unpaidDebts}`}><DebtCard size={16} />{p.unpaidDebts}</span>}
                    </header>
                    <div className="ph-opp-sheet-cards">
                        {p.buildings.length === 0 && <p className="ph-empty">まだ建物はありません</p>}
                        {p.buildings.map(b => (
                            <button type="button" key={b.card.uid} className="ph-opp-sheet-card"
                                onClick={() => { if (shouldSuppressClick()) return; setPhoneSheet({ kind: 'card', card: getDisplayCardRef(b.card) }); }}
                                onPointerDown={e => beginTouchTrack(e, liftCard({ kind: 'card', card: getDisplayCardRef(b.card) }))}
                                onPointerMove={moveTouchTrack}
                                onPointerUp={endTouchTrack}
                                onPointerCancel={endTouchTrack}>
                                <CardBgImage card={getDisplayCardRef(b.card)} />
                                {b.workerPlaced && <span className="ph-on-card"><Meeple color={seatColor(opponentDetailsPid)} size={22} /></span>}
                            </button>
                        ))}
                    </div>
                    {revealedCards.length > 0 && (
                        <>
                            <p className="ph-opp-sheet-label">公開中の手札（<b>{revealedCards.length}枚</b>・情報流出）</p>
                            <div className="ph-opp-sheet-cards">
                                {revealedCards.map(c => (
                                    <button type="button" key={c.uid} className="ph-opp-sheet-card"
                                        onClick={() => setPhoneSheet({ kind: 'card', card: getDisplayCardRef(c) })}>
                                        <CardBgImage card={getDisplayCardRef(c)} />
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                    <footer className="ph-opp-sheet-foot">
                        <button type="button" className="ph-btn" onClick={() => setOpponentDetailsPid(null)}>閉じる</button>
                        <div className="ph-tabs">
                            {opponents.map(pid => (
                                <button type="button" key={pid} className={`ph-tab${pid === opponentDetailsPid ? ' on' : ''}`}
                                    onClick={() => setOpponentDetailsPid(pid)}>
                                    <Meeple color={seatColor(pid)} size={13} />{playerName(pid)}
                                </button>
                            ))}
                        </div>
                    </footer>
                </div>
            </div>
        );
    };
    // ====== スマホ横向き：メニュー ======
    const renderPhoneMenu = () => {
        if (!isLandscapePhone || !showPhoneMenu) return null;
        const item = (label: string, run: () => void) => (
            <button type="button" className="ph-menu-item" onClick={() => { soundManager.playSFX('click'); setShowPhoneMenu(false); run(); }}>{label}</button>
        );
        return (
            <div className="ph-sheet-backdrop" onClick={() => setShowPhoneMenu(false)}>
                <div className="ph-menu" role="dialog" aria-modal="true" aria-label="メニュー" onClick={e => e.stopPropagation()}>
                    {item('遊び方', () => setShowMatchGuide(true))}
                    {item('対局ログ', () => setShowLog(true))}
                    {item('ラウンドと職場の早見表', () => setShowPhoneRoundReference(true))}
                    {item(`捨て札を見る（${G.discard.length}枚）`, () => setShowDiscard(true))}
                    {item('設定', () => setShowSettings(true))}
                    {(isFullscreenSupported || showFullscreenFallback) && item(isFullscreen ? '全画面をやめる' : '全画面で遊ぶ', () => toggleFullscreen())}
                    <div className="ph-menu-actions">
                        {onExit && <button type="button" className="ph-menu-item ph-menu-exit" onClick={() => {
                            setShowPhoneMenu(false);
                            setShowExitConfirm(true);
                        }}>対局を終了</button>}
                        <button type="button" className="ph-menu-item ph-menu-close" onClick={() => setShowPhoneMenu(false)}>閉じる</button>
                    </div>
                </div>
            </div>
        );
    };
    // ====== スマホ横向き：上の帯 ======
    const renderPhoneTopBar = () => {
        if (!isLandscapePhone) return null;
        const me = rawG.players[myPid];
        const humans = humanWorkerCount(me);
        const robots = me.robotWorkers;
        const avail = me.availableWorkers;
        // 使える労働者は、人間を先に数える（表示だけの目安）
        const availHumans = Math.min(humans, avail);
        const availRobots = Math.max(0, avail - availHumans);
        return (
            <div className={`ph-topbar${isMyTurn && !isCpuTurn ? ' is-my-turn' : ''}`} data-player-id={myPid}>
                <div className="ph-topbar-left">
                    <span className="ph-num">第{G.round}<i>ラウンド</i></span>
                    <span className="ph-sep" />
                    <span className="ph-lab">賃金</span><span key={wage} className="ph-num"
                        data-wage-change={phoneRoundAnnounce !== null && wage !== getWagePerWorker(phoneRoundAnnounce - 1) || undefined}>${wage}<i> / 人</i></span>
                    <span className="ph-sep" />
                    <span className="ph-lab">家計</span><span className="ph-num ph-household" data-household-anchor="true">${G.household}</span>
                </div>
                <div className="ph-topbar-right" data-player-origin={myPid}>
                    <span className="ph-total">
                        <Coin size={16} /><span className="ph-money">${currentMoney}</span>
                        {!!phoneDelta?.money && <span key={currentMoney} className={`ph-delta${phoneDelta.money < 0 ? ' loss' : ''}`}>
                            {phoneDelta.money > 0 ? '+' : '−'}${Math.abs(phoneDelta.money)}
                        </span>}
                    </span>
                    <span className="ph-sep" />
                    <span className="ph-workers">
                        {Array.from({ length: humans }).map((_, i) => <Meeple key={`h${i}`} color={seatColor(myPid)} size={13} dim={i >= availHumans} />)}
                        {hasRobots && Array.from({ length: robots }).map((_, i) => <Robot key={`r${i}`} size={13} dim={i >= availRobots} />)}
                    </span>
                    {hasVpTokens && (
                        <>
                            <span className="ph-sep" />
                            <span className="ph-total" role="img" aria-label={`勝利点カード ${currentVp}枚`}>
                                <VpCard size={17} /><span className="ph-vp">{currentVp}</span>
                                {!!phoneDelta?.vp && <span key={currentVp} className="ph-delta">{phoneDelta.vp > 0 ? '+' : '−'}{Math.abs(phoneDelta.vp)}枚</span>}
                            </span>
                        </>
                    )}
                    {myPlayer.unpaidDebts > 0 && <button type="button" className="ph-debt-button ph-debt"
                        aria-label={`未払い賃金カード ${myPlayer.unpaidDebts}枚`} data-new-debt={(phoneDelta?.debt ?? 0) > 0 || undefined}
                        onClick={() => setShowDebtCards(true)}>
                        <DebtCard size={17} />未払い {myPlayer.unpaidDebts}
                    </button>}
                    {G.startPlayer === myPidNumber && <Shovel size={20} />}
                </div>
                <div className="ph-topbar-actions">
                    <button type="button" className="ph-instant-switch" role="switch" aria-checked={instantPlace}
                        aria-label="即配置（タップだけで労働者を置く）"
                        onClick={() => {
                            const next = !instantPlace;
                            soundManager.playSFX('click');
                            triggerHaptic('select');
                            setInstantPlace(next);
                            writeInstantPlace(next);
                        }}>
                        <span className="ph-instant-label">即配置</span>
                        <span className="ph-instant-track" aria-hidden="true"><span className="ph-instant-knob" /></span>
                    </button>
                    <button type="button" className="ph-menu-button" aria-label="メニュー" onClick={() => { soundManager.playSFX('click'); setShowPhoneMenu(true); }}>
                        <span /><span /><span />
                    </button>
                </div>
            </div>
        );
    };
    return (
        <div className={boardLayoutClassName} data-my-turn={isMyTurn && !isCpuTurn ? 'true' : undefined} ref={boardLayoutRef}>
            <BoardEffectsLayer
                events={displayEventBatch.events}
                eventSeq={displayEventBatch.seq}
                speedProfile={getSpeedProfile(soundManager.getSettings().animSpeed)}
                ownPid={Number.isNaN(Number(myPid)) ? null : Number(myPid)}
                gameVersion={rawG.version}
                yourTurnPulseSeq={yourTurnPulseSeq}
                setupAnimSeq={setupAnimSeq}
                playerNames={rawG.playerNames}
                cardBackSrc={toAssetUrl(getResolvedDeckFaceAssetPath('building', rawG.version, currentTheme) ?? '/card_back_building.png')}
                consumableBackSrc={toAssetUrl(getResolvedDeckFaceAssetPath('consumable', rawG.version, currentTheme) ?? '/card_back_consumable.png')}
            />
            {assist.enabled && <AssistHud assist={assist} G={rawG} containerRef={boardLayoutRef} />}
            {mecenatAssist.enabled && <MecenatAssistHud assist={mecenatAssist} G={rawG} containerRef={boardLayoutRef} />}
            {showExitConfirm && (
                <dialog
                    ref={exitDialog}
                    tabIndex={-1}
                    className="ne-dialog ne-confirm-dialog"
                    aria-labelledby="match-exit-title"
                    onClick={e => { if (e.target === e.currentTarget) exitDialog.current?.close(); }}
                    onClose={() => {
                        setShowExitConfirm(false);
                        boardLayoutRef.current?.querySelector<HTMLElement>(isLandscapePhone ? '.ph-menu-button' : '.match-exit-trigger')?.focus();
                    }}
                >
                    <h2 id="match-exit-title" className="ne-dialog-title">対局を終了しますか？</h2>
                    <p className="ne-dialog-desc">{exitConfirmMessage}</p>
                    <div className="ne-dialog-actions">
                        <button
                            type="button"
                            className="ne-dialog-btn"
                            onClick={() => { soundManager.playSFX('click'); exitDialog.current?.close(); }}
                        >
                            対局に戻る
                        </button>
                        <button
                            type="button"
                            className="ne-dialog-btn ne-dialog-btn-danger"
                            onClick={() => {
                                soundManager.playSFX('click');
                                if (rawG.learnedMatch) saveLearnedReplay(rawG.learnedMatch, rawG.finalScores);
                                onExit?.();
                            }}
                        >
                            対局を終了
                        </button>
                    </div>
                </dialog>
            )}
            {fullscreenNotice && (
                <div
                    className="ne-toast-notice"
                    role="status"
                    aria-live="polite"
                    onClick={() => setFullscreenNotice(null)}
                >
                    <span>{fullscreenNotice}</span>
                </div>
            )}
            {showReloadWarningHint && !isLandscapePhone && (
                <div className="ne-inline-notice" role="status">
                    <span>iPhone では再読み込み確認が出ない場合があります</span>
                    <button
                        type="button"
                        onClick={() => setShowReloadWarningHint(false)}
                        className="ne-inline-notice-close"
                    >
                        閉じる
                    </button>
                </div>
            )}
            <AnimationOverlay />
            {/* ワーカードラッグ中のゴーストミープル */}
            {workerDragRender && (
                <img
                    src={getMeepleSrc(parseInt(myPid))}
                    className="worker-drag-ghost"
                    style={{ left: workerDragRender.x, top: workerDragRender.y, width: workerDragRender.width, height: workerDragRender.height }}
                    alt=""
                />
            )}
            {/* CPUミープル飛行アニメーションはWeb Animations APIでDOM直接操作（React外） */}
            {/* 長押し/ホバープレビューオーバーレイ（カード / 公共職場） */}
            {previewData && (() => {
                if (isLandscapePhone) {
                    if (previewData.type === 'workplace') {
                        const image = getWorkplaceImage(previewData.wpId);
                        return (
                            <PhoneBoardDialog title={previewData.name} onClose={closePreview}>
                                <div className="phone-detail-card">
                                    {image && <img alt="" src={toAssetUrl(getResolvedWorkplaceImagePath(image, currentTheme))} />}
                                    <div>
                                        <p>{renderEffectText(previewData.effectText)}</p>
                                        {previewData.multipleAllowed && !previewData.effectText.includes('複数配置') && <p>複数の労働者を配置できます。</p>}
                                    </div>
                                </div>
                            </PhoneBoardDialog>
                        );
                    }
                    const def = getCardDef(previewData.card.defId);
                    const image = getThemedCardImagePathForCard(previewData.card, currentTheme);
                    const isOwnHandCard = myPlayer.hand.some(c => c.uid === previewData.card.uid);
                    const costText = isOwnHandCard ? formatHandCostLabel(previewData.card.defId, def.cost) : `${def.cost}枚`;
                    const boughtThisRound = isBoughtThisRoundUid(previewData.card.uid);
                    return (
                        <PhoneBoardDialog title={def.name} onClose={closePreview}>
                            <div className="phone-detail-card">
                                {image && <img alt="" src={toAssetUrl(image)} />}
                                <div>
                                    {def.id !== CONSUMABLE_DEF_ID && (
                                        <p className="phone-card-stats">建設コスト {costText} · {def.vp}VP{def.unsellable ? ' · 売却不可' : ''}</p>
                                    )}
                                    <p>{renderEffectText(def.id === CONSUMABLE_DEF_ID ? '売却や建設コストの支払いなどに使います。' : def.effectText)}</p>
                                    {boughtThisRound && <p className="phone-card-stats">次のラウンドから使用できます</p>}
                                </div>
                            </div>
                        </PhoneBoardDialog>
                    );
                }
                // ホバープレビュー時の位置計算（元カードの上方向に表示、上にスペースなければ下方向）
                const hoverPos = isHoverPreviewRef.current && hoverCardRectRef.current ? (() => {
                    const r = hoverCardRectRef.current!;
                    const pw = 280; // プレビュー幅（CSSのcard-preview-cardと一致）
                    const ph = 420; // プレビュー概算高さ（画像+テキスト+タグの全体）
                    const gap = 4;  // カードとプレビューの隙間（近接表示）
                    // 水平位置: カード中央に揃え、画面端からはみ出さないようクランプ
                    let left = r.left + (r.width - pw) / 2;
                    left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));
                    // 垂直位置: 下方向優先（カードの下に表示）、下にスペースなければ上方向
                    const spaceBelow = window.innerHeight - r.bottom;
                    let top: number;
                    if (spaceBelow >= ph + gap) {
                        top = r.bottom + gap; // 下に表示（カードに被らない）
                    } else {
                        // 上に表示: カードの上方向に配置し、画面上端からはみ出さないようにする
                        // 高さ制限はCSSのmax-height: 70vhに委ねる（maxHeightのインライン指定はしない）
                        top = r.top - ph - gap;
                        top = Math.max(4, top);
                    }
                    // 上下両端のクランプ: 画面からはみ出さない
                    top = Math.max(4, Math.min(top, window.innerHeight - ph - 4));
                    return { position: 'fixed' as const, left, top, width: pw, zIndex: 10000 };
                })() : null;
                const previewStyle = hoverPreviewModeRef.current === 'above-hand' && hoverCardRectRef.current && handAreaRef.current
                    ? (() => {
                        const cardRect = hoverCardRectRef.current!;
                        const handRect = handAreaRef.current!.getBoundingClientRect();
                        const previewWidth = Math.min(280, window.innerWidth * 0.7);
                        const gap = Math.max(4, Math.min(12, handRect.height * 0.06));
                        const availableAbove = Math.max(0, handRect.top - gap - 8);
                        let left = cardRect.left + (cardRect.width - previewWidth) / 2;
                        left = Math.max(8, Math.min(left, window.innerWidth - previewWidth - 8));
                        return {
                            position: 'fixed' as const,
                            left,
                            bottom: Math.max(8, window.innerHeight - handRect.top + gap),
                            width: previewWidth,
                            maxHeight: availableAbove,
                            zIndex: 10000,
                        };
                    })()
                    : hoverPos;

                if (previewData.type === 'card') {
                    // カード（建物 / 売却建物）フォーマット
                    const pDef = getCardDef(previewData.card.defId);
                    if (!pDef) return null;
                    const themedCardPath = getThemedCardImagePathForCard(previewData.card, currentTheme);
                    const imgSrc = themedCardPath ? toAssetUrl(themedCardPath) : null;
                    const hasPaperPreview = paperTheme && Boolean(imgSrc);
                    const boughtThisRound = isBoughtThisRoundUid(previewData.card.uid);
                    const tagLabel = pDef.tags.includes('farm') ? '農場' : pDef.tags.includes('factory') ? '工場' : '施設';
                    return (
                        <div className={`card-preview-overlay${featureFlags.DARKEN_ON_PREVIEW ? '' : ' no-darken'}`} onPointerUp={closePreview} onClick={closePreview} onPointerMove={handlePreviewPointerMove}>
                            <div className={`card-preview-card${hasPaperPreview ? ' paper-preview-card' : ''}`} style={previewStyle || undefined}>
                                {imgSrc && (
                                    <div className="card-preview-image">
                                        <img src={imgSrc} alt={pDef.name} style={{ width: '100%', height: '100%', objectFit: hasPaperPreview ? 'contain' : 'cover' }} />
                                    </div>
                                )}
                                {hasPaperPreview && (pDef.id === 'gl_game_cafe' || pDef.id === 'gl_automaton') && (
                                    <div className="card-preview-effect">{renderEffectText(pDef.effectText)}</div>
                                )}
                                {boughtThisRound && (
                                    <div className="card-preview-effect" style={{ color: '#f6d88b', fontWeight: 700, textAlign: 'center', marginTop: 6 }}>
                                        次のラウンドから使用できます
                                    </div>
                                )}
                                {!hasPaperPreview && (
                                    <div className="card-preview-info">
                                        {/* ヘッダー: カード名 + タイプ */}
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sp-2)' }}>
                                            <div style={{ fontWeight: 900, fontSize: 'var(--fs-4xl)', color: 'var(--text-primary)', letterSpacing: '0.5px' }}>{pDef.name}</div>
                                            <span style={{ fontSize: 'var(--fs-lg)', color: 'var(--text-dim)', fontWeight: 500 }}>{tagLabel}</span>
                                        </div>
                                        {/* スタッツ行: コスト / VP */}
                                        <div style={{ display: 'flex', gap: 'var(--sp-4)', marginBottom: 'var(--sp-3)', alignItems: 'center' }}>
                                            <span className="card-preview-stat">
                                                <span style={{ color: 'var(--gold-light)', fontSize: 'var(--fs-3xl)', fontWeight: 800 }}>C{pDef.cost}</span>
                                            </span>
                                            <span className="card-preview-stat">
                                                <span style={{ color: 'var(--gold-light)', fontSize: 'var(--fs-3xl)', fontWeight: 800 }}>{pDef.vp}VP</span>
                                            </span>
                                        </div>
                                        {/* セパレーター */}
                                        <div className="card-preview-separator" />
                                        {/* 効果テキスト: ハイライト付き */}
                                        {pDef.effectText && (
                                            <div className="card-preview-effect">
                                                {renderEffectText(pDef.effectText)}
                                            </div>
                                        )}
                                        {/* タグバッジ */}
                                        {(pDef.tags.length > 0 || pDef.unsellable) && (
                                            <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap', marginTop: 'var(--sp-3)' }}>
                                                {pDef.tags.includes('farm') && <span className="tag-badge tag-farm"><TagFarm size={"calc(var(--fs) * 1.33)"} /> 農園</span>}
                                                {pDef.tags.includes('factory') && <span className="tag-badge tag-factory"><TagFactory size={"calc(var(--fs) * 1.33)"} /> 工場</span>}
                                                {pDef.unsellable && <span className="tag-badge tag-lock"><TagLock size={"calc(var(--fs) * 1.33)"} /> 売却不可</span>}
                                                {pDef.consumeOnUse && <span className="tag-badge" style={{ color: 'var(--red)', background: 'var(--red-15)' }}>使い捨て</span>}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                } else {
                    // 公共職場フォーマット（コスト/VP省略）
                    const wpImg = getWorkplaceImage(previewData.wpId);
                    const wpImgSrc = wpImg ? `${import.meta.env.BASE_URL}${getResolvedWorkplaceImagePath(wpImg, currentTheme)}` : null;
                    return (
                        <div className={`card-preview-overlay${featureFlags.DARKEN_ON_PREVIEW ? '' : ' no-darken'}`} onPointerUp={closePreview} onClick={closePreview} onPointerMove={handlePreviewPointerMove}>
                            <div className={`card-preview-card${paperTheme ? ' paper-preview-card' : ''}`} style={previewStyle || undefined}>
                                <div className="card-preview-image">
                                    {wpImgSrc && <img src={wpImgSrc} alt={previewData.name} style={{ width: '100%', height: '100%', objectFit: paperTheme ? 'contain' : 'cover' }} />}
                                </div>
                                {!paperTheme && (
                                    <div className="card-preview-info">
                                        {/* ヘッダー: 職場名 + タイプ */}
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sp-2)' }}>
                                            <div style={{ fontWeight: 900, fontSize: 'var(--fs-4xl)', color: 'var(--text-primary)', letterSpacing: '0.5px' }}>{previewData.name}</div>
                                            <span style={{ fontSize: 'var(--fs-lg)', color: 'var(--text-dim)', fontWeight: 500 }}>公共職場</span>
                                        </div>
                                        {/* セパレーター */}
                                        <div className="card-preview-separator" />
                                        {/* 効果テキスト: ハイライト付き */}
                                        {previewData.effectText && (
                                            <div className="card-preview-effect">
                                                {renderEffectText(previewData.effectText)}
                                            </div>
                                        )}
                                        {/* 特殊ルール */}
                                        {previewData.multipleAllowed && (
                                            <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
                                                <span className="tag-badge" style={{ color: 'var(--purple)', background: 'rgba(167,139,250,0.15)' }}>∞ 複数配置可能</span>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                }
            })()}
            {showDiscard && <DiscardPileModal discard={G.discard} onClose={() => setShowDiscard(false)} />}
            <div className={gameScalerClassName} style={gameScalerStyle}>
                {/* ラウンド告知は BoardEffectsLayer へ一本化（PC非paperの従来演出のみ維持） */}
                {!isLandscapePhone && !paperTheme && roundAnnounce !== null && (
                    <div className="round-announce-overlay" key={`round-${roundAnnounce}`}>
                        <div className="round-announce-text">Round {roundAnnounce}</div>
                    </div>
                )}
                {/* ====== ヘッダー ====== */}
                <div className="game-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 12px', borderRadius: 6 }}>
                    <h1 style={{ fontSize: 'var(--fs-xl3)', fontWeight: 900, color: 'var(--gold)', margin: 0, display: 'flex', alignItems: 'center', gap: 6, letterSpacing: '1px' }}>
                        <IconHammer size={"calc(var(--fs) * 1.56)"} color="var(--gold)" /> NATIONAL ECONOMY
                    </h1>
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span className="stat-badge"><span style={{ color: 'var(--text-dim)', fontSize: 'var(--fs-md)', fontWeight: 700 }}>ROUND</span><b style={{ color: 'var(--blue)', fontSize: 'var(--fs-xl2)' }}>{G.round}</b><span style={{ color: 'var(--text-dim)' }}>/9</span></span>
                        <span className="stat-badge"><IconDeck size={"calc(var(--fs) * 1.11)"} color="var(--purple)" /><b style={{ color: 'var(--purple)', fontSize: 'var(--fs-lg)' }}>{G.deck.length}</b></span>
                        <button onClick={() => { soundManager.playSFX('click'); setShowDiscard(!showDiscard); }} className="stat-badge" style={{ cursor: 'pointer', border: '1px solid var(--glass-border)' }}>
                            <IconDiscard size={"calc(var(--fs) * 1.11)"} color="var(--orange)" /><b style={{ color: 'var(--orange)', fontSize: 'var(--fs-lg)' }}>{G.discard.length}</b>
                        </button>
                        {onExit && <button type="button" className="stat-badge match-exit-trigger" onClick={() => setShowExitConfirm(true)}>対局を終了</button>}
                        <button onClick={() => { soundManager.playSFX('click'); setShowSettings(true); }} className="stat-badge" style={{ cursor: 'pointer', padding: '3px 6px' }} title="設定">
                            {muted ? <IconSoundOff size={"calc(var(--fs) * 1.33)"} /> : <IconSoundOn size={"calc(var(--fs) * 1.33)"} />}
                        </button>
                        {import.meta.env.DEV && (
                            <button onClick={() => { soundManager.playSFX('click'); setShowDebugPanel(!showDebugPanel); }} className="stat-badge" style={{ cursor: 'pointer', padding: '3px 8px', border: showDebugPanel ? '1px solid rgba(212,168,83,0.4)' : undefined }} title="デバッグパネル">
                                <span style={{ fontSize: 'var(--fs-base)', fontWeight: 700 }}>デバッグ</span>
                            </button>
                        )}
                        {!isMobileTouchUi && (isFullscreenSupported || showFullscreenFallback) && (
                            <button
                                type="button"
                                onClick={toggleFullscreen}
                                className="stat-badge header-fullscreen-button"
                                title={isFullscreen ? '全画面表示を終了' : '全画面表示'}
                                aria-label={isFullscreen ? '全画面表示を終了' : '全画面表示'}
                            >
                                {isFullscreen
                                    ? <IconFullscreenExit size={"calc(var(--fs) * 1.33)"} />
                                    : <IconFullscreen size={"calc(var(--fs) * 1.33)"} />}
                            </button>
                        )}
                    </div>
                </div>

                {/* 設定・モーダル系 */}
                {showSettings && <SettingsPanel edition={rawG.version} onClose={() => { setShowSettings(false); setMuted(soundManager.getSettings().isMuted); }} />}
                {import.meta.env.DEV && showDebugPanel && <DebugPanel features={featureFlags} onFeaturesChange={setFeatureFlags} onClose={() => setShowDebugPanel(false)} />}

                {showLog && <LogModal log={G.log} onClose={() => setShowLog(false)} />}
                {learnedError && (
                    <div className="learned-match-error" role="alert">
                        <span>AIの応答に問題が発生しました。</span>
                        <button
                            type="button"
                            className="ne-inline-notice-close"
                            onClick={() => setLearnedError(false)}
                        >
                            閉じる
                        </button>
                    </div>
                )}
                {isLandscapePhone && showPhoneRoundReference && (
                    <PhoneBoardDialog title="ラウンド職場早見表" onClose={() => setShowPhoneRoundReference(false)}>
                        <RoundWorkplaceReferenceCard currentRound={G.round} version={G.version} />
                    </PhoneBoardDialog>
                )}
                {renderPhoneOpponentSheet()}
                {renderPhoneSheet()}
                {renderPhoneLift()}
                {tutorial && <TutorialCoach G={G} me={myPid} isMyTurn={isMyTurn && !isCpuTurn} />}
                {renderPhoneMenu()}
                {showMatchGuide && <MatchReference kind="guide" edition={rawG.version} onClose={() => setShowMatchGuide(false)} />}
                {choosingDesignCard && isLandscapePhone && (
                    <DesignOfficeUI G={rawG} moves={moves} onBeforeSelect={() => prepareDrawDetection(0, true)} inline />
                )}
                {isLandscapePhone && showDebtCards && (
                    <PhoneBoardDialog title="未払い賃金カード" onClose={() => setShowDebtCards(false)}>
                        <p>所持 {myPlayer.unpaidDebts}枚</p>
                        <p>対局終了時に1枚につき3点減点されます。法律事務所があれば最大5枚が免除されます。</p>
                    </PhoneBoardDialog>
                )}
                {isLandscapePhone && showPhoneBuildings && (
                    <PhoneBoardDialog title="自分の建物" onClose={() => setShowPhoneBuildings(false)}>
                        <div className="ph-building-list">
                            {myPlayer.buildings.map(b => (
                                <button type="button" key={b.card.uid}
                                    onClick={() => { setShowPhoneBuildings(false); setPhoneSheet({ kind: 'building', uid: b.card.uid }); }}>
                                    <CardBgImage card={getDisplayCardRef(b.card)} />
                                    <span>{getCardDef(b.card.defId).name}</span>
                                </button>
                            ))}
                        </div>
                    </PhoneBoardDialog>
                )}

                {/* 建設キャンセルバーはインフォバーに移動（項目5） */}

                {renderPhoneTopBar()}
                {/* ====== メインエリア: 左列(相手)+右列(公共の場) ====== */}
                <div className="game-main-area">

                    {/* ==== 左列: P2/P3/P4 + ターン + ログ ==== */}
                    <div className="area-opponents">
                        {/* ターン表示 */}
                        <div className="turn-bar" style={{ marginBottom: 2, fontSize: 'var(--fs-lg)' }}>
                            <span>{localTurnLabel}</span>
                        </div>

                        {/* 相手プレイヤー */}
                        <div className="opponents-container">
                            {opponents.map(pid => {
                                const p = G.players[pid];
                                const pidNumber = Number(pid);
                                const active = pid === displayCurPid;
                                const isCpu = cpuConfig?.enabled && cpuConfig.cpuPlayers.includes(pid);
                                const isNpcHandShown = !!(isCpu && npcHandVisible[pid]);
                                const opponentActivityLabel = getOpponentActivityLabel(pid);
                                const opponentHandLayout = getOpponentHandLayout(pid, p.hand.length);
                                const opponentBuildingLayout = getOpponentBuildingLayout(pid, p.buildings.length);
                                if (isLandscapePhone) {
                                    // 1人2行：上に人数・機械人形・手札・勝利点・所持金、下に建物（3枚まで並べ、4枚目からは3枚目の後ろに重ねる）
                                    const humans = humanWorkerCount(p);
                                    const shown = p.buildings.slice(0, 3);
                                    const stacked = p.buildings.slice(3);
                                    const money = rawG.players[pid].money;
                                    const moneyDelta = phoneDeltas?.[pid]?.money;
                                    const revealedCount = getRevealedHandCards(pid).length;
                                    return (
                                        <button type="button" key={pid} data-player-id={pid}
                                            className={`ph-opp${active ? ' active' : ''}${p.buildings.length === 0 ? ' ph-opp-empty' : ''}`}
                                            aria-label={`${playerName(pid)}の情報`}
                                            onPointerDown={e => { if (!(e.target as HTMLElement).closest('.ph-opp-card')) touchGestureRef.current = null; }}
                                            onClick={() => { if (shouldSuppressClick()) return; soundManager.playSFX('click'); setOpponentDetailsPid(pid); }}>
                                            <span className="ph-opp-row">
                                                <span className="ph-opp-name" style={{ color: seatColor(pid) }}>{playerName(pid)}</span>
                                                <span className="ph-opp-cell ph-opp-workers" data-player-origin={pid}><Meeple color={seatColor(pid)} size={14} />{humans}</span>
                                                {hasRobots && <span className={`ph-opp-cell${p.robotWorkers ? '' : ' zero'}`}><Robot size={11} />{p.robotWorkers}</span>}
                                                <span className="ph-opp-cell"><HandIcon />{p.hand.length}</span>
                                                {revealedCount > 0 && <span className="ph-opp-cell" style={{ color: '#f6d88b', fontWeight: 700 }}>公開{revealedCount}</span>}
                                                {hasVpTokens && <span className={`ph-opp-cell${p.vpTokens ? '' : ' zero'}`}><VpCard size={13} />{p.vpTokens}</span>}
                                                {p.unpaidDebts > 0 && <span className="ph-opp-cell ph-debt"><DebtCard size={13} />{p.unpaidDebts}</span>}
                                                <span className="ph-money ph-total">${money}
                                                    {!!moneyDelta && <span key={money} className={`ph-delta${moneyDelta < 0 ? ' loss' : ''}`}>
                                                        {moneyDelta > 0 ? '+' : '−'}${Math.abs(moneyDelta)}
                                                    </span>}
                                                </span>
                                            </span>
                                            <span className="ph-opp-cards" data-empty={p.buildings.length === 0 ? 'true' : undefined}>
                                                {stacked.slice(-2).map((b, si) => (
                                                    <span key={b.card.uid} className="ph-opp-card stacked" data-building-uid={b.card.uid}
                                                        style={{ left: `calc(var(--ph-opp-step) * 2 + ${(si + 1) * 2}px)` }}>
                                                        <CardBgImage card={getDisplayCardRef(b.card)} />
                                                    </span>
                                                ))}
                                                {shown.map((b, bi) => (
                                                    <span key={b.card.uid} className="ph-opp-card" data-building-uid={b.card.uid}
                                                        style={{ left: `calc(var(--ph-opp-step) * ${bi})` }}
                                                        onPointerDown={e => beginTouchTrack(e, liftCard({ kind: 'card', card: getDisplayCardRef(b.card) }))}
                                                        onPointerMove={moveTouchTrack}
                                                        onPointerUp={endTouchTrack}
                                                        onPointerCancel={endTouchTrack}>
                                                        <CardBgImage card={getDisplayCardRef(b.card)} />
                                                        {b.workerPlaced && <span className="ph-on-card"><Meeple color={seatColor(pid)} size={14} /></span>}
                                                    </span>
                                                ))}
                                                {stacked.length > 0 && <span className="ph-more">+{stacked.length}</span>}
                                                {pidNumber === G.startPlayer && <span className="ph-opp-shovel"><Shovel size={26} /></span>}
                                            </span>
                                            {isOnline && opponentActivityLabel && <span className="ph-opp-activity" role="status">{opponentActivityLabel}</span>}
                                        </button>
                                    );
                                }
                                // CPUミープル飛行アニメーション用: opponent-cardにプレイヤーIDを付与
                                return (
                                    <div key={pid} data-player-id={pid} className={`opponent-card ${active ? 'opponent-card-active' : 'opponent-card-inactive'}`}>
                                        <div className="opponent-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2, flexShrink: 0 }}>
                                            <span className="opponent-player-tag" data-player-origin={pid} style={{ fontWeight: 700, fontSize: 'var(--fs-lg)', color: active ? 'var(--teal)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 3 }}>
                                                {isCpu ? <IconRobot size={"calc(var(--fs) * 1.11)"} /> : <IconPlayer size={"calc(var(--fs) * 1.11)"} />}
                                                <span title={playerName(pid)} style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '11ch' }}>
                                                    {playerName(pid)}
                                                </span>
                                                {opponentActivityLabel && !isLandscapePhone && <span style={{ color: 'var(--gold-dim)', fontSize: 'var(--fs-sm)', whiteSpace: 'nowrap' }}>{opponentActivityLabel}</span>}
                                                {pidNumber === G.startPlayer && <span style={{ color: 'var(--orange)', fontSize: 'var(--fs-md)' }}>★</span>}
                                            </span>
                                            {/* ステータスバッジ + NPC手札トグル */}
                                            <div className="opponent-header-stats" style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                                                <span className="stat-badge" style={{ fontSize: 'var(--fs-md)', padding: '1px 4px' }}>
                                                    <IconMoney size={"calc(var(--fs) * 0.89)"} color="var(--gold-light)" /><b style={{ color: 'var(--gold-light)' }}>${p.money}</b>
                                                </span>
                                                <span className="stat-badge" style={{ fontSize: 'var(--fs-md)', padding: '1px 4px' }}>
                                                    <IconWorker size={"calc(var(--fs) * 0.89)"} color="var(--blue)" /><b style={{ color: 'var(--blue)' }}>{p.availableWorkers}/{p.workers}</b>
                                                </span>
                                                {p.unpaidDebts > 0 && !isLandscapePhone && <span className="stat-badge" style={{ fontSize: 'var(--fs-md)', padding: '1px 4px', borderColor: 'var(--red-30)' }}><b style={{ color: 'var(--red)' }}>未払い {p.unpaidDebts}</b></span>}
                                                {!isLandscapePhone && getRevealedHandCards(pid).length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => { soundManager.playSFX('click'); setInfoLeakInspectPid(pid); }}
                                                        className="stat-badge"
                                                        style={{ fontSize: 'var(--fs-md)', padding: '1px 5px', borderColor: 'rgba(246, 216, 139, 0.55)', color: '#f6d88b', cursor: 'pointer', background: 'rgba(246, 216, 139, 0.12)' }}
                                                        title="情報流出で公開中の手札を見る"
                                                    >
                                                        <b>公開 {getRevealedHandCards(pid).length}</b>
                                                    </button>
                                                )}
                                                {/* NPC手札トグルボタン（CPUプレイヤーのみ表示） */}
                                                {isCpu && !isLandscapePhone && !isLearnedMatch && (
                                                    <button
                                                        onClick={() => { soundManager.playSFX('click'); setNpcHandVisible(prev => ({ ...prev, [pid]: !prev[pid] })); }}
                                                        title={isNpcHandShown ? 'NPC手札を隠す' : 'NPC手札を表示'}
                                                        style={{
                                                            background: isNpcHandShown ? 'var(--teal-15)' : 'var(--glass-bg)',
                                                            border: `1px solid ${isNpcHandShown ? 'var(--teal-40)' : 'var(--glass-border)'}`,
                                                            borderRadius: 4,
                                                            padding: '1px 4px',
                                                            cursor: 'pointer',
                                                            fontSize: 'var(--fs-lg)',
                                                            lineHeight: 1,
                                                            transition: 'all 0.2s ease',
                                                        }}
                                                    >
                                                        {isNpcHandShown ? '👁️' : '🙈'}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        {isLandscapePhone && (
                                            <button type="button" className="phone-opponent-details" onClick={() => setOpponentDetailsPid(pid)}>
                                                <span>手札 {p.hand.length}</span><span>建物 {p.buildings.length}{p.unpaidDebts > 0 && ` · 未払 ${p.unpaidDebts}`} ›</span>
                                            </button>
                                        )}

                                        {/* 手札（ミニ直線配置）: NPC手札トグルで表示切替 */}
                                        <div className="opponent-card-body">
                                            <div className="opponent-hand-zone" ref={getOpponentHandZoneCallbackRef(pid)}>
                                                <div className="opponent-hand-fan-shell">
                                                    <div className="opponent-hand-fan" style={{ paddingLeft: opponentHandLayout.paddingLeft }}>
                                                        {p.hand.map((c: Card, ci: number) => {
                                                            const isRevealedByInfoLeak = Boolean(tkRawState?.players[pid]?.revealedHandUids?.includes(c.uid));
                                                            const isVisibleCard = (isNpcHandShown || isRevealedByInfoLeak) && !isHidden(c);
                                                            return (
                                                                <div key={c.uid}
                                                                    onPointerDown={() => { if (isVisibleCard) startCardPreview(c, 4000 + pidNumber * 100 + ci); }}
                                                                    onPointerUp={endPreview}
                                                                    onPointerLeave={() => { endPreview(); endHoverPreview(); }}
                                                                    onPointerEnter={(e) => { if (isVisibleCard) startHoverCardPreview(c, 4000 + pidNumber * 100 + ci, e); }}
                                                                    className="opponent-hand-card"
                                                                    style={{
                                                                        width: opponentHandLayout.cardW,
                                                                        height: opponentHandLayout.cardH,
                                                                        marginLeft: ci === 0 ? 0 : opponentHandLayout.overlapMargin,
                                                                        zIndex: ci + 1,
                                                                        ...(paperTheme
                                                                            ? {}
                                                                            : isConsumable(c)
                                                                                ? opponentConsumableCardStyle
                                                                                : isVisibleCard
                                                                                    ? opponentRevealedCardStyle
                                                                                    : {}),
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                        padding: '1px',
                                                                        overflow: 'hidden',
                                                                    }}>
                                                                    {isVisibleCard && paperTheme && <CardBgImage card={getDisplayCardRef(c)} />}
                                                                    {isVisibleCard && !paperTheme && (
                                                                        <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--text-primary)', textAlign: 'center', lineHeight: 1.1, wordBreak: 'break-all' }}>
                                                                            {cName(c.defId)}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            </div>

                                        {/* 建物（カードスプライト・水平スクロール） */}
                                            <div className="opponent-buildings-zone" ref={getOpponentBuildingZoneCallbackRef(pid)}>
                                                <div className="opponent-buildings-scroll">
                                                {p.buildings.map((b, bi) => {
                                                    const def = getCardDef(b.card.defId);
                                                    const borderColor = def.tags.includes('farm') ? 'var(--tag-farm-bg)' : def.tags.includes('factory') ? 'var(--tag-factory-bg)' : 'var(--glass-border)';
                                                    return (
                                                        <div key={bi}
                                                            data-building-uid={b.card.uid}
                                                            onPointerDown={() => { startCardPreview(b.card, 3000 + pidNumber * 100 + bi); }}
                                                            onPointerUp={endPreview}
                                                            onPointerLeave={() => { endPreview(); endHoverPreview(); }}
                                                            onPointerCancel={() => { endPreview(); endHoverPreview(); }}
                                                            onPointerEnter={(e) => { startHoverCardPreview(b.card, 3000 + pidNumber * 100 + bi, e); }}
                                                            className={`opponent-building-sprite ${b.workerPlaced ? 'building-placed' : ''} ${opponentBuildingLayout.compact ? 'opponent-building-sprite-compact' : ''}`}
                                                            style={{ borderColor, width: opponentBuildingLayout.cardW, height: opponentBuildingLayout.cardH }}>
                                                            <CardBgImage card={getDisplayCardRef(b.card)} />
                                                            {!(paperTheme && getThemedCardImagePathForCard(getDisplayCardRef(b.card))) && (
                                                                <>
                                                                    <div className={`opponent-building-title${opponentBuildingLayout.compact ? ' compact' : ''}`} style={{ color: b.workerPlaced ? 'var(--text-dim)' : 'var(--text-primary)' }}>{def.name}</div>
                                                                    <div className={`opponent-building-meta${opponentBuildingLayout.compact ? ' compact' : ''}`}>
                                                                        <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', fontWeight: 600 }}>C{def.cost}</span>
                                                                        <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--gold-dim)', fontWeight: 600 }}>{def.vp}VP</span>
                                                                    </div>
                                                                    <TagBadges defId={b.card.defId} compact={isMobileTouchUi || opponentBuildingLayout.compact} />
                                                                    {opponentBuildingLayout.showEffectText && def.effectText && <div className="opponent-building-effect">{def.effectText}</div>}
                                                                </>
                                                            )}
                                                            {b.workerPlaced && <img src={getMeepleSrc(parseInt(pid))} className="worker-on-building-icon" alt="配置済み" />}
                                                        </div>
                                                    );
                                                })}
                                                </div>
                                            </div>
                                    </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* ==== 右列: 公共の場 ==== */}
                    <div className="area-public" ref={areaPublicRef} style={{ border: '1px solid var(--glass-border)', borderRadius: 4 }}>
                        <div className="public-top-bar">
                            <div className={`household-box ${wagePressure ? 'wage-pressure' : ''}`}>
                                <div className="household-main" style={{ display: 'flex', alignItems: 'center', gap: 8, zIndex: 1 }}>
                                    <IconHouse size={"calc(var(--fs) * 1.78)"} color={wagePressure ? 'var(--red)' : 'var(--teal)'} />
                                    <div className="household-summary">
                                        <div className="household-title" style={{ fontSize: 'var(--fs-md)', color: 'var(--text-dim)', fontWeight: 600 }}>
                                            {paperTheme || isLandscapePhone ? '家計' : 'HOUSEHOLD'}
                                        </div>
                                        <div className="household-total" style={{ fontSize: 'var(--fs-4xl)', fontWeight: 900, color: wagePressure ? 'var(--red)' : 'var(--green)', lineHeight: 1 }}>${G.household}</div>
                                    </div>
                                </div>
                                {isLandscapePhone && G.phase === 'work' && canInteract && (
                                    <span className="phone-turn-hint">職場をタップして配置</span>
                                )}
                                <div className="household-meta" style={{ display: 'flex', gap: 10, zIndex: 1 }}>
                                    <div className="household-meta-item" style={{ textAlign: 'center' }}>
                                        <div className="household-meta-label" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)' }}>{isLandscapePhone ? '賃金/人' : 'WAGE'}</div>
                                        <div className="household-meta-value" style={{ fontSize: 'var(--fs-xl3)', fontWeight: 700, color: 'var(--teal)' }}>${wage}</div>
                                    </div>
                                    <div className="household-meta-item" style={{ textAlign: 'center' }}>
                                        <div className="household-meta-label" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)' }}>{isLandscapePhone ? 'ラウンド' : 'ROUND'}</div>
                                        <div className="household-meta-value" style={{ fontSize: 'var(--fs-xl3)', fontWeight: 700, color: 'var(--blue)' }}>{G.round}/9</div>
                                    </div>
                                </div>
                            </div>
                            <div className="public-top-actions">
                                {isLandscapePhone && soldWorkplaces.length > 0 && (
                                    <button type="button" className="log-toggle-button phone-round-reference"
                                        onClick={() => soldBuildingsRef.current?.scrollIntoView({ block: 'nearest' })}>
                                        売却建物 {soldWorkplaces.length}
                                    </button>
                                )}
                                {isLandscapePhone && (
                                    <button type="button" className="log-toggle-button phone-round-reference" onClick={() => setShowPhoneRoundReference(true)}>
                                        早見表
                                    </button>
                                )}
                                {isMobileTouchUi && (
                                    <button
                                        onClick={() => { soundManager.playSFX('click'); setShowSettings(true); }}
                                        className="log-toggle-button public-sound-button"
                                        type="button"
                                        aria-label="音量設定"
                                        title="設定"
                                    >
                                        {muted
                                            ? <IconSoundOff size={"calc(var(--fs) * 1.11)"} />
                                            : <IconSoundOn size={"calc(var(--fs) * 1.11)"} />}
                                    </button>
                                )}
                                <button
                                    onClick={() => { soundManager.playSFX('click'); setShowLog(true); }}
                                    className="log-toggle-button"
                                    type="button"
                                    aria-label="対局ログ"
                                >
                                    <IconLog size={"calc(var(--fs) * 1.11)"} />
                                    <span className="log-toggle-button-label">対局ログ</span>
                                </button>
                                {isMobileTouchUi && (isFullscreenSupported || showFullscreenFallback) && (
                                    <button
                                        ref={publicFullscreenButtonRef}
                                        type="button"
                                        onClick={toggleFullscreen}
                                        className="log-toggle-button public-fullscreen-button"
                                        title={isFullscreen ? '全画面表示を終了' : '全画面表示'}
                                        aria-label={isFullscreen ? '全画面表示を終了' : '全画面表示'}
                                    >
                                        {isFullscreen
                                            ? <IconFullscreenExit size={"calc(var(--fs) * 1.5)"} />
                                            : <IconFullscreen size={"calc(var(--fs) * 1.5)"} />}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* デッキ + 職場の横並びエリア */}
                        {/* PC：上達モードのヒントは、職場の上に1行で出す（スマホは職場の下） */}
                        {!isLandscapePhone && assist.enabled && <AssistHintBar assist={assist} />}
                        {!isLandscapePhone && mecenatAssist.enabled && <MecenatHintBar assist={mecenatAssist} />}
                        <div className="public-cards-area" ref={publicCardsAreaRef}>
                            {/* デッキ列（左縦列） */}
                            <div className="deck-column">
                                {/* ラウンドカード: 9枚物理重ね（R1~R9） */}
                                {/* 各ラウンドのカードを重ねて表示。G.round以降のみ。最上面がフリップ対象 */}
                                {!paperTheme && (
                                <div
                                    ref={roundDeckRef}
                                    className={`deck-card deck-round ${deckDepthClass(9 - G.round + 1)}`}
                                    style={{ position: 'relative' }}
                                >
                                    {(() => {
                                        // 残りラウンド: 大きいラウンド→小さいラウンドの順（最上面＝現在ラウンド）
                                        const remainingRounds = Array.from({ length: 9 }, (_, i) => 9 - i)
                                            .filter(r => r >= G.round);
                                        return remainingRounds.map((r, i) => {
                                            const isTop = i === remainingRounds.length - 1; // 最上面＝最小ラウンド
                                            const isFlipping = isTop && flipRound !== null;
                                            const wageForRound = getWagePerWorker(r);
                                            const wpName = getRoundWorkplaceName(r);
                                            return (
                                                <div key={`round-${r}`}
                                                    style={{
                                                        position: i === 0 ? 'relative' : 'absolute',
                                                        inset: i === 0 ? undefined : 0,
                                                        zIndex: i,
                                                    }}>
                                                    {isTop ? (
                                                        // 最上面: フリップ対応
                                                        <div className={`round-card-flipper ${isFlipping ? 'flipping' : ''}`}>
                                                            {/* 表面: ラウンド番号 */}
                                                            <div className="deck-top-face round-card-front">
                                                                <div className="deck-count" style={{ color: 'var(--blue)' }}>R{r}</div>
                                                                <div className="deck-label">${wageForRound}/人</div>
                                                            </div>
                                                            {/* 裏面: 追加職場名 */}
                                                            <div className="deck-top-face round-card-back" style={{ overflow: 'hidden' }}>
                                                                <WorkplaceBgImage wpId={getRoundWorkplaceId(r)} />
                                                                {!paperTheme && (
                                                                    <>
                                                                        <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', position: 'relative', zIndex: 1 }}>新職場</div>
                                                                        <div style={{ fontSize: 'var(--fs-lg)', fontWeight: 700, color: 'var(--teal)', position: 'relative', zIndex: 1 }}>
                                                                            {wpName || '—'}
                                                                        </div>
                                                                        <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', position: 'relative', zIndex: 1 }}>R{r}</div>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        // 下層カード: フリップなし、表面のみ
                                                        <div className="deck-top-face">
                                                            <div className="deck-count" style={{ color: 'var(--blue)' }}>R{r}</div>
                                                            <div className="deck-label">${wageForRound}/人</div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        });
                                    })()}
                                </div>
                                )}
                                {/* 消費財デッキ: 仮想的に10枚重ね描画 */}
                                <div ref={consumableDeckRef} data-deck-anchor="consumable" className="deck-card deck-consumable has-depth" style={{ position: 'relative' }}>
                                    {Array.from({ length: 10 }).map((_, i) => (
                                        <div key={`cons-stack-${i}`} className="deck-top-face" style={{
                                            position: i === 0 ? 'relative' : 'absolute',
                                            inset: i === 0 ? undefined : 0,
                                            zIndex: 10 - i,
                                        }}>
                                            {paperTheme && <PaperDeckFaceImage deckKind="consumable" version={G.version} />}
                                            {!paperTheme && i === 0 && <div className="deck-label">消費財</div>}
                                        </div>
                                    ))}
                                </div>
                                {/* 建物カードデッキ: デッキ枚数分重ね描画 + コンパクト枚数バッジ（常設ラベル廃止） */}
                                <div ref={buildingDeckRef} data-deck-anchor="building" aria-label={`山札 ${G.deck.length}枚`} className={`deck-card deck-building ${deckDepthClass(G.deck.length)}`} style={{ position: 'relative' }}>
                                    {Array.from({ length: Math.min(G.deck.length, 20) }).map((_, i) => (
                                        <div key={`build-stack-${i}`} className="deck-top-face" style={{
                                            position: i === 0 ? 'relative' : 'absolute',
                                            inset: i === 0 ? undefined : 0,
                                            zIndex: 20 - i,
                                        }}>
                                            {paperTheme && <PaperDeckFaceImage deckKind="building" version={G.version} />}
                                            {!paperTheme && i === 0 && <div className="deck-label">建物デッキ</div>}
                                        </div>
                                    ))}
                                    <div className="deck-count-popup">枚数: {G.deck.length}</div>
                                    {isLandscapePhone && <span className="ph-pile-count" aria-hidden="true">{G.deck.length}</span>}
                                </div>
                                {/* 捨て札: カードの束＋コンパクト枚数バッジ（常設ラベル廃止） */}
                                <div data-deck-anchor="discard" aria-label={`捨て札 ${G.discard.length}枚`} className={`deck-card deck-discard ${deckDepthClass(G.discard.length)}`}
                                    onClick={() => { soundManager.playSFX('click'); setShowDiscard(true); }}
                                    style={{ cursor: 'pointer', position: 'relative' }}>
                                    {/* 最上位8枚の散らばりカード */}
                                    {G.discard.slice(-8).map((c, i) => {
                                        const seed = c.uid.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
                                        const rot = ((seed % 13) - 6);
                                        const dx = ((seed * 7 % 7) - 3);
                                        const dy = ((seed * 13 % 7) - 3);
                                        return (
                                            <div key={c.uid} className="discard-scatter-card"
                                                style={{
                                                    transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg)`,
                                                    zIndex: i + 1,
                                                    animationDelay: `${i * 0.02}s`,
                                                }}>
                                                <CardBgImage card={getDisplayCardRef(c)} />
                                                {!paperTheme && <div className="discard-scatter-name">{cName(c.defId)}</div>}
                                            </div>
                                        );
                                    })}
                                    {G.discard.length > 0 && !isLandscapePhone && (
                                        <div style={{
                                            position: 'absolute', top: 2, right: 2, zIndex: 20,
                                            background: 'rgba(0,0,0,0.7)', borderRadius: 4, padding: '1px 4px',
                                            fontSize: 'var(--fs-md)', color: 'var(--text-dim)', fontWeight: 600, pointerEvents: 'none',
                                        }}>{G.discard.length}</div>
                                    )}
                                    {isLandscapePhone && <span className="ph-pile-count" aria-hidden="true">{G.discard.length}</span>}
                                </div>
                            </div>

                            {/* 職場ステージ: Phase 3 (§7) 常設手番帯を廃止しカード領域を最大化 */}
                            <div className="ph-workplace-stage">
                            {/* 職場エリア: 初期配置 + ラウンド追加 + 売却建物 */}
                            <div ref={workplacesAreaRef} className="workplaces-area"
                                data-has-more-below={workplacesHasMoreBelow ? 'true' : undefined}
                                style={isLandscapePhone ? ({
                                // 職場が14枚を超えたら1段の枚数を増やしてカードを少し小さくする（8枚→9枚）
                                ['--ph-cols' as string]: Math.max(7, Math.ceil(publicWorkplaces.length / 2)),
                                ['--ph-visible-cols' as string]: Math.min(9, Math.max(7, Math.ceil(publicWorkplaces.length / 2))),
                            } as React.CSSProperties) : undefined}>
                                <div className="workplaces-layout">
                                    {/* 初期配置エリア: 4列×2行グリッド */}
                                    <div className="initial-workplaces-grid">
                                        {/* 1行目: 採石場/鉱山/学校/(遺跡) */}
                                        {(() => {
                                            const row1Order = ['quarry', 'mine', 'school', 'ruins', 'shinjuku'];
                                            const row1 = row1Order.map(id => fixedWorkplaces.find(wp => wp.id === id)).filter(Boolean);
                                            return Array.from({ length: 4 }).map((_, col) => {
                                                const wp = row1[col];
                                                if (!wp) return <div key={`init-r1-${col}`} className="workplace-empty" />;
                                                const ok = G.phase === 'work' && canInteract && canPlacePublicWorkplace(G, G.players[curPid], wp);
                                                return (
                                                    <div key={wp.id}
                                                        data-workplace-id={wp.id}
                                                        onClick={() => handleWorkplaceTap(wp.id)}
                                                        onPointerDown={(e) => {
                                                            if (workerDragRender) return;
                                                            if (isLandscapePhone) beginTouchTrack(e, liftCard({ kind: 'workplace', wpId: wp.id }));
                                                            else startWorkplacePreview(wp, 2000 + col);
                                                        }}
                                                        onPointerMove={isLandscapePhone ? moveTouchTrack : undefined}
                                                        onPointerUp={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                                        onPointerCancel={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                                        onPointerLeave={() => { endTouchTrack(); if (!workerDragRender) endPreview(); endHoverPreview(); }}
                                                        onPointerEnter={(e) => { startHoverWorkplacePreview(wp, 2000 + col, e); }}
                                                        className={`workplace-card ${ok ? 'workplace-available' : 'game-card-disabled'} ${workerDragRender?.hoveredUid === wp.id ? 'worker-drag-hover' : ''}`}
                                                        style={{ position: 'relative', overflow: 'hidden' }}>
                                                        <WorkplaceBgImage wpId={wp.id} />
                                                        {renderPhoneWorkplaceDetails(wp)}
                                                        {!paperTheme && !isLandscapePhone && (
                                                            <>
                                                                <div style={{ fontWeight: 700, fontSize: 'var(--fs-md)', color: ok ? 'var(--teal)' : 'var(--text-dim)', position: 'relative', zIndex: 1 }}>{wp.name}</div>
                                                                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', marginTop: 1, lineHeight: 1.2, position: 'relative', zIndex: 1 }}>{wp.effectText}</div>
                                                                {wp.multipleAllowed && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--purple)', position: 'relative', zIndex: 1 }}>∞ 複数可</div>}
                                                            </>
                                                        )}
                                                        {wp.workers.length > 0 && (
                                                            <div style={{ marginTop: 2, display: 'flex', gap: 1, flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
                                                                {wp.workers.map((w, i) => renderWorkerChip(w, i))}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            });
                                        })()}
                                        {/* 2行目: 大工×N + 空白 */}
                                        {(() => {
                                            const carpenters = fixedWorkplaces.filter(wp => wp.name.includes('大工'));
                                            return Array.from({ length: 4 }).map((_, col) => {
                                                const wp = carpenters[col];
                                                if (!wp) return <div key={`init-r2-${col}`} className="workplace-empty" />;
                                                const ok = G.phase === 'work' && canInteract && canPlacePublicWorkplace(G, G.players[curPid], wp);
                                                return (
                                                    <div key={wp.id}
                                                        data-workplace-id={wp.id}
                                                        onClick={() => handleWorkplaceTap(wp.id)}
                                                        onPointerDown={(e) => {
                                                            if (workerDragRender) return;
                                                            if (isLandscapePhone) beginTouchTrack(e, liftCard({ kind: 'workplace', wpId: wp.id }));
                                                            else startWorkplacePreview(wp, 2100 + col);
                                                        }}
                                                        onPointerMove={isLandscapePhone ? moveTouchTrack : undefined}
                                                        onPointerUp={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                                        onPointerCancel={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                                        onPointerLeave={() => { endTouchTrack(); if (!workerDragRender) endPreview(); endHoverPreview(); }}
                                                        onPointerEnter={(e) => { startHoverWorkplacePreview(wp, 2100 + col, e); }}
                                                        className={`workplace-card ${ok ? 'workplace-available' : 'game-card-disabled'} ${workerDragRender?.hoveredUid === wp.id ? 'worker-drag-hover' : ''}`}
                                                        style={{ position: 'relative', overflow: 'hidden' }}>
                                                        <WorkplaceBgImage wpId={wp.id} />
                                                        {renderPhoneWorkplaceDetails(wp)}
                                                        {!paperTheme && !isLandscapePhone && (
                                                            <>
                                                                <div style={{ fontWeight: 700, fontSize: 'var(--fs-md)', color: ok ? 'var(--teal)' : 'var(--text-dim)', position: 'relative', zIndex: 1 }}>{wp.name}</div>
                                                                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', marginTop: 1, lineHeight: 1.2, position: 'relative', zIndex: 1 }}>{wp.effectText}</div>
                                                            </>
                                                        )}
                                                        {wp.workers.length > 0 && (
                                                            <div style={{ marginTop: 2, display: 'flex', gap: 1, position: 'relative', zIndex: 1 }}>
                                                                {wp.workers.map((w, i) => renderWorkerChip(w, i))}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            });
                                        })()}
                                    </div>

                                    {/* ラウンド追加エリア: 通常の職場カード表示 + フローティング移動要素 */}
                                    {(() => {
                                        const roundAdded = fixedWorkplaces.filter(wp => wp.addedAtRound > 0);
                                        if (roundAdded.length === 0) return null;
                                        const row1 = roundAdded.filter(wp => wp.addedAtRound >= 2 && wp.addedAtRound <= 5)
                                            .sort((a, b) => a.addedAtRound - b.addedAtRound);
                                        const row2 = roundAdded.filter(wp => wp.addedAtRound >= 6)
                                            .sort((a, b) => a.addedAtRound - b.addedAtRound);
                                        const maxCols = Math.max(row1.length, row2.length, 1);

                                        // インラインレンダー関数（コンポーネントではない）でDOM安定性を保証
                                        // ※レンダー内でコンポーネントを定義するとstate変更でDOMが再作成されポインタイベントが失われる
                                        const renderWorkplaceCard = (wp: typeof roundAdded[0], ok: boolean) => {
                                            const hideForRoundAnimation = !!(
                                                roundCardAnim
                                                && wp.addedAtRound === roundCardAnim.round
                                                && roundCardAnim.targetRect
                                            );
                                            return (
                                                <div
                                                    key={wp.id}
                                                    ref={(el) => { roundWorkplaceRefs.current[wp.addedAtRound] = el; }}
                                                    data-workplace-id={wp.id}
                                                    data-new-workplace={newWorkplaceIds.has(wp.id) ? 'true' : undefined}
                                                    data-round-enter={isLandscapePhone && wp.addedAtRound === phoneRoundAnnounce || undefined}
                                                    onClick={() => handleWorkplaceTap(wp.id)}
                                                    onPointerDown={(e) => {
                                                        if (workerDragRender) return;
                                                        if (isLandscapePhone) beginTouchTrack(e, liftCard({ kind: 'workplace', wpId: wp.id }));
                                                        else startWorkplacePreview(wp, 2200 + wp.addedAtRound);
                                                    }}
                                                    onPointerMove={isLandscapePhone ? moveTouchTrack : undefined}
                                                    onPointerUp={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                                    onPointerCancel={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                                    onPointerLeave={() => { endTouchTrack(); if (!workerDragRender) endPreview(); endHoverPreview(); }}
                                                    onPointerEnter={(e) => { startHoverWorkplacePreview(wp, 2200 + wp.addedAtRound, e); }}
                                                    className={`workplace-card ${ok && !hideForRoundAnimation ? 'workplace-available' : 'game-card-disabled'} ${workerDragRender?.hoveredUid === wp.id ? 'worker-drag-hover' : ''}`}
                                                    style={{ ...(hideForRoundAnimation ? { opacity: 0 } : {}), position: 'relative', overflow: 'hidden' }}>
                                                    <WorkplaceBgImage wpId={wp.id} />
                                                    {renderPhoneWorkplaceDetails(wp)}
                                                    {!paperTheme && !isLandscapePhone && (
                                                        <>
                                                            <div style={{ fontWeight: 700, fontSize: 'var(--fs-md)', color: ok ? 'var(--teal)' : 'var(--text-dim)', position: 'relative', zIndex: 1 }}>{wp.name}</div>
                                                            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', marginTop: 1, lineHeight: 1.2, position: 'relative', zIndex: 1 }}>{wp.effectText}</div>
                                                            {wp.multipleAllowed && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--purple)', position: 'relative', zIndex: 1 }}>∞ 複数可</div>}
                                                        </>
                                                    )}
                                                    {wp.workers.length > 0 && (
                                                        <div style={{ marginTop: 2, display: 'flex', gap: 1, flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
                                                            {wp.workers.map((w, i) => renderWorkerChip(w, i))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        };

                                        return (
                                            <>
                                                <div className="round-workplaces-grid" style={{ gridTemplateColumns: `repeat(${maxCols}, var(--workplace-card-w))` }}>
                                                    {Array.from({ length: maxCols }).map((_, col) => {
                                                        const wp = row1[col];
                                                        if (!wp) return <div key={`round-r1-${col}`} className="workplace-empty" />;
                                                        const ok = G.phase === 'work' && canInteract && canPlacePublicWorkplace(G, G.players[curPid], wp);
                                                        return renderWorkplaceCard(wp, ok);
                                                    })}
                                                    {Array.from({ length: maxCols }).map((_, col) => {
                                                        const wp = row2[col];
                                                        if (!wp) return <div key={`round-r2-${col}`} className="workplace-empty" />;
                                                        const ok = G.phase === 'work' && canInteract && canPlacePublicWorkplace(G, G.players[curPid], wp);
                                                        return renderWorkplaceCard(wp, ok);
                                                    })}
                                                </div>
                                                {/* フローティング移動要素: フリップ後のカードがデッキ位置→職場位置へ移動 */}
                                                {roundCardAnim && (roundCardAnim.phase === 'move' || roundCardAnim.phase === 'settled') && roundCardAnim.deckRect && (() => {
                                                    const wpName = getRoundWorkplaceName(roundCardAnim.round);
                                                    const dr = roundCardAnim.deckRect;
                                                    const tr = roundCardAnim.targetRect;
                                                    const isSettled = roundCardAnim.phase === 'settled';
                                                    return (
                                                        <div className="workplace-card" style={{
                                                            position: 'fixed',
                                                            left: isSettled && tr ? tr.left : dr.left,
                                                            top: isSettled && tr ? tr.top : dr.top,
                                                            width: isSettled && tr ? tr.width : dr.width,
                                                            height: isSettled && tr ? tr.height : dr.height,
                                                            zIndex: 200,
                                                            transition: isSettled ? 'left 0.6s cubic-bezier(0.4, 0, 0.2, 1), top 0.6s cubic-bezier(0.4, 0, 0.2, 1), width 0.6s ease, height 0.6s ease' : 'none',
                                                            pointerEvents: 'none',
                                                            overflow: 'hidden',
                                                        }}>
                                                            <WorkplaceBgImage wpId={getRoundWorkplaceId(roundCardAnim.round)} />
                                                            {!paperTheme && (
                                                                <>
                                                                    <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', position: 'relative', zIndex: 1 }}>新職場</div>
                                                                    <div style={{ fontSize: 'var(--fs-lg)', fontWeight: 700, color: 'var(--teal)', position: 'relative', zIndex: 1 }}>{wpName || '—'}</div>
                                                                    <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', position: 'relative', zIndex: 1 }}>R{roundCardAnim.round}</div>
                                                                </>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </>
                                        );
                                    })()}
                                </div>

                                {/* 売却建物 */}
                                {soldWorkplaces.length > 0 && (
                                    <div style={{ position: 'relative', zIndex: 3 }}>
                                        <div className="workplaces-row-label sold-buildings-label" style={{ color: 'var(--green)' }}>
                                            <IconHouse size={"calc(var(--fs) * 0.89)"} color="var(--green)" /> 売却建物
                                        </div>
                                        <div className="sold-buildings-area" ref={soldBuildingsRef}>
                                            <div className="sold-buildings-grid">
                                                {soldWorkplaces.map(wp => {
                                                    const ok = G.phase === 'work' && canInteract && canPlacePublicWorkplace(G, G.players[curPid], wp);
                                                    const def = wp.fromBuildingDefId ? getCardDef(wp.fromBuildingDefId) : null;
                                                    return (
                                                        <div key={wp.id}
                                                            data-workplace-id={wp.id}
                                                            data-sold-workplace="true"
                                                            data-new-workplace={newWorkplaceIds.has(wp.id) ? 'true' : undefined}
                                                            onClick={() => handleWorkplaceTap(wp.id)}
                                                            onPointerDown={(e) => {
                                                                if (workerDragRender) return;
                                                                if (isLandscapePhone) beginTouchTrack(e, liftCard({ kind: 'workplace', wpId: wp.id }));
                                                                else startWorkplacePreview(wp, 2300 + soldWorkplaces.indexOf(wp));
                                                            }}
                                                            onPointerMove={isLandscapePhone ? moveTouchTrack : undefined}
                                                            onPointerUp={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                                            onPointerCancel={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                                            onPointerLeave={() => { endTouchTrack(); if (!workerDragRender) endPreview(); endHoverPreview(); }}
                                                            onPointerEnter={(e) => { startHoverWorkplacePreview(wp, 2300 + soldWorkplaces.indexOf(wp), e); }}
                                                            className={`hand-card building-card-in-field ${ok ? 'hand-card-playable' : ''} ${!ok && wp.workers.length > 0 ? 'building-placed' : ''} ${workerDragRender?.hoveredUid === wp.id ? 'worker-drag-hover' : ''}`}
                                                            style={{
                                                                borderColor: ok ? 'var(--teal-40)' : 'var(--teal-15)',
                                                            }}>
                                                            {(() => {
                                                                const soldCard = getSoldWorkplaceDisplayCard(wp);
                                                                const hasSoldPaperFace = paperTheme && Boolean(soldCard && getThemedCardImagePathForCard(soldCard));
                                                                return (
                                                                    <>
                                                                        {soldCard ? <CardBgImage card={soldCard} /> : null}
                                                                        {renderPhoneWorkplaceDetails(wp)}
                                                                        {!hasSoldPaperFace && (
                                                                            <>
                                                                                <div style={{ fontWeight: 700, fontSize: 'var(--fs-base)', lineHeight: 1.2, color: ok ? 'var(--text-primary)' : 'var(--text-dim)', position: 'relative', zIndex: 1 }}>
                                                                                    {wp.name}
                                                                                </div>
                                                                                {def && (
                                                                                    <>
                                                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, position: 'relative', zIndex: 1 }}>
                                                                                            <span style={{ fontSize: 'var(--fs-md)', color: 'var(--text-dim)', fontWeight: 600 }}>C{def.cost}</span>
                                                                                            <span style={{ fontSize: 'var(--fs-md)', color: 'var(--gold-dim)', fontWeight: 600 }}>{def.vp}VP</span>
                                                                                        </div>
                                                                                        <TagBadges defId={wp.fromBuildingDefId!} compact={isMobileTouchUi} />
                                                                                        {def.effectText && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-dim)', marginTop: 'auto', lineHeight: 1.2, position: 'relative', zIndex: 1 }}>{def.effectText}</div>}
                                                                                    </>
                                                                                )}
                                                                                {!def && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', marginTop: 1, lineHeight: 1.2, position: 'relative', zIndex: 1 }}>{wp.effectText}</div>}
                                                                            </>
                                                                        )}
                                                                    </>
                                                                );
                                                            })()}
                                                            {wp.workers.length > 0 && (
                                                                <div style={{ marginTop: 2, display: 'flex', gap: 1, position: 'relative', zIndex: 1 }}>
                                                                    {wp.workers.map((w, i) => renderWorkerChip(w, i))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                                {isLandscapePhone && assist.enabled && <AssistHintBar assist={assist} />}
                                {isLandscapePhone && mecenatAssist.enabled && <MecenatHintBar assist={mecenatAssist} />}
                            </div>
                            {/* /public-cards-area */}
                        </div>
                    </div>
                </div >

                {/* ====== 下段: 自分の場 ====== */}
                < div className="area-my-field" data-player-id={myPid} style={mobileMyFieldStyle} >
                    {/* 左: ワーカーコマ + 手札 */}
                    < div className="my-hand-section" ref={handAreaRef} >
                        {isLandscapePhone && (
                            <span className="ph-hand-count-pill" aria-label={`手札 ${myPlayer.hand.length}/${myPlayer.maxHandSize}`}>
                                {myPlayer.hand.length}/{myPlayer.maxHandSize}
                            </span>
                        )}
                        {/* ワーカーコマ */}
                        {!isLandscapePhone && <div className="worker-tokens" >
                            {/* ワーカーの使用済み状態はドローアニメーション凍結の影響を受けないよう、
                                常にrawG（最新ステート）を参照する */}
                            {(() => {
                                const realMyPlayer = rawG.players[myPid];
                                return Array.from({ length: realMyPlayer.workers }).map((_, i) => {
                                    const isAvailable = i < realMyPlayer.availableWorkers;
                                    const canDrag = isAvailable && rawG.phase === 'work' && canInteract && curPid === myPid;
                                    return (
                                        <img key={i}
                                            src={getMeepleSrc(parseInt(myPid))}
                                            className={`worker-token ${!isAvailable ? 'used' : ''} ${canDrag ? 'draggable worker-available-pulse' : ''} ${workerDragRender?.workerIndex === i ? 'dragging' : ''}`}
                                            onPointerDown={(e) => {
                                                if (!canDrag) return;
                                                e.preventDefault();
                                                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                                workerDragRef.current = { x: e.clientX, y: e.clientY, hoveredUid: null, workerIndex: i, width: rect.width, height: rect.height };
                                                setWorkerDragRender({ ...workerDragRef.current });
                                            }}
                                            alt="worker"
                                        />
                                    );
                                });
                            })()}
                        </div >}

                        {canInteract && G.phase === 'choice_village' && (
                            <div className="inline-info-bar" role="group" aria-label="農村">
                                <PhoneActionPrompt title="農村" hint="どちらかを選びます" />
                                <button type="button" className="btn-primary" onClick={() => {
                                    prepareDrawDetection();
                                    moves.selectVillageOption('draw_consumable');
                                }}>消費財を2枚引く</button>
                                <button type="button" className="btn-ghost" disabled={myPlayer.hand.filter(isConsumable).length < 2}
                                    onClick={() => {
                                        prepareDrawDetection(2);
                                        moves.selectVillageOption('draw_building');
                                    }}>消費財2枚 → 建物3枚</button>
                            </div>
                        )}
                        {canInteract && needsCleanup && (
                            <div className="inline-info-bar" style={{ borderColor: 'var(--red)' }}>
                                {isLandscapePhone ? (
                                    <PhoneActionPrompt title="手札の整理"
                                        hint={cleanupPlayerState!.selectedIndices.length === cleanupPlayerState!.excessCount
                                            ? '選んだカードを捨てます'
                                            : '上限を超えた分だけ手札から選択'}
                                        progress={`${cleanupPlayerState!.selectedIndices.length}/${cleanupPlayerState!.excessCount}枚`} />
                                ) : (
                                    <span style={{ fontSize: 'var(--fs-lg)', color: 'var(--text-secondary)' }}>
                                        <span style={{ color: 'var(--red)', fontWeight: 700 }}>{cleanupPlayerState!.selectedIndices.length}/{cleanupPlayerState!.excessCount}</span>枚を選択
                                    </span>
                                )}
                                <button onClick={() => { soundManager.playSFX('click'); moves.confirmDiscard(); }}
                                    disabled={cleanupPlayerState!.selectedIndices.length !== cleanupPlayerState!.excessCount}
                                    className="btn-primary ne-action-confirm" style={{ fontSize: 'var(--fs-xl)', padding: '2px 8px', lineHeight: 1 }}>
                                    {isLandscapePhone ? '捨てる' : '✓'}
                                </button>
                            </div>
                        )}
                        {canInteract && isDiscardPhase && discardState && (
                            <div className="inline-info-bar" style={{ borderColor: 'var(--orange)' }}>
                                {isLandscapePhone ? (
                                    <PhoneActionPrompt title={discardState.reason}
                                        hint={canConfirmDiscard ? '選択済み。確定できます' : '捨てるカードを手札から選択'}
                                        progress={`${discardSelectionValue}/${discardState.count}${paysWithModernism ? 'コスト' : '枚'}`} />
                                ) : (
                                    <span style={{ fontSize: 'var(--fs-lg)', color: 'var(--text-secondary)' }}>
                                        <span style={{ color: 'var(--red)', fontWeight: 700 }}>{discardSelectionValue}/{discardState.count}</span>{paysWithModernism ? 'コスト' : '枚'}を選択
                                    </span>
                                )}
                                <button onClick={() => {
                                    soundManager.playSFX('click');
                                    const buildExtra = discardState.callbackAction === 'build_cost' ? 1 : 0;
                                    prepareDrawDetection(discardState.selectedIndices.length + buildExtra);
                                    moves.confirmDiscard();
                                }}
                                    disabled={!canConfirmDiscard}
                                    className="btn-primary ne-action-confirm" style={{ fontSize: 'var(--fs-xl)', padding: '2px 8px', lineHeight: 1 }}>
                                    {isLandscapePhone ? '確定' : '✓'}
                                </button>
                                {discardState.callbackAction !== 'info_leak_finish' && (
                                    <button onClick={() => { soundManager.playSFX('click'); moves.cancelAction(); }}
                                        className="btn-ghost" style={{ fontSize: 'var(--fs-xl)', padding: '2px 8px', lineHeight: 1 }}>
                                        {isLandscapePhone ? 'やめる' : '✕'}
                                    </button>
                                )}
                            </div>
                        )}

                        {/* 手札（直線配置・動的重なり） */}
                        <div className="hand-fan-container" ref={handFanContainerCallbackRef}>
                            {(() => {
                                const showHand = !isOnline || myPid === playerID;
                                if (!showHand) return (
                                    <div className="hand-fan">
                                        <div style={{ fontSize: 'var(--fs-base)', color: 'var(--text-dim)' }}>手札 {myPlayer.hand.length}枚</div>
                                    </div>
                                );
                                // ドローアニメーション中はrawG（リアル）の手札を使用
                                // frozenGの手札はドロー前のカウントなのでdrawAnimSlotsとの整合性が取れない
                                const visibleCards = myHandSource;
                                // ドロー1_下中は旧枚数のmarginで既存カードの位置をキープ
                                // ドロー2_上開始時(drawAnimSlots=0)に新枚数のmarginに切替→CSSトランジションで滑らかに移動
                                const overlapForNew = myHandLayout.overlapMargin;
                                // ドローアニメーション中は常に新枚数のmarginを使用
                                // Phase1でmargin/paddingを事前シフト→Phase2で新カードが最終横位置にそのまま登場
                                const overlapMargin = overlapForNew;

                                // --- paddingLeft 計算: 常に新枚数(visibleCards.length)ベースで中央揃え ---
                                // ドロー時は追加後の枚数で先行計算→既存カードが滑らかに左へ寄る
                                const paddingLeft = isLandscapePhone ? undefined : myHandLayout.paddingLeft;

                                // スマホ横向き：手札は重ねて扇形。入る幅に合わせて重なりを深くする（左上のコストは必ず見える幅を残す）
                                // 中段（公共職場）の高さが固定なので、手札の高さもラウンドを通して一定かつ見切れないサイズに収める
                                const phoneHandH = Math.max(88, Math.min(isPortraitPhone ? 156 : 134, containerSize.h - 4));
                                const phoneHandW = Math.round(phoneHandH * 57 / 88);
                                const phoneStep = visibleCards.length <= 1 ? phoneHandW
                                    : Math.max(24, Math.min(phoneHandW + 2, (containerSize.w - phoneHandW - 4) / (visibleCards.length - 1)));
                                const phoneCardStyle = (ci: number): React.CSSProperties => isLandscapePhone ? ({
                                    marginLeft: ci === 0 ? 0 : phoneStep - phoneHandW,
                                    ['--d' as string]: Math.max(-4, Math.min(4, ci - (visibleCards.length - 1) / 2)),
                                } as React.CSSProperties) : {};
                                return (
                                    <div className={`hand-fan${isLandscapePhone && phoneHandW + phoneStep * Math.max(0, visibleCards.length - 1) > containerSize.w ? ' ph-hand-overflow' : ''}`} style={{
                                        ...(isLandscapePhone ? ({ ['--ph-hand-h' as string]: `${phoneHandH}px` } as React.CSSProperties) : {}),
                                        paddingLeft,
                                        transition: drawAnimRef.current ? 'padding-left 0.4s cubic-bezier(0.4, 0, 0.2, 1)' : 'none'
                                    }}>
                                        {visibleCards.map((c, ci) => {
                                            // ドロー中: 末尾N枚を画面外に配置（ドロー2_上アニメーション用）
                                            const isDrawingCard = drawAnimSlots > 0 && ci >= visibleCards.length - drawAnimSlots;
                                            // ドロー2_上: 新カードのスタガーディレイ計算
                                            // lastMoveRef.handCountが旧カード数 → ci >= 旧カード数 のカードが新カード
                                            const oldCardCount = lastMoveRef.current?.handCount ?? visibleCards.length;
                                            const isNewCard = ci >= oldCardCount;
                                            const newCardStagger = (drawAnimSlots === 0 && drawAnimRef.current && isNewCard)
                                                ? (ci - oldCardCount) * 0.1
                                                : 0;
                                            const drawStyle = isDrawingCard
                                                ? { transform: 'translateY(300%)', transition: 'none' as const, opacity: 0, position: 'absolute' as const, pointerEvents: 'none' as const }
                                                : drawAnimSlots === 0 && drawAnimRef.current && isNewCard
                                                    ? { transform: 'translateY(0)', transition: `transform 0.4s cubic-bezier(0.4, 0, 0.2, 1) ${newCardStagger}s, opacity 0.15s ease ${newCardStagger}s`, opacity: 1 }
                                                    : drawAnimRef.current && !isNewCard && !isDrawingCard
                                                        ? { transition: 'margin-left 0.4s cubic-bezier(0.4, 0, 0.2, 1)' }
                                                        : {};

                                            if (isHidden(c)) {
                                                return (
                                                    <div key={`hidden-${ci}`} className="hand-card hand-card-hidden"
                                                        style={{ marginLeft: !isLandscapePhone && ci > 0 ? overlapMargin : 0, zIndex: ci + 1, ...(isMobileTouchUi && !isLandscapePhone ? { height: 'var(--mobile-self-card-height)' } : {}), ...phoneCardStyle(ci), ...drawStyle }}>
                                                        <div style={{ fontWeight: 700, fontSize: 'var(--fs-3xl)', color: 'var(--text-dim)', textAlign: 'center', marginTop: 'auto', marginBottom: 'auto' }}>🂠</div>
                                                    </div>
                                                );
                                            }
                                            const isCons = isConsumable(c);
                                            const def = isCons ? null : getCardDef(c.defId);
                                            // クリック判定: 建設 / 精算 / 捨て札選択
                                            let canClick = false;
                                            let isSelected = false;
                                            let isExcluded = false;
                                            let clickAction: (() => void) | null = null;
                                            // ワーカードラッグ中に大工系職場にホバー → 建設可能カードをプレビュー強調
                                            let isDragBuildHighlight = false;

                                            if (canInteract && isDualConstructionPhase && !isCons && def) {
                                                isSelected = dualSelectedCardIndices.includes(ci);
                                                if (isSelected) {
                                                    canClick = true;
                                                } else if (dualSelectedCardIndices.length >= 2) {
                                                    canClick = false;
                                                } else if (isEarthConstruction) {
                                                    if (dualSelectedCardIndices.length === 1) {
                                                        const totalCost = getMecenatEarthConstructionTotalCost(myPlayer, dualSelectedCardIndices[0], ci);
                                                        canClick = (myPlayer.hand.length - 2) >= totalCost;
                                                    } else {
                                                        canClick = myPlayer.hand.some((other, oi) =>
                                                            oi !== ci && !isConsumable(other)
                                                            && (myPlayer.hand.length - 2) >= getMecenatEarthConstructionTotalCost(myPlayer, ci, oi)
                                                        );
                                                    }
                                                } else if (dualFirstSelectedCost !== null) {
                                                    canClick = def.cost === dualFirstSelectedCost;
                                                } else {
                                                    canClick = dualSelectableCosts.has(def.cost);
                                                }
                                                clickAction = () => moves.toggleDualCard(ci);
                                            } else if (canInteract && isBuildPhase && !isCons && def) {
                                                const bs = G.buildState!;
                                                if (bs.action === 'pioneer') {
                                                    canClick = def.tags.includes('farm');
                                                    isSelected = buildSelectedCardIndex === ci;
                                                } else if (bs.action === 'mc_architecture_firm') {
                                                    const cost = getConstructionCost(myPlayer, c.defId, 0);
                                                    canClick = def.unsellable && (myPlayer.hand.length - 1 >= cost);
                                                } else if (bs.action === 'mc_prefab_builder') {
                                                    canClick = def.vp <= 10;
                                                } else {
                                                    const cost = getConstructionCost(myPlayer, c.defId, bs.costReduction);
                                                    const paymentValue = bs.action === 'gl_modernism_construction'
                                                        ? myPlayer.hand.reduce((sum, other) => sum + (other.uid === c.uid ? 0 : isConsumable(other) ? 2 : 1), 0)
                                                        : myPlayer.hand.length - 1;
                                                    canClick = paymentValue >= cost;
                                                }
                                                clickAction = () => { prepareDrawDetection(); moves.selectBuildCard(ci); };
                                            } else if (canInteract && needsCleanup) {
                                                // 精算: 手札から捨てるカードを選択
                                                isSelected = cleanupPlayerState!.selectedIndices.includes(ci);
                                                canClick = !isLandscapePhone || isSelected || cleanupPlayerState!.selectedIndices.length < cleanupPlayerState!.excessCount;
                                                clickAction = () => moves.toggleDiscard(ci);
                                            } else if (canInteract && isDiscardPhase) {
                                                // 捨て札選択: 建設コスト支払い等
                                                const ds = rawG.discardState!;
                                                const excludeUids = new Set<string>();
                                                if (ds.excludeCardUid) excludeUids.add(ds.excludeCardUid);
                                                if (ds.excludeCardUids) ds.excludeCardUids.forEach(u => excludeUids.add(u));
                                                if (ds.callbackAction === 'dual_build_cost' && ds.callbackData.buildCardUid2) {
                                                    excludeUids.add(ds.callbackData.buildCardUid2 as string);
                                                }
                                                isExcluded = excludeUids.has(c.uid);
                                                isSelected = ds.selectedIndices.includes(ci);
                                                canClick = !isExcluded && (!isLandscapePhone || isSelected || !canConfirmDiscard);
                                                clickAction = () => moves.toggleDiscard(ci);
                                            }

                                            // ワーカードラッグ中に大工系職場にホバー → 建設可能カードを強調
                                            if (!canClick && !isCons && def && workerDragRender?.hoveredUid?.startsWith('carpenter')) {
                                                const carpenterCostReduction = 0; // 大工のコスト軽減は0
                                                const cost = getConstructionCost(myPlayer, c.defId, carpenterCostReduction);
                                                isDragBuildHighlight = myPlayer.hand.length - 1 >= cost;
                                            }

                                            const selectedStyle = isSelected
                                                ? { transform: isLandscapePhone ? 'translateY(-4px)' : 'translateY(-10px)' }
                                                : isExcluded
                                                    ? { borderColor: 'var(--gold-40)', opacity: 0.6 }
                                                    : {};
                                            const selectedLabel = isSelected
                                                ? ((isBuildPhase || isDualConstructionPhase) ? '✓ 建設候補' : '✓ 捨てる')
                                                : null;

                                            return (
                                                <div key={c.uid} data-hand-uid={c.uid}
                                                    onClick={() => {
                                                        if (shouldSuppressClick()) return;
                                                        if (canClick && clickAction && !previewData) {
                                                            soundManager.playSFX('click');
                                                            triggerHaptic('select');
                                                            clickAction();
                                                            return;
                                                        }
                                                        if (isLandscapePhone) {
                                                            soundManager.playSFX('click');
                                                            setPhoneSheet({ kind: 'card', card: getDisplayCardRef(c) });
                                                        }
                                                    }}
                                                    onPointerDown={(e) => {
                                                        if (isLandscapePhone) beginTouchTrack(e, liftCard({ kind: 'card', card: getDisplayCardRef(c) }));
                                                        else if (!isCons) startCardPreview(c, ci, 'above-hand');
                                                    }}
                                                    onPointerMove={isLandscapePhone ? moveTouchTrack : undefined}
                                                    onPointerUp={() => { endTouchTrack(); endPreview(); }}
                                                    onPointerCancel={() => { endTouchTrack(); endPreview(); }}
                                                    onPointerLeave={() => { endTouchTrack(); endPreview(); endHoverPreview(); }}
                                                    onPointerEnter={(e) => { if (!isCons) startHoverCardPreviewWithMode(c, ci, e, 'above-hand'); }}
                                                    data-selected={isSelected || undefined}
                                                    className={`hand-card ${isCons ? 'hand-card-consumable' : ''} ${canClick || isDragBuildHighlight ? 'hand-card-playable' : ''} ${workerDragRender?.hoveredUid?.startsWith('carpenter') && !isDragBuildHighlight && !isCons ? 'hand-card-drag-dimmed' : ''} ${pressingCardIdxRef.current === ci ? 'hand-card-pressing' : ''}`}
                                                    style={{ marginLeft: !isLandscapePhone && ci > 0 ? overlapMargin : 0, zIndex: isLandscapePhone && isSelected ? 40 : ci + 1, ...(isMobileTouchUi && !isLandscapePhone ? { height: 'var(--mobile-self-card-height)' } : {}), ...phoneCardStyle(ci), ...drawStyle, ...(isLandscapePhone ? (isExcluded ? { opacity: 0.6 } : {}) : selectedStyle) }}>
                                                    <CardBgImage card={getDisplayCardRef(c)} />
                                                    {!(paperTheme && getThemedCardImagePathForCard(getDisplayCardRef(c))) && (
                                                        <>
                                                            <div style={{ fontWeight: 700, fontSize: 'var(--fs-base)', lineHeight: 1.2, color: isCons ? 'var(--text-secondary)' : 'var(--text-primary)', position: 'relative', zIndex: 1 }}>
                                                                {cName(c.defId)}
                                                            </div>
                                                            {def && (
                                                                <>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, position: 'relative', zIndex: 1, opacity: 1 }}>
                                                                        <span style={{ fontSize: 'var(--fs-md)', color: 'var(--text-dim)', fontWeight: 600 }}>
                                                                            C{isBuildPhase ? getConstructionCost(myPlayer, c.defId, G.buildState!.costReduction) : def.cost}
                                                                        </span>
                                                                        <span style={{ fontSize: 'var(--fs-md)', color: 'var(--gold-dim)', fontWeight: 600 }}>{def.vp}VP</span>
                                                                    </div>
                                                                    <div style={{ opacity: 1 }}><TagBadges defId={c.defId} compact={isMobileTouchUi} /></div>
                                                                    {def.effectText && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-dim)', marginTop: 'auto', lineHeight: 1.2, position: 'relative', zIndex: 1, opacity: 1 }}>{def.effectText}</div>}
                                                                </>
                                                            )}
                                                            {isCons && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-dim)', marginTop: 2, position: 'relative', zIndex: 1 }}>消費財</div>}
                                                        </>
                                                    )}
                                                    {selectedLabel && <div style={{ color: 'var(--red)', fontSize: 'var(--fs-md)', fontWeight: 700, position: 'relative', zIndex: 1 }}>{selectedLabel}</div>}
                                                    {isExcluded && <div style={{ color: 'var(--gold)', fontSize: 'var(--fs-sm)', position: 'relative', zIndex: 1 }}>建設対象</div>}
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })()}
                            {!isLandscapePhone && myPlayer.hand.length > 10 && (
                                <div style={{ position: 'absolute', right: -8, bottom: 40, fontSize: 'var(--fs-md)', color: 'var(--gold-dim)', writingMode: 'vertical-rl' }}>
                                    +{myPlayer.hand.length - 10}枚 →
                                </div>
                            )}
                        </div>
                    </div >

                    {/* 中: 自分の建物 */}
                    < div className="my-buildings-section" >
                        {isLandscapePhone && myPlayer.buildings.length >= 8 && <button type="button" className="ph-building-list-button"
                            aria-label={`自分の建物 ${myPlayer.buildings.length}枚の一覧`}
                            onClick={() => setShowPhoneBuildings(true)}>一覧</button>}
                        {/* ② 給料日インフォバー: 建物エリアの上 */}
                        {
                            canInteract && needsPaydaySelling && (() => {
                                const ps = G.paydayState!;
                                const p = G.players[concurrentSettlement ? myPid : String(ps.currentPlayerIndex)];
                                const pps = paydayPlayerState!;
                                const { sellTotal, shortfall, excessive: isExcessive, canConfirm } = getPaydaySale(p, pps);
                                const unpaidHint = `未払い ${shortfall}枚（終了時に最大−${shortfall * 3}点）`;
                                return (
                                    <div className="buildings-info-bar" style={{ borderColor: 'var(--red)' }}>
                                        {isLandscapePhone ? (
                                            <PhoneActionPrompt title="給料日"
                                                hint={isExcessive ? '選びすぎです。売却する建物を減らしてください'
                                                    : shortfall === 0 ? `所持 $${p.money} ＋ 売却 $${sellTotal}`
                                                    : canConfirm ? `不足 $${shortfall} · ${unpaidHint}`
                                                    : `建物を選んで売却 · あと $${shortfall}`}
                                                progress={`賃金 $${pps.totalWage}`} />
                                        ) : (
                                            <>
                                                <span style={{ fontSize: 'var(--fs-lg)', color: 'var(--text-secondary)' }}>
                                                    給料日 — 賃金<b style={{ color: 'var(--red)' }}>${pps.totalWage}</b> 所持<b style={{ color: 'var(--gold-light)' }}>${p.money}</b>+売却<b style={{ color: 'var(--green)' }}>${sellTotal}</b>
                                                </span>
                                                {isExcessive && <span style={{ color: 'var(--red)' }}>売りすぎです</span>}
                                                {canConfirm && shortfall > 0 && <span>{unpaidHint}</span>}
                                            </>
                                        )}
                                        <button onClick={() => { soundManager.playSFX('click'); moves.confirmPaydaySell(); }}
                                            disabled={!canConfirm}
                                            className="btn-primary ne-action-confirm" style={{ fontSize: 'var(--fs-base)', padding: '2px 8px' }}>
                                            {canConfirm && shortfall > 0 ? '未払いで確定' : '支払い確定'}
                                        </button>
                                    </div>
                                );
                            })()
                        }
                        {/* payday: 売却不要の待機表示 */}
                        {
                            canInteract && isPaydayPhase && paydayPlayerState && paydayPlayerState.step === 'payday' && !needsPaydaySelling && !paydayPlayerState.confirmed && (
                                <div className="buildings-info-bar" style={{ borderColor: 'var(--gold)' }}>
                                    {isLandscapePhone ? (
                                        <PhoneActionPrompt title="給料日" hint="賃金は自動で支払い済みです" />
                                    ) : (
                                        <span style={{ fontSize: 'var(--fs-lg)', color: 'var(--text-secondary)' }}>給料日 — 賃金は自動で支払い済み</span>
                                    )}
                                    <button onClick={() => { soundManager.playSFX('click'); moves.confirmPayday(); }}
                                        className="btn-primary ne-action-confirm" style={{ fontSize: 'var(--fs-base)', padding: '2px 8px' }}>
                                        {isLandscapePhone ? '確定' : '✓'}
                                    </button>
                                </div>
                            )
                        }
                        {/* ⑤ 建設案内インフォバー: 建物エリアの上 */}
                        {
                            canInteract && isBuildPhase && (
                                <div className="buildings-info-bar" style={{ borderColor: 'var(--gold)' }}>
                                    {isLandscapePhone ? (
                                        <PhoneActionPrompt title="建設" hint={isPioneerBuild
                                            ? '手札から農場を1枚選択'
                                            : '手札から建設するカードを選択'} />
                                    ) : (
                                        <span style={{ fontSize: 'var(--fs-lg)', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                            <IconHammer size={"calc(var(--fs) * 1.11)"} />
                                            {isPioneerBuild
                                                ? `農場カードを1枚選択して確定 (${buildSelectedCardIndex !== null ? 1 : 0}/1)`
                                                : '建設するカードを選択'}
                                        </span>
                                    )}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        {isPioneerBuild && (
                                            <button
                                                onClick={() => { soundManager.playSFX('click'); moves.confirmBuildSelection(); }}
                                                disabled={!buildCanConfirm}
                                                className="btn-primary ne-action-confirm"
                                                style={{ fontSize: 'var(--fs-base)', padding: '2px 8px' }}
                                            >
                                                確定
                                            </button>
                                        )}
                                        <button onClick={() => { soundManager.playSFX('click'); moves.cancelAction(); }}
                                            className="btn-ghost" style={{ fontSize: 'var(--fs-base)', padding: '2px 8px' }}>
                                            やめる
                                        </button>
                                    </div>
                                </div>
                            )
                        }
                        {
                            canInteract && isDualConstructionPhase && (
                                <div className="buildings-info-bar" style={{ borderColor: 'var(--gold)' }}>
                                    {isLandscapePhone ? (
                                        <PhoneActionPrompt
                                            title={G.buildState?.action === 'tk_marunouchi' ? '丸の内オフィス' : isEarthConstruction ? '地球建設' : '二胡市建設'}
                                            hint={isEarthConstruction ? '建物を2枚選択（合計コスト支払い）' : '同じコストの建物を手札から選択'}
                                            progress={`${dualSelectedCardIndices.length}/2枚`} />
                                    ) : (
                                        <span style={{ fontSize: 'var(--fs-lg)', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                            <IconHammer size={"calc(var(--fs) * 1.11)"} />
                                            {isEarthConstruction
                                                ? `${G.buildState?.action === 'tk_marunouchi' ? '丸の内オフィス' : '地球建設'}: 建物を2枚選択して確定 (${dualSelectedCardIndices.length}/2)`
                                                : `同じコストの建物を2枚選択して確定 (${dualSelectedCardIndices.length}/2)`}
                                        </span>
                                    )}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <button
                                            onClick={() => { soundManager.playSFX('click'); moves.confirmDualConstruction(); }}
                                            disabled={!dualCanConfirm}
                                            className="btn-primary ne-action-confirm"
                                            style={{ fontSize: 'var(--fs-base)', padding: '2px 8px' }}
                                        >
                                            確定
                                        </button>
                                        <button onClick={() => { soundManager.playSFX('click'); moves.cancelAction(); }}
                                            className="btn-ghost" style={{ fontSize: 'var(--fs-base)', padding: '2px 8px' }}>
                                            やめる
                                        </button>
                                    </div>
                                </div>
                            )
                        }

                        <div className="my-buildings-scroll" style={isLandscapePhone ? ({
                            // 自分の建物：3枚までは並べ、それ以上は左上の絵とコストが見える幅で重ねる
                            ['--ph-bstep' as string]: `${myPlayer.buildings.length <= 4 ? 56 : Math.max(36, (232 - 52) / (myPlayer.buildings.length - 1))}px`,
                        } as React.CSSProperties) : undefined}>
                            {myPlayer.buildings.map((b, bi) => {
                                const def = getCardDef(b.card.defId);
                                const canActivate = curPid === myPid && G.phase === 'work' && canInteract && canPlaceOwnedWorkplace(G, myPlayer, b);
                                // payday売却判定
                                const isPaydaySellable = canInteract && needsPaydaySelling && !def.unsellable;
                                const isPaydaySelected = canInteract && needsPaydaySelling && (paydayPlayerState?.selectedBuildingIndices ?? []).includes(bi);
                                const color = isPaydaySelected ? 'var(--red)'
                                    : (canActivate || isPaydaySellable) ? 'var(--teal-40)' : 'var(--teal-15)';
                                const boughtThisRound = Boolean((b as { boughtThisRound?: boolean }).boughtThisRound);
                                return (
                                    <div key={b.card.uid}
                                        data-building-uid={b.card.uid}
                                        data-worker-placement={canActivate || undefined}
                                        data-selected={isPaydaySelected || undefined}
                                        onClick={(e) => {
                                            if (shouldSuppressClick()) return;
                                            if (isPaydaySellable) {
                                                const pps2 = paydayPlayerState!;
                                                const alreadySelected = pps2.selectedBuildingIndices.includes(bi);
                                                if (!alreadySelected) {
                                                    const p2 = G.players[concurrentSettlement ? myPid : String(G.paydayState!.currentPlayerIndex)];
                                                    const currentSellTotal = pps2.selectedBuildingIndices.reduce((sum: number, si: number) => sum + getCardDef(p2.buildings[si].card.defId).vp, 0);
                                                    if (p2.money + currentSellTotal >= pps2.totalWage) return;
                                                }
                                                soundManager.playSFX('click');
                                                triggerHaptic('select');
                                                moves.togglePaydaySell(bi);
                                                return;
                                            }
                                            // Phase 3 (§12): 配置可能な建物はタップで即時配置、それ以外は詳細表示
                                            if (canActivate && featureFlags.CLICK_PLACE_WORKER && !workerDragRef.current && (!isLandscapePhone || instantPlace)) {
                                                const now = Date.now();
                                                if (now - lastPlaceLockRef.current < 160) return;
                                                lastPlaceLockRef.current = now;
                                                triggerHaptic('place');
                                                handlePlaceWorkerOnBuilding(b.card.uid, e);
                                                return;
                                            }
                                            if (isLandscapePhone) {
                                                soundManager.playSFX('click');
                                                setPhoneSheet({ kind: 'building', uid: b.card.uid });
                                            }
                                        }}
                                        onPointerDown={(e) => {
                                            if (workerDragRender) return;
                                            if (isLandscapePhone) beginTouchTrack(e, liftCard({ kind: 'building', uid: b.card.uid }));
                                            else startCardPreview(b.card, 1000 + bi);
                                        }}
                                        onPointerMove={isLandscapePhone ? moveTouchTrack : undefined}
                                        onPointerUp={() => { endTouchTrack(); if (!workerDragRender) endPreview(); }}
                                        onPointerCancel={() => { endTouchTrack(); if (!workerDragRender) { endPreview(); endHoverPreview(); } }}
                                        onPointerLeave={() => { endTouchTrack(); if (!workerDragRender) endPreview(); endHoverPreview(); }}
                                        onPointerEnter={(e) => { startHoverCardPreview(b.card, 1000 + bi, e); }}
                                        className={`hand-card building-card-in-field ${canActivate || isPaydaySellable ? 'hand-card-playable' : ''} ${b.workerPlaced && !isPaydayPhase ? 'building-placed' : ''} ${workerDragRender?.hoveredUid === b.card.uid && canActivate ? 'worker-drag-hover' : ''}`}
                                        style={{
                                            borderColor: color,
                                            ...(isMobileTouchUi && !isLandscapePhone ? { height: myHandLayout.cardH } : {}),
                                            ...(isPaydaySelected ? { boxShadow: '0 0 12px var(--red-30)' } : {}),
                                            ...(canInteract && needsPaydaySelling && def.unsellable ? { opacity: 0.5 } : {}),
                                        }}
                                        title={`${def.name} (${def.vp}VP) ${def.effectText}${boughtThisRound ? '（次のラウンドから使用できます）' : ''}`}>
                                        <CardBgImage card={getDisplayCardRef(b.card)} />
                                        {!(paperTheme && getThemedCardImagePathForCard(getDisplayCardRef(b.card))) && (
                                            <>
                                                <div style={{ fontWeight: 700, fontSize: 'var(--fs-base)', lineHeight: 1.2, color: b.workerPlaced ? 'var(--text-dim)' : 'var(--text-primary)', position: 'relative', zIndex: 1 }}>
                                                    {def.name}
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, position: 'relative', zIndex: 1 }}>
                                                    <span style={{ fontSize: 'var(--fs-md)', color: 'var(--text-dim)', fontWeight: 600 }}>C{def.cost}</span>
                                                    <span style={{ fontSize: 'var(--fs-md)', color: 'var(--gold-dim)', fontWeight: 600 }}>{def.vp}VP</span>
                                                </div>
                                                <TagBadges defId={b.card.defId} compact={isMobileTouchUi} />
                                                {def.effectText && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-dim)', marginTop: 'auto', lineHeight: 1.2, position: 'relative', zIndex: 1 }}>{def.effectText}</div>}
                                            </>
                                        )}
                                        {b.workerPlaced && (isLandscapePhone
                                            ? <span className="ph-on-card"><Meeple color={seatColor(myPid)} size={22} /></span>
                                            : <img src={getMeepleSrc(parseInt(myPid))} className="worker-on-building-icon" alt="配置済み" />)}
                                        {isPaydaySelected && <span className="payday-sale-amount">売却 +${def.vp}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    </div >

                    {/* 右: ステータス */}
                    < div className="my-status-panel" ref={myStatusPanelRef} >
                        <div className="my-status-badges" ref={myStatusBadgesRef}>
                            {!isLandscapePhone && <span className="stat-badge" style={{ fontSize: 'var(--fs-base)', padding: '2px 6px' }}>
                                <IconMoney size={"var(--fs)"} color="var(--gold-light)" /><b style={{ color: 'var(--gold-light)' }}>${myPlayer.money}</b>
                            </span>}
                            {!isLandscapePhone && (
                                <span className="stat-badge" style={{ fontSize: 'var(--fs-base)', padding: '2px 6px' }}>
                                    <IconDeck size={"var(--fs)"} color="var(--text-secondary)" /><b style={{ color: 'var(--text-secondary)' }}>{myPlayer.hand.length}/{myPlayer.maxHandSize}</b>
                                </span>
                            )}
                            {
                                hasVpTokens && myPlayer.vpTokens > 0 && (
                                    <span className="stat-badge" style={{ fontSize: 'var(--fs-base)', padding: '2px 6px' }}>
                                        <IconTrophy size={"var(--fs)"} color="var(--gold)" /><b style={{ color: 'var(--gold)' }}>{myPlayer.vpTokens}</b>
                                    </span>
                                )
                            }
                            {
                                (myPlayer.deferredConsumables ?? 0) > 0 && (
                                    <span className="stat-badge" style={{ fontSize: 'var(--fs-base)', padding: '2px 6px', borderColor: 'var(--gold-40)' }} title="醸造所の予約消費財（次ラウンド開始時に手札へ追加）">
                                        <b style={{ color: 'var(--gold-light)' }}>次R消費財+{myPlayer.deferredConsumables}</b>
                                    </span>
                                )
                            }
                            {(() => {
                                if (!isTokyoState(G)) return null;
                                const rawDiscount = (myPlayer as unknown as TokyoPlayerState).wageDiscountThisRound ?? 0;
                                const effectiveDiscount = Math.min(wage * myPlayer.workers, rawDiscount);
                                if (effectiveDiscount <= 0) return null;
                                return (
                                    <span className="stat-badge" style={{ fontSize: 'var(--fs-base)', padding: '2px 6px', borderColor: 'var(--teal-40)' }} title="渋谷スタートアップによるこのラウンドの賃金軽減">
                                        <b style={{ color: 'var(--green)' }}>賃金-${effectiveDiscount}</b>
                                    </span>
                                );
                            })()}
                            {
                                myPlayer.unpaidDebts > 0 && (
                                    <span className="stat-badge" style={{ fontSize: 'var(--fs-base)', padding: '2px 6px', borderColor: 'var(--red-30)' }}>
                                        <b style={{ color: 'var(--red)' }}>未払い {myPlayer.unpaidDebts}</b>
                                    </span>
                                )
                            }
                        </div>
                        {!isLandscapePhone && (
                            <RoundWorkplaceReference
                                currentRound={G.round}
                                version={G.version}
                                width={roundReferenceSize.width}
                                height={roundReferenceSize.height}
                            />
                        )}
                    </div >
                </div >
            </div >
            {activeInfoLeak && infoLeakKey && infoLeakKey !== dismissedInfoLeakKey && (
                <div
                    className="ne-info-leak-banner"
                    role="status"
                    aria-live="polite"
                    style={{
                        position: 'fixed',
                        top: 'calc(max(8px, env(safe-area-inset-top, 0px)) + 64px)',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 1120,
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px 10px',
                        width: 'min(378px, calc(100vw - 20px))',
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: 'rgba(18, 45, 51, 0.96)',
                        border: '1px solid rgba(226, 188, 107, 0.55)',
                        color: '#f6efe0',
                        fontSize: 13,
                        fontWeight: 700,
                        lineHeight: 1.35,
                        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
                    }}
                >
                    <span style={{ flex: '1 1 auto', minWidth: 140 }}>
                        {playerName(activeInfoLeak.playerId)}が手札を公開しました
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, marginLeft: 'auto' }}>
                        <button
                            type="button"
                            className="ne-dialog-btn ne-dialog-btn-primary"
                            style={{ minHeight: 32, padding: '0 10px', fontSize: 12, whiteSpace: 'nowrap' }}
                            onClick={() => {
                                soundManager.playSFX('click');
                                setInfoLeakInspectPid(activeInfoLeak.playerId);
                            }}
                        >
                            公開手札を見る
                        </button>
                        <button
                            type="button"
                            className="ne-dialog-btn"
                            style={{ minHeight: 32, padding: '0 8px', fontSize: 12, whiteSpace: 'nowrap' }}
                            onClick={() => {
                                soundManager.playSFX('click');
                                setDismissedInfoLeakKey(infoLeakKey);
                            }}
                        >
                            閉じる
                        </button>
                    </div>
                </div>
            )}
            {infoLeakInspectPid !== null && (() => {
                const remainingCards = getRevealedHandCards(infoLeakInspectPid);
                return (
                    <div
                        className="ne-dialog-backdrop ne-design-backdrop"
                        role="dialog"
                        aria-modal="true"
                        aria-label={`${playerName(infoLeakInspectPid)}の公開中の手札`}
                        onClick={() => setInfoLeakInspectPid(null)}
                    >
                        <section className="ne-dialog ne-design-dialog" onClick={e => e.stopPropagation()}>
                            <header className="ne-dialog-head">
                                <h2 className="ne-dialog-title">情報流出 — {playerName(infoLeakInspectPid)}の公開中の手札</h2>
                            </header>
                            <p className="ne-dialog-desc ne-design-desc">
                                このラウンド中に公開されたカードのうち、現在も手札に残っているカードです（その後引いたカードは非公開です）。
                            </p>
                            {remainingCards.length > 0 ? (
                                <div className="ne-design-cards">
                                    {remainingCards.map(c => {
                                        const isCons = isConsumable(c);
                                        const def = isCons ? null : getCardDef(c.defId);
                                        return (
                                            <button
                                                key={c.uid}
                                                type="button"
                                                className={`ne-design-card${paperTheme ? ' is-paper' : ''}`}
                                                onClick={() => {
                                                    if (isLandscapePhone) {
                                                        setInfoLeakInspectPid(null);
                                                        setPhoneSheet({ kind: 'card', card: getDisplayCardRef(c) });
                                                    }
                                                }}
                                            >
                                                <CardBgImage card={getDisplayCardRef(c)} />
                                                {!paperTheme && (
                                                    <div className="ne-design-card-meta">
                                                        <div className="ne-design-card-name">{cName(c.defId)}</div>
                                                        {def && (
                                                            <div className="ne-design-card-stats">
                                                                <span>C{def.cost}</span>
                                                                <b>{def.vp}VP</b>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="ne-dialog-desc ne-design-desc" style={{ textAlign: 'center', opacity: 0.85 }}>
                                    公開されていたカードは現在手札に残っていません。
                                </p>
                            )}
                            <div className="ne-dialog-actions ne-design-actions" style={{ flexShrink: 0 }}>
                                <button
                                    type="button"
                                    className="ne-dialog-btn ne-dialog-btn-primary"
                                    onClick={() => {
                                        soundManager.playSFX('click');
                                        setInfoLeakInspectPid(null);
                                    }}
                                >
                                    閉じる
                                </button>
                            </div>
                        </section>
                    </div>
                );
            })()}
            {(() => {
                const tkRaw = asTokyoState(rawG);
                if (!tkRaw || !isMyTurn || isCpuTurn) return null;
                if (!['shinjuku', 'kasumigaseki', 'yamanote', 'roppongi', 'towaman'].includes(tkRaw.phase)) return null;
                return <TokyoSpecialModal G={tkRaw} myPid={myPid} moves={moves as unknown as Record<string, (...args: any[]) => void>} />;
            })()}
        </div >
    );
}

function PhoneActionPrompt({ title, hint, progress }: { title: string; hint: string; progress?: string }) {
    return (
        <div className="phone-action-prompt" role="status">
            <div className="phone-action-copy"><b>{title}</b><span>{hint}</span></div>
            {progress && <b className="phone-action-progress">{progress}</b>}
        </div>
    );
}

function PhoneBoardDialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    return (
        <div className="ne-dialog-backdrop phone-board-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
            <section className="ne-dialog phone-board-dialog" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
                <header className="ne-dialog-head">
                    <h2 className="ne-dialog-title">{title}</h2>
                    <button
                        type="button"
                        className="ne-dialog-btn ne-dialog-btn-sm"
                        onClick={() => { soundManager.playSFX('click'); onClose(); }}
                    >
                        閉じる
                    </button>
                </header>
                <div className="phone-dialog-body">{children}</div>
            </section>
        </div>
    );
}

// ============================================================
// 対局ログモーダル
// ============================================================
function LogModal({ log, onClose }: {
    log: GameState['log'];
    onClose: () => void;
}) {
    const bottomRef = useRef<HTMLDivElement>(null);
    useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, []);
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    const visibleLog = useMemo(
        () => log.filter(entry => !/^対戦AI: [^（]+（/.test(entry.text)),
        [log],
    );

    const roundGroups: { round: number; entries: typeof log }[] = [];
    for (const entry of visibleLog) {
        const last = roundGroups[roundGroups.length - 1];
        if (last && last.round === entry.round) {
            last.entries.push(entry);
        } else {
            roundGroups.push({ round: entry.round, entries: [entry] });
        }
    }

    return (
        <div className="ne-dialog-backdrop ne-log-backdrop" onClick={onClose}>
            <section
                className="ne-dialog ne-log-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="対局ログ"
                tabIndex={-1}
                onClick={e => e.stopPropagation()}
            >
                <header className="ne-dialog-head">
                    <h2 className="ne-dialog-title">
                        <IconLog size={18} color="#5eead4" />
                        <span>対局ログ</span>
                    </h2>
                    <button
                        type="button"
                        className="ne-dialog-btn ne-dialog-btn-sm"
                        onClick={() => { soundManager.playSFX('click'); onClose(); }}
                    >
                        閉じる
                    </button>
                </header>
                <div className="ne-log-body">
                    {roundGroups.length === 0 ? (
                        <p className="ne-dialog-desc ne-log-empty">まだ記録はありません。</p>
                    ) : roundGroups.map((group, gi) => (
                        <div key={gi}>
                            {group.entries.map((entry, ei) => (
                                <div
                                    key={`${gi}-${ei}`}
                                    className={`log-entry ${entry.text.startsWith('===') ? 'log-entry-round' : entry.text.startsWith('---') ? 'log-entry-phase' : 'log-entry-action'}`}
                                >
                                    {entry.text}
                                </div>
                            ))}
                        </div>
                    ))}
                    <div ref={bottomRef} />
                </div>
            </section>
        </div>
    );
}

// ============================================================
// 設計事務所 5枚選択UI
// ============================================================
function DesignOfficeUI({ G, moves, onBeforeSelect, inline = false }: { G: GameState; moves: any; onBeforeSelect?: () => void; inline?: boolean }) {
    const dos = G.designOfficeState!;
    const currentTheme = getCurrentTheme();
    const paperTheme = currentTheme === 'paper';
    const paperAutomatonVariantMap = useMemo(() => buildGamePaperAutomatonVariantMap(G), [G]);
    const getDisplayCardRef = useCallback(
        (card: Pick<Card, 'uid' | 'defId'>): ThemedCardImageRef => toDisplayCardRef(card, paperAutomatonVariantMap),
        [paperAutomatonVariantMap],
    );
    const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
    const [previewCard, setPreviewCard] = useState<Card | null>(null);
    const previewCardRef = useRef<Card | null>(null);
    const suppressClickUntilRef = useRef<number>(0);
    const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const clearTimer = () => { if (previewTimer.current) { clearTimeout(previewTimer.current); previewTimer.current = null; } };
    useEffect(() => {
        previewCardRef.current = previewCard;
    }, [previewCard]);
    const startCardPreview = (card: Card) => {
        clearTimer();
        previewTimer.current = setTimeout(() => {
            suppressClickUntilRef.current = Date.now() + 450;
            setPreviewCard(card);
        }, 300);
    };
    const endCardPreview = () => { clearTimer(); };
    const closeCardPreview = () => { clearTimer(); setPreviewCard(null); };
    useEffect(() => {
        const handlePreviewRelease = () => {
            clearTimer();
            if (matchesTouchOptimizedUi() && previewCardRef.current) {
                suppressClickUntilRef.current = Date.now() + 350;
                setPreviewCard(null);
            }
        };
        document.addEventListener('pointerup', handlePreviewRelease, true);
        document.addEventListener('pointercancel', handlePreviewRelease, true);
        return () => {
            document.removeEventListener('pointerup', handlePreviewRelease, true);
            document.removeEventListener('pointercancel', handlePreviewRelease, true);
        };
    }, []);

    return (
        <div className={`ne-dialog-backdrop ne-design-backdrop${inline ? ' is-inline' : ''}`}>
            {/* 長押しプレビューオーバーレイ */}
            {previewCard && (() => {
                const pDef = getCardDef(previewCard.defId);
                if (!pDef) return null;
                const themedCardPath = getThemedCardImagePathForCard(getDisplayCardRef(previewCard), currentTheme);
                const imgSrc = themedCardPath ? toAssetUrl(themedCardPath) : null;
                const hasPaperPreview = paperTheme && Boolean(imgSrc);
                const tagLabel = pDef.tags.includes('farm') ? '農場' : pDef.tags.includes('factory') ? '工場' : '施設';
                return (
                    <div className="card-preview-overlay" onPointerUp={closeCardPreview} onClick={closeCardPreview}>
                        <div className={`card-preview-card${hasPaperPreview ? ' paper-preview-card' : ''}`}>
                            {imgSrc && (
                                <div className="card-preview-image">
                                    <img src={imgSrc} alt={pDef.name} style={{ width: '100%', height: '100%', objectFit: hasPaperPreview ? 'contain' : 'cover' }} />
                                </div>
                            )}
                            {!hasPaperPreview && (
                                <div className="card-preview-info">
                                    <div style={{ fontWeight: 700, fontSize: 18, color: '#f3f6f5', marginBottom: 4 }}>{pDef.name}</div>
                                    <div style={{ fontSize: 12, color: '#9ab8be', marginBottom: 6 }}>{tagLabel}</div>
                                    <div style={{ display: 'flex', gap: 16, marginBottom: 8 }}>
                                        <span style={{ fontSize: 13, color: '#9ab8be', fontWeight: 600 }}>コスト: <b style={{ color: '#e2bc6b' }}>C{pDef.cost}</b></span>
                                        <span style={{ fontSize: 13, color: '#9ab8be', fontWeight: 600 }}>得点: <b style={{ color: '#e2bc6b' }}>{pDef.vp}VP</b></span>
                                    </div>
                                    {pDef.effectText && <div style={{ fontSize: 13, color: '#cfe0e3', lineHeight: 1.5 }}>{pDef.effectText}</div>}
                                </div>
                            )}
                        </div>
                    </div>
                );
            })()}
            <section className="ne-dialog ne-design-dialog" role="dialog" aria-modal="true" aria-label="設計事務所" tabIndex={-1}>
                <header className="ne-dialog-head">
                    <h2 className="ne-dialog-title">
                        <IconSearch size={19} color="#e2bc6b" />
                        <span>設計事務所</span>
                    </h2>
                </header>
                <p className="ne-dialog-desc ne-design-desc">
                    山札から<b>{dos.revealedCards.length}枚</b>公開されました。<strong>1枚</strong>を選んで確定してください（残りは捨て札になります）。
                </p>
                <div className="ne-design-cards">
                    {dos.revealedCards.map((c, ci) => {
                        const isCons = isConsumable(c);
                        const def = isCons ? null : getCardDef(c.defId);
                        const isSelected = selectedIdx === ci;
                        return (
                            <button
                                key={c.uid}
                                type="button"
                                onClick={() => {
                                    if (previewCard || Date.now() < suppressClickUntilRef.current) return;
                                    soundManager.playSFX('click');
                                    setSelectedIdx(isSelected ? null : ci);
                                }}
                                onPointerDown={() => { if (!isCons) startCardPreview(c); }}
                                onPointerUp={endCardPreview}
                                onPointerLeave={endCardPreview}
                                className={`ne-design-card${paperTheme ? ' is-paper' : ''}`}
                                data-selected={isSelected || undefined}
                                aria-pressed={isSelected}
                            >
                                <CardBgImage card={getDisplayCardRef(c)} />
                                {!paperTheme && (
                                    <div className="ne-design-card-meta">
                                        <div className="ne-design-card-name">{cName(c.defId)}</div>
                                        {def && (
                                            <>
                                                <div className="ne-design-card-stats">
                                                    <span>C{def.cost}</span>
                                                    <b>{def.vp}VP</b>
                                                </div>
                                                <TagBadges defId={c.defId} />
                                                {def.effectText && <div className="ne-design-card-effect">{def.effectText}</div>}
                                            </>
                                        )}
                                        {isCons && <div className="ne-design-card-effect">消費財</div>}
                                    </div>
                                )}
                                {isSelected && <span className="ne-design-card-check" aria-hidden="true">✓</span>}
                            </button>
                        );
                    })}
                </div>
                <div className="ne-dialog-actions ne-design-actions">
                    <button
                        type="button"
                        onClick={() => {
                            if (selectedIdx !== null) {
                                soundManager.playSFX('click');
                                onBeforeSelect?.();
                                moves.selectDesignOfficeCard(selectedIdx);
                            }
                        }}
                        disabled={selectedIdx === null}
                        className="ne-dialog-btn ne-dialog-btn-primary"
                    >
                        確定
                    </button>
                </div>
            </section>
        </div>
    );
}

// ============================================================
// 捨て札表示モーダル
// ============================================================
function DiscardPileModal({ discard, onClose }: { discard: GameState['discard']; onClose: () => void }) {
    const currentTheme = getCurrentTheme();
    const paperTheme = currentTheme === 'paper';
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    // defIdでグループ化（コスト順ソート）
    const groups: Record<string, { defId: string; count: number }> = {};
    for (const c of discard) {
        if (!groups[c.defId]) groups[c.defId] = { defId: c.defId, count: 0 };
        groups[c.defId].count++;
    }
    const entries = Object.values(groups).sort((a, b) => {
        const da = getCardDef(a.defId), db = getCardDef(b.defId);
        return da.cost - db.cost || da.name.localeCompare(db.name);
    });
    return (
        <div className="ne-dialog-backdrop ne-discard-backdrop" onClick={onClose}>
            <section
                className="ne-dialog ne-discard-dialog"
                role="dialog"
                aria-modal="true"
                aria-label={`捨て札（${discard.length}枚）`}
                tabIndex={-1}
                onClick={e => e.stopPropagation()}
            >
                <header className="ne-dialog-head">
                    <h2 className="ne-dialog-title">
                        <IconDiscard size={18} color="#e2bc6b" />
                        <span>捨て札（{discard.length}枚）</span>
                    </h2>
                    <button
                        type="button"
                        className="ne-dialog-btn ne-dialog-btn-sm"
                        onClick={() => { soundManager.playSFX('click'); onClose(); }}
                    >
                        閉じる
                    </button>
                </header>
                {entries.length === 0 ? (
                    <p className="ne-dialog-desc ne-discard-empty">捨て札はまだありません。</p>
                ) : (
                    <div className="discard-grid">
                        {entries.map(({ defId, count }) => {
                            const def = getCardDef(defId);
                            const themedPath = def.image ? getThemedCardImagePath(def.image, { defId }, currentTheme) : null;
                            const imgSrc = themedPath ? toAssetUrl(themedPath) : null;
                            return (
                                <div key={defId} className={`discard-grid-card${paperTheme ? ' discard-grid-card-paper' : ''}`}>
                                    {count > 1 && <div className="discard-count-badge">×{count}</div>}
                                    <div className="discard-card-image">
                                        {imgSrc ? <img src={imgSrc} alt={def.name} /> : (
                                            <div className="discard-card-fallback">{def.name}</div>
                                        )}
                                    </div>
                                    {!paperTheme && (
                                        <div className="discard-card-info">
                                            <div className="discard-card-name">{def.name}</div>
                                            <div className="discard-card-stats">
                                                <span>C<b>{def.cost}</b></span>
                                                <span><b>{def.vp}</b>VP</span>
                                            </div>
                                            {def.effectText && (
                                                <div className="discard-card-effect">
                                                    {renderEffectText(def.effectText)}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
}
