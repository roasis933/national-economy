// ============================================================
// TokyoSpecialModal.tsx — TOKYO固有フェーズ選択モーダル
// Board.tsx の設計事務所モーダル（ne-design-dialog / ne-design-cards）と
// 見出し・本文・ボタン・長押し拡大・テーマ別表示を完全統一
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { soundManager } from '../../SoundManager';
import { TagIconBadges } from '../../components/CardMetadata';
import { getCurrentTheme, getThemedCardImagePathForCard, toAssetUrl } from '../../themeUtils';
import { getTokyoCardDef } from './tokyoCards';
import { getTowamanBuildCandidates } from './tokyoGame';
import type { TokyoCardDef, TokyoGameState } from './tokyoTypes';

interface TokyoSpecialModalProps {
    G: TokyoGameState;
    myPid: string;
    moves: Record<string, (...args: any[]) => void>;
}

const PREVIEW_HOLD_MS = 420;

export function TokyoSpecialModal({ G, myPid, moves }: TokyoSpecialModalProps) {
    const [pickedIdx, setPickedIdx] = useState<number | null>(null);
    const [pickedWpId, setPickedWpId] = useState<string | null>(null);
    const [pickedHandIdx, setPickedHandIdx] = useState<number | null>(null);
    const [previewDef, setPreviewDef] = useState<TokyoCardDef | null>(null);

    const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const suppressClickUntilRef = useRef<number>(0);

    const currentTheme = getCurrentTheme();
    const paperTheme = currentTheme === 'paper';

    // フェーズ切替時に選択状態と長押しプレビューをリセット
    useEffect(() => {
        setPickedIdx(null);
        setPickedWpId(null);
        setPickedHandIdx(null);
        setPreviewDef(null);
    }, [G.phase]);

    useEffect(() => {
        return () => {
            if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
        };
    }, []);

    const startPreview = (def: TokyoCardDef) => {
        if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
        previewTimerRef.current = setTimeout(() => {
            setPreviewDef(def);
            suppressClickUntilRef.current = Date.now() + 350;
        }, PREVIEW_HOLD_MS);
    };

    const endPreview = () => {
        if (previewTimerRef.current) {
            clearTimeout(previewTimerRef.current);
            previewTimerRef.current = null;
        }
        setPreviewDef(null);
    };

    const shouldSkipClick = () => Boolean(previewDef) || Date.now() < suppressClickUntilRef.current;

    const getCardImgSrc = (def: TokyoCardDef): string | null => {
        const themed = getThemedCardImagePathForCard({ defId: def.id }, currentTheme);
        const raw = themed ?? def.image;
        return raw ? toAssetUrl(raw) : null;
    };

    const renderCardFace = (def: TokyoCardDef, badge?: string, isSelected = false) => {
        const imgSrc = getCardImgSrc(def);
        return (
            <>
                {imgSrc && (
                    <img
                        src={imgSrc}
                        alt={def.name}
                        className="paper-card-face-image"
                        draggable={false}
                    />
                )}
                {!paperTheme && (
                    <div className="ne-design-card-meta">
                        <div className="ne-design-card-name">{def.name}</div>
                        <div className="ne-design-card-stats">
                            <span>C{def.cost}</span>
                            <b>{def.vp}VP</b>
                        </div>
                        <TagIconBadges defId={def.id} compact />
                        {def.effectText && <div className="ne-design-card-effect">{def.effectText}</div>}
                    </div>
                )}
                {badge && (
                    <span
                        style={{
                            position: 'absolute',
                            left: 3,
                            bottom: 3,
                            right: 3,
                            background: 'rgba(15, 23, 26, 0.92)',
                            color: '#f6d88b',
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '2px 4px',
                            borderRadius: 4,
                            textAlign: 'center',
                            lineHeight: 1.25,
                        }}
                    >
                        {badge}
                    </span>
                )}
                {isSelected && <span className="ne-design-card-check" aria-hidden="true">✓</span>}
            </>
        );
    };

    const renderPreviewOverlay = () => {
        if (!previewDef) return null;
        const imgSrc = getCardImgSrc(previewDef);
        return (
            <div
                style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 10100,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(6, 16, 20, 0.72)',
                    pointerEvents: 'none',
                    padding: 16,
                }}
            >
                <div
                    style={{
                        width: 'min(260px, 78vw)',
                        background: '#122d33',
                        border: '1.5px solid rgba(226, 188, 107, 0.55)',
                        borderRadius: 12,
                        padding: 12,
                        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.6)',
                    }}
                >
                    {imgSrc && (
                        <img
                            src={imgSrc}
                            alt={previewDef.name}
                            style={{
                                width: '100%',
                                aspectRatio: '57 / 88',
                                objectFit: 'contain',
                                display: 'block',
                                borderRadius: 6,
                                marginBottom: 8,
                            }}
                        />
                    )}
                    <div style={{ fontWeight: 700, fontSize: 15, color: '#f6efe0', marginBottom: 4 }}>
                        {previewDef.name}
                    </div>
                    <div style={{ fontSize: 12, color: '#e8c97e', fontWeight: 700, marginBottom: 4 }}>
                        コスト {previewDef.cost} ・ 資産価値 {previewDef.vp}
                        {previewDef.unsellable ? ' ・ 売却不可' : ''}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#cfe0e3', lineHeight: 1.5 }}>
                        {previewDef.effectText}
                    </div>
                </div>
            </div>
        );
    };

    const me = G.players[myPid];
    if (!me) return null;

    // 1. 新宿駅（公開カードから1枚選択・公開後はキャンセル不可）
    if (G.phase === 'shinjuku' && G.shinjukuState) {
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="新宿駅">
                {renderPreviewOverlay()}
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">新宿駅</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        山札から<b>{G.shinjukuState.revealedCards.length}枚</b>公開されました。<strong>1枚</strong>を選んで確定してください（残りは捨て札になります）。
                    </p>
                    <div className="ne-design-cards">
                        {G.shinjukuState.revealedCards.map((c, ci) => {
                            const def = getTokyoCardDef(c.defId);
                            const isSelected = pickedIdx === ci;
                            return (
                                <button
                                    key={c.uid}
                                    type="button"
                                    className={`ne-design-card${paperTheme ? ' is-paper' : ''}`}
                                    data-selected={isSelected || undefined}
                                    aria-pressed={isSelected}
                                    onPointerDown={() => startPreview(def)}
                                    onPointerUp={endPreview}
                                    onPointerLeave={endPreview}
                                    onPointerCancel={endPreview}
                                    onClick={() => {
                                        if (shouldSkipClick()) return;
                                        soundManager.playSFX('click');
                                        setPickedIdx(isSelected ? null : ci);
                                    }}
                                >
                                    {renderCardFace(def, undefined, isSelected)}
                                </button>
                            );
                        })}
                    </div>
                    <div className="ne-dialog-actions ne-design-actions" style={{ flexShrink: 0 }}>
                        <button
                            type="button"
                            className="ne-dialog-btn ne-dialog-btn-primary"
                            disabled={pickedIdx === null}
                            onClick={() => {
                                if (pickedIdx === null) return;
                                soundManager.playSFX('draw');
                                moves.pickShinjukuCard(pickedIdx);
                                setPickedIdx(null);
                            }}
                        >
                            確定
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    // 2. 霞が関（他プレイヤー所有のコスト4以下職場の効果を使う）
    if (G.phase === 'kasumigaseki' && G.kasumigasekiState) {
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="霞が関">
                {renderPreviewOverlay()}
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">霞が関</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        他のプレイヤーが所有する建設コスト4以下の職場から、効果を使う建物を1つ選んで確定してください。
                    </p>
                    <div className="ne-design-cards">
                        {G.kasumigasekiState.targets.map((t, ti) => {
                            const def = getTokyoCardDef(t.defId);
                            const isSelected = pickedIdx === ti;
                            return (
                                <button
                                    key={`${t.ownerPid}-${t.buildingIndex}-${ti}`}
                                    type="button"
                                    className={`ne-design-card${paperTheme ? ' is-paper' : ''}`}
                                    data-selected={isSelected || undefined}
                                    aria-pressed={isSelected}
                                    onPointerDown={() => startPreview(def)}
                                    onPointerUp={endPreview}
                                    onPointerLeave={endPreview}
                                    onPointerCancel={endPreview}
                                    onClick={() => {
                                        if (shouldSkipClick()) return;
                                        soundManager.playSFX('click');
                                        setPickedIdx(isSelected ? null : ti);
                                    }}
                                >
                                    {renderCardFace(def, `${G.playerNames[t.ownerPid]}の職場`, isSelected)}
                                </button>
                            );
                        })}
                    </div>
                    <div className="ne-dialog-actions ne-design-actions" style={{ flexShrink: 0 }}>
                        <button
                            type="button"
                            className="ne-dialog-btn"
                            onClick={() => {
                                soundManager.playSFX('cancel');
                                setPickedIdx(null);
                                moves.cancelAction();
                            }}
                        >
                            やめる
                        </button>
                        <button
                            type="button"
                            className="ne-dialog-btn ne-dialog-btn-primary"
                            disabled={pickedIdx === null}
                            onClick={() => {
                                if (pickedIdx === null) return;
                                soundManager.playSFX('click');
                                moves.selectKasumigasekiTarget(pickedIdx);
                                setPickedIdx(null);
                            }}
                        >
                            確定
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    // 3. 山手線（自分の他の職場から労働者を1人手元に戻す）
    if (G.phase === 'yamanote' && G.yamanoteState) {
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="山手線">
                {renderPreviewOverlay()}
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">山手線</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        労働者を手元に戻す自分の職場を1つ選んで確定してください。その後、建物カードを1枚引きます。
                    </p>
                    <div className="ne-design-cards">
                        {G.yamanoteState.eligibleBuildingIndices.map(bi => {
                            const slot = me.buildings[bi];
                            if (!slot) return null;
                            const def = getTokyoCardDef(slot.card.defId);
                            const isSelected = pickedIdx === bi;
                            return (
                                <button
                                    key={slot.card.uid}
                                    type="button"
                                    className={`ne-design-card${paperTheme ? ' is-paper' : ''}`}
                                    data-selected={isSelected || undefined}
                                    aria-pressed={isSelected}
                                    onPointerDown={() => startPreview(def)}
                                    onPointerUp={endPreview}
                                    onPointerLeave={endPreview}
                                    onPointerCancel={endPreview}
                                    onClick={() => {
                                        if (shouldSkipClick()) return;
                                        soundManager.playSFX('click');
                                        setPickedIdx(isSelected ? null : bi);
                                    }}
                                >
                                    {renderCardFace(def, undefined, isSelected)}
                                </button>
                            );
                        })}
                    </div>
                    <div className="ne-dialog-actions ne-design-actions" style={{ flexShrink: 0 }}>
                        <button
                            type="button"
                            className="ne-dialog-btn"
                            onClick={() => {
                                soundManager.playSFX('cancel');
                                setPickedIdx(null);
                                moves.cancelAction();
                            }}
                        >
                            やめる
                        </button>
                        <button
                            type="button"
                            className="ne-dialog-btn ne-dialog-btn-primary"
                            disabled={pickedIdx === null}
                            onClick={() => {
                                if (pickedIdx === null) return;
                                soundManager.playSFX('draw');
                                moves.selectYamanoteBuilding(pickedIdx);
                                setPickedIdx(null);
                            }}
                        >
                            確定
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    // 4. 六本木ヒルズ（売却された未使用の職場を半額で買い取る）
    if (G.phase === 'roppongi' && G.roppongiState) {
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="六本木ヒルズ">
                {renderPreviewOverlay()}
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">六本木ヒルズ</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        資産価値の半額を銀行に支払って買い取る職場を1つ選んで確定してください（次のラウンドから使用できます）。
                    </p>
                    <div className="ne-design-cards">
                        {G.roppongiState.options.map(opt => {
                            const def = getTokyoCardDef(opt.defId);
                            const isSelected = pickedWpId === opt.workplaceId;
                            return (
                                <button
                                    key={opt.workplaceId}
                                    type="button"
                                    className={`ne-design-card${paperTheme ? ' is-paper' : ''}`}
                                    data-selected={isSelected || undefined}
                                    aria-pressed={isSelected}
                                    onPointerDown={() => startPreview(def)}
                                    onPointerUp={endPreview}
                                    onPointerLeave={endPreview}
                                    onPointerCancel={endPreview}
                                    onClick={() => {
                                        if (shouldSkipClick()) return;
                                        soundManager.playSFX('click');
                                        setPickedWpId(isSelected ? null : opt.workplaceId);
                                    }}
                                >
                                    {renderCardFace(def, `購入額 $${opt.price}・資産価値 ${opt.vp}`, isSelected)}
                                </button>
                            );
                        })}
                    </div>
                    <div className="ne-dialog-actions ne-design-actions" style={{ flexShrink: 0 }}>
                        <button
                            type="button"
                            className="ne-dialog-btn"
                            onClick={() => {
                                soundManager.playSFX('cancel');
                                setPickedWpId(null);
                                moves.cancelAction();
                            }}
                        >
                            やめる
                        </button>
                        <button
                            type="button"
                            className="ne-dialog-btn ne-dialog-btn-primary"
                            disabled={pickedWpId === null}
                            onClick={() => {
                                if (!pickedWpId) return;
                                soundManager.playSFX('build');
                                moves.selectRoppongiBuyout(pickedWpId);
                                setPickedWpId(null);
                            }}
                        >
                            確定
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    // 5. タワマン再開発（取り壊す建物と新しく建てる建物を選ぶ）
    if (G.phase === 'towaman' && G.towamanState) {
        const demolishIdx = G.towamanState.selectedDemolishIndex;
        const buildCandidates = demolishIdx !== null ? getTowamanBuildCandidates(me, demolishIdx) : [];
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="タワマン再開発">
                {renderPreviewOverlay()}
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">タワマン再開発</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        取り壊す自分の建物と、手札から無料で建てる建物を選んで確定してください。
                    </p>

                    <div
                        className="ne-towaman-scroll"
                        style={{
                            flex: '1 1 auto',
                            minHeight: 0,
                            overflowY: 'auto',
                            WebkitOverflowScrolling: 'touch',
                            marginBottom: 10,
                            paddingRight: 2,
                        }}
                    >
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-light)', marginBottom: 4 }}>
                            取り壊す建物
                        </div>
                        <div className="ne-design-cards" style={{ overflowY: 'visible', flex: 'none', marginBottom: 10 }}>
                            {G.towamanState.eligibleDemolishIndices.map(bi => {
                                const slot = me.buildings[bi];
                                if (!slot) return null;
                                const def = getTokyoCardDef(slot.card.defId);
                                const isSelected = demolishIdx === bi;
                                return (
                                    <button
                                        key={slot.card.uid}
                                        type="button"
                                        className={`ne-design-card${paperTheme ? ' is-paper' : ''}`}
                                        data-selected={isSelected || undefined}
                                        aria-pressed={isSelected}
                                        onPointerDown={() => startPreview(def)}
                                        onPointerUp={endPreview}
                                        onPointerLeave={endPreview}
                                        onPointerCancel={endPreview}
                                        onClick={() => {
                                            if (shouldSkipClick()) return;
                                            soundManager.playSFX('click');
                                            setPickedHandIdx(null);
                                            moves.selectTowamanDemolish(bi);
                                        }}
                                    >
                                        {renderCardFace(def, `コスト${def.cost + 3}以下`, isSelected)}
                                    </button>
                                );
                            })}
                        </div>

                        {demolishIdx !== null && (
                            <>
                                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-light)', marginBottom: 4 }}>
                                    新しく建てる建物
                                </div>
                                <div className="ne-design-cards" style={{ overflowY: 'visible', flex: 'none', marginBottom: 4 }}>
                                    {buildCandidates.map(hi => {
                                        const card = me.hand[hi];
                                        if (!card) return null;
                                        const def = getTokyoCardDef(card.defId);
                                        const isSelected = pickedHandIdx === hi;
                                        return (
                                            <button
                                                key={card.uid}
                                                type="button"
                                                className={`ne-design-card${paperTheme ? ' is-paper' : ''}`}
                                                data-selected={isSelected || undefined}
                                                aria-pressed={isSelected}
                                                onPointerDown={() => startPreview(def)}
                                                onPointerUp={endPreview}
                                                onPointerLeave={endPreview}
                                                onPointerCancel={endPreview}
                                                onClick={() => {
                                                    if (shouldSkipClick()) return;
                                                    soundManager.playSFX('click');
                                                    setPickedHandIdx(isSelected ? null : hi);
                                                }}
                                            >
                                                {renderCardFace(def, undefined, isSelected)}
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </div>

                    <div className="ne-dialog-actions ne-design-actions" style={{ flexShrink: 0 }}>
                        <button
                            type="button"
                            className="ne-dialog-btn"
                            onClick={() => {
                                soundManager.playSFX('cancel');
                                setPickedHandIdx(null);
                                moves.cancelAction();
                            }}
                        >
                            やめる
                        </button>
                        <button
                            type="button"
                            className="ne-dialog-btn ne-dialog-btn-primary"
                            disabled={demolishIdx === null || pickedHandIdx === null}
                            onClick={() => {
                                if (demolishIdx === null || pickedHandIdx === null) return;
                                soundManager.playSFX('build');
                                moves.confirmTowamanBuild(demolishIdx, pickedHandIdx);
                                setPickedHandIdx(null);
                            }}
                        >
                            確定
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    return null;
}
