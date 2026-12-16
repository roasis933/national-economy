// ============================================================
// TokyoBoard.tsx — ナショナルエコノミー：TOKYO メイン対戦UI
// iPhone 17縦(402x874)最優先設計 + CPU自動進行 + 音響連動
// ============================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BoardProps } from 'boardgame.io/react';
import { soundManager, roundToTokyoBgmScene } from '../../SoundManager';
import { loadAnimSpeed, saveAnimSpeed, type AnimSpeed } from '../../board/speedConfig';
import { Meeple, seatColor } from '../../phone/PhoneIcons';
import {
    getTokyoCardDef,
    getTokyoConstructionCost,
    isTokyoConsumable,
} from './tokyoCards';
import {
    calculateTokyoScores,
    canPlaceTokyoOwnBuilding,
    canPlaceTokyoPublicWorkplace,
    getMarunouchiPairCost,
    getTokyoPaydaySale,
    getTokyoWagePerWorker,
    getTowamanBuildCandidates,
} from './tokyoGame';
import { chooseTokyoBotMove } from './tokyoBot';
import { TokyoResultScreen } from './TokyoResultScreen';
import type { TokyoCardDef, TokyoGameState } from './tokyoTypes';
import './tokyoBoard.css';

interface TokyoBoardProps extends BoardProps<TokyoGameState> {
    onRematch: () => void;
    onExit: () => void;
}

const SPEED_CYCLE: AnimSpeed[] = ['standard', 'fast', 'fastest'];
const SPEED_LABEL: Record<AnimSpeed, string> = {
    standard: '標準',
    fast: '高速',
    fastest: '最速',
};

function TokyoCardArtThumb({ def, heightClass }: { def: TokyoCardDef; heightClass: 'tk-bldg-art' | 'tk-hand-art' }) {
    const [failed, setFailed] = useState(false);
    const src = `${import.meta.env.BASE_URL}${def.image.replace(/^\//, '')}`;
    const fallbackClass = def.unsellable
        ? 'is-unsellable'
        : def.tags.includes('farm')
            ? 'is-farm'
            : def.tags.includes('factory')
                ? 'is-factory'
                : '';

    return (
        <div className={heightClass}>
            {!failed ? (
                <img src={src} alt="" aria-hidden="true" onError={() => setFailed(true)} />
            ) : (
                <div className={`tk-bldg-art-fallback ${fallbackClass}`}>
                    <span>{def.flavorTag ?? def.name}</span>
                </div>
            )}
            <div className="tk-card-costvp">
                <span className="tk-pill-cost">C{def.cost}</span>
                <span className="tk-pill-vp">{def.vp}</span>
            </div>
        </div>
    );
}

export function TokyoBoard({ G, ctx, moves, onRematch, onExit }: TokyoBoardProps) {
    const ownSeat = 0;
    const ownPid = '0';
    const currentPid = String(ctx.currentPlayer);
    const isMyTurn = currentPid === ownPid && G.phase !== 'gameEnd';

    const [speed, setSpeed] = useState<AnimSpeed>(() => loadAnimSpeed());
    const [showLog, setShowLog] = useState(false);
    const [inspectSeat, setInspectSeat] = useState<number | null>(null);
    const [inspectCard, setInspectCard] = useState<TokyoCardDef | null>(null);
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const lastRoundRef = useRef<number>(G.round);
    const lastLogLenRef = useRef<number>(G.log.length);

    // ラウンド別 TOKYO専用BGM 切替 & ラウンド開始SE
    useEffect(() => {
        if (G.phase === 'gameEnd') return;
        soundManager.setScene(roundToTokyoBgmScene(G.round));
        if (G.round !== lastRoundRef.current) {
            lastRoundRef.current = G.round;
            soundManager.playSFX('round_start');
        }
    }, [G.round, G.phase]);

    // ブラウザ戻るボタン離脱確認イベント対応
    useEffect(() => {
        const handler = () => setShowExitConfirm(true);
        window.addEventListener('ne:request-exit-confirm', handler);
        return () => window.removeEventListener('ne:request-exit-confirm', handler);
    }, []);

    // 最新ログから軽い効果音フィードバック
    useEffect(() => {
        if (G.log.length <= lastLogLenRef.current) {
            lastLogLenRef.current = G.log.length;
            return;
        }
        const newest = G.log[G.log.length - 1]?.text ?? '';
        lastLogLenRef.current = G.log.length;
        if (newest.includes('給料日')) soundManager.playSFX('payday');
        else if (newest.includes('買収') || newest.includes('建設')) soundManager.playSFX('build');
        else if (newest.includes('売却')) soundManager.playSFX('sell');
        else if (newest.includes('獲得') && newest.includes('$')) soundManager.playSFX('coin_get');
    }, [G.log.length]);

    // CPU自動進行（P1〜P3）
    useEffect(() => {
        if (G.phase === 'gameEnd') return;
        if (currentPid === ownPid) return;

        const isSubMove = G.phase === 'discard' || G.phase === 'dualConstruction' || G.phase === 'payday';
        const delayMs = speed === 'fastest' ? 20 : speed === 'fast' ? (isSubMove ? 70 : 220) : (isSubMove ? 140 : 520);

        const timer = window.setTimeout(() => {
            const move = chooseTokyoBotMove(G, currentPid);
            if (!move) return;
            const fn = (moves as any)[move.moveName];
            if (typeof fn === 'function') {
                fn(...move.args);
            }
        }, delayMs);

        return () => window.clearTimeout(timer);
    }, [G, currentPid, moves, speed]);

    const me = G.players[ownPid];
    const wagePerWorker = getTokyoWagePerWorker(G.round);
    const myWageTotal = Math.max(0, me.workers * wagePerWorker - Math.min(6, me.wageDiscountThisRound));
    const myWageShort = Math.max(0, myWageTotal - me.money);
    const provisionalScore = useMemo(() => {
        const list = calculateTokyoScores(G);
        return list.find(s => s.playerIndex === ownSeat)?.score ?? 0;
    }, [G]);

    const myPaydayState = G.phase === 'payday' ? G.paydayState?.playerStates[ownPid] ?? null : null;
    const isMyPaydaySell = isMyTurn && G.phase === 'payday' && myPaydayState?.step === 'payday' && !myPaydayState.confirmed;
    const isMyPaydayCleanup = isMyTurn && G.phase === 'payday' && myPaydayState?.step === 'cleanup' && !myPaydayState.confirmed;
    const myPaydaySaleInfo = isMyPaydaySell && myPaydayState ? getTokyoPaydaySale(me, myPaydayState) : null;

    const cycleSpeed = () => {
        soundManager.playSFX('click');
        const next = SPEED_CYCLE[(SPEED_CYCLE.indexOf(speed) + 1) % SPEED_CYCLE.length];
        setSpeed(next);
        saveAnimSpeed(next);
    };

    const bannerText = useMemo(() => {
        if (!isMyTurn) {
            const name = G.playerNames[currentPid] ?? `CPU ${currentPid}`;
            return `${name} が行動中…（${G.log[G.log.length - 1]?.text ?? ''}）`;
        }
        switch (G.phase) {
            case 'work':
                return 'あなたの手番：公共職場または自分の建物をタップ';
            case 'build':
                return '建設する建物カードを手札から1枚タップ';
            case 'dualConstruction':
                return '丸の内オフィス：同時建設する建物を手札から2枚選択';
            case 'discard':
                return G.discardState?.reason ?? '捨てる手札を選択';
            case 'shinjuku':
                return '新宿駅：公開3枚から手札に加える1枚を選択';
            case 'kasumigaseki':
                return '霞が関：リーク実行する相手の職場を1つ選択';
            case 'yamanote':
                return '山手線：労働者を戻して再稼働する自社建物を選択';
            case 'roppongi':
                return '六本木ヒルズ：半額でTOB買収する売却済み建物を選択';
            case 'towaman':
                return 'タワマン再開発：解体する自社建物→無料建設する手札を選択';
            case 'payday':
                if (isMyPaydaySell) return `給料日：賃金$${myPaydayState?.totalWage}のため売却する建物を選択`;
                if (isMyPaydayCleanup) return `手札整理：上限5枚超過のため${myPaydayState?.excessCount}枚捨ててください`;
                return '給料日処理中…';
            default:
                return '';
        }
    }, [G, currentPid, isMyTurn, isMyPaydaySell, isMyPaydayCleanup, myPaydayState]);

    if (G.phase === 'gameEnd') {
        return <TokyoResultScreen G={G} ownSeat={ownSeat} onRematch={onRematch} onExit={onExit} />;
    }

    const fixedWorkplaces = G.publicWorkplaces.filter(wp => !wp.fromBuilding);
    const soldWorkplaces = G.publicWorkplaces.filter(wp => wp.fromBuilding);

    return (
        <div
            className="tk-shell game-layout"
            onPointerDownCapture={() => soundManager.unlockAudio()}
        >
            {/* Top Status Bar */}
            <header className="tk-topbar">
                <div className="tk-topbar-left">
                    <span className="tk-edition-pill">TOKYO</span>
                    <span className="tk-stat-pill">R{G.round}/9</span>
                    <span className="tk-stat-pill">賃金 ${wagePerWorker}</span>
                    <span className="tk-stat-pill is-household">家計 ${G.household}</span>
                    <span className="tk-stat-pill">山札 {G.deck.length}</span>
                </div>
                <div className="tk-topbar-actions">
                    <button type="button" className="tk-icon-btn" onClick={cycleSpeed} aria-label="進行速度">
                        {SPEED_LABEL[speed]}
                    </button>
                    <button
                        type="button"
                        className="tk-icon-btn"
                        onClick={() => {
                            soundManager.playSFX('click');
                            setShowLog(true);
                        }}
                    >
                        ログ
                    </button>
                    <button
                        type="button"
                        className="tk-icon-btn"
                        onClick={() => {
                            soundManager.playSFX('click');
                            setShowExitConfirm(true);
                        }}
                    >
                        終了
                    </button>
                </div>
            </header>

            {/* Opponents Strip */}
            <section className="tk-opponents" aria-label="対戦相手">
                {[1, 2, 3].map(seat => {
                    const pid = String(seat);
                    const opp = G.players[pid];
                    if (!opp) return null;
                    const active = currentPid === pid;
                    const leaked = opp.revealedHandUids.length > 0;
                    return (
                        <button
                            key={pid}
                            type="button"
                            className={`tk-opp-card${active ? ' is-active' : ''}`}
                            onClick={() => {
                                soundManager.playSFX('click');
                                setInspectSeat(seat);
                            }}
                        >
                            <div className="tk-opp-head">
                                <span className="tk-opp-name">
                                    <i className="tk-seat-dot" style={{ background: seatColor(seat) }} />
                                    {G.playerNames[pid]}
                                </span>
                                {G.startPlayer === seat && <span className="tk-sp-badge">SP</span>}
                            </div>
                            <div className="tk-opp-metrics">
                                <span>労{opp.availableWorkers}/{opp.workers}</span>
                                <span>${opp.money}</span>
                                <span>建{opp.buildings.length}</span>
                                <span>札{opp.hand.length}</span>
                                {opp.unpaidDebts > 0 && <span className="tk-opp-debt">債{opp.unpaidDebts}</span>}
                            </div>
                            {leaked && <span className="tk-leak-chip">手札流出中（タップで確認）</span>}
                        </button>
                    );
                })}
            </section>

            {/* Turn Banner */}
            <div className={`tk-banner${isMyTurn ? ' is-yours' : ''}`}>
                <span>{bannerText}</span>
            </div>

            {/* Info Leak Global Banner */}
            {G.lastInfoLeak && (
                <div className="tk-banner is-leak">
                    <span>
                        情報流出 ({G.playerNames[G.lastInfoLeak.playerId]}):{' '}
                        {G.lastInfoLeak.cardDefIds.map(id => getTokyoCardDef(id).shortName ?? getTokyoCardDef(id).name).join(' / ')}
                    </span>
                </div>
            )}

            {/* Main Scrollable Table */}
            <main className="tk-main">
                {/* Fixed & Round Public Workplaces */}
                <div className="tk-section-head">
                    <span>公共職場</span>
                    <span>タップで配置</span>
                </div>
                <div className="tk-wp-grid">
                    {fixedWorkplaces.map(wp => {
                        const playable = isMyTurn && G.phase === 'work' && canPlaceTokyoPublicWorkplace(G, ownPid, wp);
                        return (
                            <button
                                key={wp.id}
                                type="button"
                                className={`tk-wp-card${wp.id === 'shinjuku' ? ' is-shinjuku' : ''}${playable ? ' is-playable' : ''}`}
                                disabled={!playable}
                                onClick={() => {
                                    soundManager.playSFX('place');
                                    moves.placeWorker(wp.id);
                                }}
                            >
                                <div className="tk-wp-top">
                                    <span className="tk-wp-name">{wp.name}</span>
                                    {wp.addedAtRound > 0 && <span className="tk-wp-badge">R{wp.addedAtRound}</span>}
                                    {wp.id === 'shinjuku' && <span className="tk-wp-badge is-sold">TOKYO</span>}
                                </div>
                                <span className="tk-wp-effect">{wp.effectText}</span>
                                <div className="tk-wp-workers">
                                    {wp.workers.map((seat, idx) => (
                                        <Meeple key={idx} color={seatColor(seat)} size={14} />
                                    ))}
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Sold Public Workplaces */}
                {soldWorkplaces.length > 0 && (
                    <>
                        <div className="tk-section-head">
                            <span>売却済み公共職場（タダ乗り / TOB対象）</span>
                            <span>{soldWorkplaces.length}件</span>
                        </div>
                        <div className="tk-wp-grid">
                            {soldWorkplaces.map(wp => {
                                const playable = isMyTurn && G.phase === 'work' && canPlaceTokyoPublicWorkplace(G, ownPid, wp);
                                const def = wp.fromBuildingDefId ? getTokyoCardDef(wp.fromBuildingDefId) : null;
                                return (
                                    <button
                                        key={wp.id}
                                        type="button"
                                        className={`tk-wp-card is-sold${playable ? ' is-playable' : ''}`}
                                        disabled={!playable}
                                        onClick={() => {
                                            soundManager.playSFX('place');
                                            moves.placeWorker(wp.id);
                                        }}
                                    >
                                        <div className="tk-wp-top">
                                            <span className="tk-wp-name">{wp.name}</span>
                                            {def && <span className="tk-wp-badge is-sold">{def.vp}VP</span>}
                                        </div>
                                        <span className="tk-wp-effect">{wp.effectText}</span>
                                        <div className="tk-wp-workers">
                                            {wp.workers.map((seat, idx) => (
                                                <Meeple key={idx} color={seatColor(seat)} size={14} />
                                            ))}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </>
                )}

                {/* Your Buildings */}
                <div className="tk-section-head">
                    <span>あなたの建物（{me.buildings.length}件）</span>
                    <span>{isMyPaydaySell ? '売却する建物をタップ' : '配置 or 詳細'}</span>
                </div>
                {me.buildings.length === 0 ? (
                    <p className="tk-empty-note">まだ建設された建物がありません。大工や下北沢の古着屋で建てましょう。</p>
                ) : (
                    <div className="tk-buildings-row">
                        {me.buildings.map((slot, bi) => {
                            const def = getTokyoCardDef(slot.card.defId);
                            const playable = isMyTurn && G.phase === 'work' && canPlaceTokyoOwnBuilding(G, ownPid, bi);
                            const sellableNow = isMyPaydaySell && !def.unsellable;
                            const isSelectedSell = isMyPaydaySell && (myPaydayState?.selectedBuildingIndices.includes(bi) ?? false);

                            return (
                                <button
                                    key={slot.card.uid}
                                    type="button"
                                    className={`tk-bldg-card${playable || sellableNow ? ' is-playable' : ''}${isSelectedSell ? ' is-selected' : ''}${slot.workerPlaced || slot.boughtThisRound ? ' is-used' : ''}`}
                                    onClick={() => {
                                        if (sellableNow) {
                                            soundManager.playSFX('click');
                                            moves.toggleSellBuilding(bi);
                                        } else if (playable) {
                                            soundManager.playSFX('place');
                                            moves.placeWorkerOnBuilding(bi);
                                        } else {
                                            soundManager.playSFX('click');
                                            setInspectCard(def);
                                        }
                                    }}
                                >
                                    <TokyoCardArtThumb def={def} heightClass="tk-bldg-art" />
                                    <div className="tk-bldg-body">
                                        <span className="tk-bldg-name">{def.shortName ?? def.name}</span>
                                        <div className="tk-bldg-tags">
                                            {def.tags.includes('farm') && <span className="tk-tag is-farm">農業</span>}
                                            {def.tags.includes('factory') && <span className="tk-tag is-factory">工業</span>}
                                            {def.unsellable && <span className="tk-tag is-lock">売不可</span>}
                                        </div>
                                        <span className="tk-bldg-eff">{def.effectText}</span>
                                    </div>
                                    {slot.workerPlaced && <span className="tk-bldg-state-ribbon">配置済</span>}
                                    {slot.boughtThisRound && <span className="tk-bldg-state-ribbon">買収済</span>}
                                    {isSelectedSell && <span className="tk-bldg-state-ribbon">売却+${def.vp}</span>}
                                </button>
                            );
                        })}
                    </div>
                )}
            </main>

            {/* Bottom Player Dock */}
            <section className="tk-dock" aria-label="あなたの状態と手札">
                <div className="tk-my-status">
                    <div className="tk-my-group">
                        <i className="tk-seat-dot" style={{ background: seatColor(ownSeat) }} />
                        <span>あなた</span>
                        {G.startPlayer === ownSeat && <span className="tk-sp-badge">SP</span>}
                        <span>労 {me.availableWorkers}/{me.workers}</span>
                        <span>現金 ${me.money}</span>
                        {me.unpaidDebts > 0 && <span className="tk-opp-debt">未払 {me.unpaidDebts}</span>}
                    </div>
                    <div className="tk-my-group">
                        <span className={`tk-wage-chip${myWageShort > 0 ? ' is-short' : me.wageDiscountThisRound > 0 ? ' is-disc' : ''}`}>
                            給料 ${myWageTotal}
                            {me.wageDiscountThisRound > 0 ? ` (-$${me.wageDiscountThisRound})` : ''}
                            {myWageShort > 0 ? ` 不足$${myWageShort}` : ''}
                        </span>
                        <span className="tk-wage-chip">暫定 {provisionalScore}点</span>
                    </div>
                </div>

                {/* Contextual Action Confirm Bar */}
                {isMyTurn && G.phase === 'discard' && G.discardState && (
                    <div className="tk-action-bar">
                        <span>
                            捨て札選択：{G.discardState.selectedIndices.length} / {G.discardState.count}枚
                        </span>
                        <div className="tk-action-btns">
                            {(G.discardState.callbackAction === 'build_cost' || G.discardState.callbackAction === 'dual_build_cost') && (
                                <button
                                    type="button"
                                    className="tk-mini-btn is-ghost"
                                    onClick={() => {
                                        soundManager.playSFX('cancel');
                                        moves.backFromDiscard();
                                    }}
                                >
                                    戻る
                                </button>
                            )}
                            <button
                                type="button"
                                className="tk-mini-btn"
                                disabled={G.discardState.selectedIndices.length !== G.discardState.count}
                                onClick={() => {
                                    soundManager.playSFX('discard');
                                    moves.confirmDiscard();
                                }}
                            >
                                確定
                            </button>
                        </div>
                    </div>
                )}

                {isMyTurn && G.phase === 'dualConstruction' && G.dualConstructionState && (
                    <div className="tk-action-bar">
                        <span>
                            同時建設：{G.dualConstructionState.selectedCardIndices.length} / 2枚
                            {G.dualConstructionState.selectedCardIndices.length === 2
                                ? `（必要コスト ${getMarunouchiPairCost(me, G.dualConstructionState.selectedCardIndices[0], G.dualConstructionState.selectedCardIndices[1])}枚）`
                                : ''}
                        </span>
                        <button
                            type="button"
                            className="tk-mini-btn"
                            disabled={
                                G.dualConstructionState.selectedCardIndices.length !== 2 ||
                                me.hand.length - 2 <
                                    getMarunouchiPairCost(
                                        me,
                                        G.dualConstructionState.selectedCardIndices[0],
                                        G.dualConstructionState.selectedCardIndices[1],
                                    )
                            }
                            onClick={() => {
                                soundManager.playSFX('build');
                                moves.confirmDualConstruction();
                            }}
                        >
                            2件建設
                        </button>
                    </div>
                )}

                {isMyPaydaySell && myPaydaySaleInfo && (
                    <div className="tk-action-bar">
                        <span>
                            売却 +${myPaydaySaleInfo.sellTotal} / 賃金 ${myPaydayState?.totalWage}
                            {myPaydaySaleInfo.excessive ? '（過剰売却です）' : myPaydaySaleInfo.shortfall > 0 ? `（不足$${myPaydaySaleInfo.shortfall}）` : '（充足）'}
                        </span>
                        <button
                            type="button"
                            className="tk-mini-btn"
                            disabled={!myPaydaySaleInfo.canConfirm}
                            onClick={() => {
                                soundManager.playSFX('payday');
                                moves.confirmPaydaySell();
                            }}
                        >
                            売却して支払う
                        </button>
                    </div>
                )}

                {isMyPaydayCleanup && myPaydayState && (
                    <div className="tk-action-bar">
                        <span>
                            手札整理：{myPaydayState.selectedIndices.length} / {myPaydayState.excessCount}枚捨てる
                        </span>
                        <button
                            type="button"
                            className="tk-mini-btn"
                            disabled={myPaydayState.selectedIndices.length !== myPaydayState.excessCount}
                            onClick={() => {
                                soundManager.playSFX('discard');
                                moves.confirmCleanup();
                            }}
                        >
                            確定
                        </button>
                    </div>
                )}

                {/* Hand Cards */}
                <div className="tk-hand-row">
                    {me.hand.length === 0 ? (
                        <p className="tk-empty-note">手札 0 枚（ラーメン二郎・秋葉原の空腹ボーナス圏内！）</p>
                    ) : (
                        me.hand.map((card, idx) => {
                            const cons = isTokyoConsumable(card);
                            const def = getTokyoCardDef(card.defId);
                            const effCost = cons ? 0 : getTokyoConstructionCost(me, card.defId, G.buildState?.costReduction ?? 0);

                            const canBuildThis = isMyTurn && G.phase === 'build' && !cons && me.hand.length - 1 >= effCost;
                            const isDualMode = isMyTurn && G.phase === 'dualConstruction';
                            const isDualSelected = isDualMode && (G.dualConstructionState?.selectedCardIndices.includes(idx) ?? false);
                            const isDiscardMode = isMyTurn && G.phase === 'discard' && !!G.discardState;
                            const isDiscardExcluded =
                                isDiscardMode &&
                                (G.discardState?.excludeCardUid === card.uid ||
                                    (G.discardState?.excludeCardUids?.includes(card.uid) ?? false));
                            const isDiscardSelected = isDiscardMode && (G.discardState?.selectedIndices.includes(idx) ?? false);
                            const isCleanupSelected = isMyPaydayCleanup && (myPaydayState?.selectedIndices.includes(idx) ?? false);

                            const selectable =
                                canBuildThis ||
                                (isDualMode && !cons) ||
                                (isDiscardMode && !isDiscardExcluded) ||
                                isMyPaydayCleanup;
                            const selected = isDualSelected || isDiscardSelected || isCleanupSelected;

                            return (
                                <button
                                    key={card.uid}
                                    type="button"
                                    className={`tk-hand-card${cons ? ' is-consumable' : ''}${selectable ? ' is-selectable' : ''}${selected ? ' is-selected' : ''}${isDiscardExcluded ? ' is-excluded' : ''}`}
                                    onClick={() => {
                                        if (canBuildThis) {
                                            soundManager.playSFX('click');
                                            moves.selectBuildCard(idx);
                                        } else if (isDualMode && !cons) {
                                            soundManager.playSFX('click');
                                            moves.toggleDualConstructionCard(idx);
                                        } else if (isDiscardMode && !isDiscardExcluded) {
                                            soundManager.playSFX('click');
                                            moves.toggleDiscardCard(idx);
                                        } else if (isMyPaydayCleanup) {
                                            soundManager.playSFX('click');
                                            moves.toggleCleanupCard(idx);
                                        } else if (!cons) {
                                            soundManager.playSFX('click');
                                            setInspectCard(def);
                                        }
                                    }}
                                >
                                    {cons ? (
                                        <div className="tk-hand-art">
                                            <div className="tk-bldg-art-fallback is-farm">
                                                <span>消費財</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <TokyoCardArtThumb def={def} heightClass="tk-hand-art" />
                                    )}
                                    <div className="tk-hand-body">
                                        <span className="tk-hand-name">
                                            {cons ? '消費財' : (def.shortName ?? def.name)}
                                        </span>
                                        <span className="tk-hand-eff">
                                            {cons
                                                ? 'コスト・換金用'
                                                : effCost !== def.cost
                                                    ? `実コスト${effCost} / ${def.effectText}`
                                                    : def.effectText}
                                        </span>
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </section>

            {/* ============ TOKYO Special Phase Modals ============ */}

            {/* 新宿駅：3枚公開から1枚選択 */}
            {isMyTurn && G.phase === 'shinjuku' && G.shinjukuState && (
                <div className="tk-modal-backdrop" role="dialog" aria-modal="true" aria-label="新宿駅">
                    <div className="tk-modal">
                        <div className="tk-modal-head">
                            <h2>新宿駅：1枚選んで手札へ</h2>
                        </div>
                        <div className="tk-modal-body">
                            <p className="tk-modal-hint">選ばなかったカードは捨て札になります（公開情報は全員に見えます）。</p>
                            <div className="tk-choice-grid">
                                {G.shinjukuState.revealedCards.map((c, idx) => {
                                    const def = getTokyoCardDef(c.defId);
                                    return (
                                        <button
                                            key={c.uid}
                                            type="button"
                                            className="tk-choice-card tk-choice-card-art"
                                            onClick={() => {
                                                soundManager.playSFX('draw');
                                                moves.pickShinjukuCard(idx);
                                            }}
                                        >
                                            <img
                                                className="tk-choice-fullcard"
                                                src={`${import.meta.env.BASE_URL}${def.image.replace(/^\//, '')}`}
                                                alt={def.name}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 霞が関：相手職場コピー */}
            {isMyTurn && G.phase === 'kasumigaseki' && G.kasumigasekiState && (
                <div className="tk-modal-backdrop" role="dialog" aria-modal="true" aria-label="霞が関">
                    <div className="tk-modal">
                        <div className="tk-modal-head">
                            <h2>霞が関：リーク実行する相手職場を選択</h2>
                        </div>
                        <div className="tk-modal-body">
                            <p className="tk-modal-hint">他プレイヤー所有・コスト4以下の職場効果を自分の効果として実行します。</p>
                            <div className="tk-choice-grid">
                                {G.kasumigasekiState.targets.map((t, idx) => {
                                    const def = getTokyoCardDef(t.defId);
                                    return (
                                        <button
                                            key={`${t.ownerPid}-${t.buildingIndex}`}
                                            type="button"
                                            className="tk-choice-card"
                                            onClick={() => {
                                                soundManager.playSFX('click');
                                                moves.selectKasumigasekiTarget(idx);
                                            }}
                                        >
                                            <span className="tk-choice-meta">{G.playerNames[t.ownerPid]} 所有</span>
                                            <span className="tk-choice-title">{def.name}</span>
                                            <span className="tk-choice-desc">{def.effectText}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 山手線：労働者回収 */}
            {isMyTurn && G.phase === 'yamanote' && G.yamanoteState && (
                <div className="tk-modal-backdrop" role="dialog" aria-modal="true" aria-label="山手線">
                    <div className="tk-modal">
                        <div className="tk-modal-head">
                            <h2>山手線：再稼働する自社職場を選択</h2>
                        </div>
                        <div className="tk-modal-body">
                            <p className="tk-modal-hint">選んだ職場の労働者を手元に戻し、建物カードを1枚引きます。</p>
                            <div className="tk-choice-grid">
                                {G.yamanoteState.eligibleBuildingIndices.map(bi => {
                                    const def = getTokyoCardDef(me.buildings[bi].card.defId);
                                    return (
                                        <button
                                            key={bi}
                                            type="button"
                                            className="tk-choice-card"
                                            onClick={() => {
                                                soundManager.playSFX('draw');
                                                moves.selectYamanoteBuilding(bi);
                                            }}
                                        >
                                            <span className="tk-choice-title">{def.name}</span>
                                            <span className="tk-choice-desc">{def.effectText}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 六本木ヒルズ：TOB買収 */}
            {isMyTurn && G.phase === 'roppongi' && G.roppongiState && (
                <div className="tk-modal-backdrop" role="dialog" aria-modal="true" aria-label="六本木ヒルズ">
                    <div className="tk-modal">
                        <div className="tk-modal-head">
                            <h2>六本木ヒルズ：TOB買収する建物を選択</h2>
                        </div>
                        <div className="tk-modal-body">
                            <p className="tk-modal-hint">資産価値の半額（切上）を銀行へ支払い、自分の建物にします（当R使用不可）。</p>
                            <div className="tk-choice-grid">
                                {G.roppongiState.options.map(opt => {
                                    const def = getTokyoCardDef(opt.defId);
                                    return (
                                        <button
                                            key={opt.workplaceId}
                                            type="button"
                                            className="tk-choice-card"
                                            onClick={() => {
                                                soundManager.playSFX('build');
                                                moves.selectRoppongiBuyout(opt.workplaceId);
                                            }}
                                        >
                                            <span className="tk-choice-title">{opt.name}</span>
                                            <span className="tk-choice-meta">買収額 ${opt.price} → 資産 {opt.vp}VP（純増 +{opt.vp - opt.price}）</span>
                                            <span className="tk-choice-desc">{def.effectText}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* タワマン再開発：解体→無料建設 */}
            {isMyTurn && G.phase === 'towaman' && G.towamanState && (
                <div className="tk-modal-backdrop" role="dialog" aria-modal="true" aria-label="タワマン再開発">
                    <div className="tk-modal">
                        <div className="tk-modal-head">
                            <h2>タワマン再開発：解体して無料建設</h2>
                        </div>
                        <div className="tk-modal-body">
                            <p className="tk-modal-hint">① 解体する自社建物を選び、② 解体元コスト+3以下の手札を無料建設します。</p>
                            <div className="tk-section-head"><span>① 解体する建物</span></div>
                            <div className="tk-choice-grid">
                                {G.towamanState.eligibleDemolishIndices.map(bi => {
                                    const def = getTokyoCardDef(me.buildings[bi].card.defId);
                                    const picked = G.towamanState?.selectedDemolishIndex === bi;
                                    return (
                                        <button
                                            key={bi}
                                            type="button"
                                            className={`tk-choice-card${picked ? ' is-picked' : ''}`}
                                            onClick={() => {
                                                soundManager.playSFX('click');
                                                moves.selectTowamanDemolish(bi);
                                            }}
                                        >
                                            <span className="tk-choice-title">{def.name}</span>
                                            <span className="tk-choice-meta">コスト {def.cost} → 上限コスト {def.cost + 3} / {def.vp}VP</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {G.towamanState.selectedDemolishIndex !== null && (
                                <>
                                    <div className="tk-section-head"><span>② 無料で建設する手札</span></div>
                                    <div className="tk-choice-grid">
                                        {getTowamanBuildCandidates(me, G.towamanState.selectedDemolishIndex).map(hi => {
                                            const def = getTokyoCardDef(me.hand[hi].defId);
                                            return (
                                                <button
                                                    key={me.hand[hi].uid}
                                                    type="button"
                                                    className="tk-choice-card"
                                                    onClick={() => {
                                                        soundManager.playSFX('build');
                                                        moves.confirmTowamanBuild(G.towamanState!.selectedDemolishIndex!, hi);
                                                    }}
                                                >
                                                    <span className="tk-choice-title">{def.name}</span>
                                                    <span className="tk-choice-meta">コスト {def.cost}（無料！） / {def.vp}VP</span>
                                                    <span className="tk-choice-desc">{def.effectText}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 相手プレイヤー詳細モーダル */}
            {inspectSeat !== null && G.players[String(inspectSeat)] && (
                <div className="tk-modal-backdrop" onClick={() => setInspectSeat(null)}>
                    <div className="tk-modal" onClick={e => e.stopPropagation()}>
                        <div className="tk-modal-head">
                            <h2>{G.playerNames[String(inspectSeat)]} の所有建物</h2>
                            <button type="button" className="tk-icon-btn" onClick={() => setInspectSeat(null)}>閉じる</button>
                        </div>
                        <div className="tk-modal-body">
                            {G.players[String(inspectSeat)].revealedHandUids.length > 0 && (
                                <div className="tk-result-card">
                                    <h3 className="tk-result-sec-title">情報流出中の手札</h3>
                                    <div className="tk-portfolio-list">
                                        {G.players[String(inspectSeat)].hand
                                            .filter(c => G.players[String(inspectSeat)].revealedHandUids.includes(c.uid))
                                            .map(c => (
                                                <span key={c.uid} className="tk-portfolio-pill is-bonus">
                                                    {getTokyoCardDef(c.defId).name}
                                                </span>
                                            ))}
                                    </div>
                                </div>
                            )}
                            {G.players[String(inspectSeat)].buildings.length === 0 ? (
                                <p className="tk-empty-note">所有建物なし</p>
                            ) : (
                                <div className="tk-choice-grid">
                                    {G.players[String(inspectSeat)].buildings.map(slot => {
                                        const def = getTokyoCardDef(slot.card.defId);
                                        return (
                                            <div key={slot.card.uid} className="tk-choice-card">
                                                <span className="tk-choice-title">{def.name}</span>
                                                <span className="tk-choice-meta">
                                                    コスト {def.cost} / {def.vp}VP{slot.workerPlaced ? ' ・配置済' : ''}
                                                </span>
                                                <span className="tk-choice-desc">{def.effectText}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* カード詳細モーダル */}
            {inspectCard && (
                <div className="tk-modal-backdrop" onClick={() => setInspectCard(null)}>
                    <div className="tk-modal" onClick={e => e.stopPropagation()}>
                        <div className="tk-modal-head">
                            <h2>{inspectCard.name}</h2>
                            <button type="button" className="tk-icon-btn" onClick={() => setInspectCard(null)}>閉じる</button>
                        </div>
                        <div className="tk-modal-body tk-inspect-body">
                            <img
                                className="tk-inspect-fullcard"
                                src={`${import.meta.env.BASE_URL}${inspectCard.image.replace(/^\//, '')}`}
                                alt={inspectCard.name}
                            />
                            <p className="tk-modal-hint">
                                コスト {inspectCard.cost} / 資産価値 {inspectCard.vp}VP
                                {inspectCard.tags.includes('farm') ? ' / 農業' : ''}
                                {inspectCard.tags.includes('factory') ? ' / 工業' : ''}
                                {inspectCard.unsellable ? ' / 売却不可' : ''}
                            </p>
                            <p className="tk-modal-hint">{inspectCard.effectText}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* 対局ログモーダル */}
            {showLog && (
                <div className="tk-modal-backdrop" onClick={() => setShowLog(false)}>
                    <div className="tk-modal" onClick={e => e.stopPropagation()}>
                        <div className="tk-modal-head">
                            <h2>対局ログ</h2>
                            <button type="button" className="tk-icon-btn" onClick={() => setShowLog(false)}>閉じる</button>
                        </div>
                        <div className="tk-modal-body">
                            <div className="tk-log-list">
                                {[...G.log].reverse().slice(0, 60).map((entry, i) => (
                                    <div key={i} className="tk-log-row">
                                        <span className="tk-log-r">R{entry.round}</span>
                                        {entry.text}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 離脱確認モーダル */}
            {showExitConfirm && (
                <div className="tk-modal-backdrop" onClick={() => setShowExitConfirm(false)}>
                    <div className="tk-modal" onClick={e => e.stopPropagation()}>
                        <div className="tk-modal-head">
                            <h2>対局を終了しますか？</h2>
                        </div>
                        <div className="tk-modal-body">
                            <p className="tk-modal-hint">進行中のTOKYO対局を中断してメインメニューに戻ります。</p>
                            <div className="tk-result-actions">
                                <button type="button" className="tk-btn-secondary" onClick={() => setShowExitConfirm(false)}>
                                    続ける
                                </button>
                                <button
                                    type="button"
                                    className="tk-btn-primary"
                                    onClick={() => {
                                        soundManager.playSFX('click');
                                        onExit();
                                    }}
                                >
                                    終了する
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
