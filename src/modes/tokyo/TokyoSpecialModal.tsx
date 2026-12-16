// ============================================================
// TokyoSpecialModal.tsx — TOKYO固有フェーズ選択モーダル
// Board.tsx の ne-design-dialog / ne-design-cards と完全同一レイアウト
// 402x874縦・874x402横・PCの全サイズで確定ボタンが常に画面内に収まる設計
// ============================================================
import { useState } from 'react';
import { soundManager } from '../../SoundManager';
import { getTokyoCardDef } from './tokyoCards';
import { getTowamanBuildCandidates } from './tokyoGame';
import type { TokyoGameState } from './tokyoTypes';

interface TokyoSpecialModalProps {
    G: TokyoGameState;
    myPid: string;
    moves: Record<string, (...args: any[]) => void>;
}

const cardImgUrl = (image: string) => `${import.meta.env.BASE_URL}${image.replace(/^\//, '')}`;

export function TokyoSpecialModal({ G, myPid, moves }: TokyoSpecialModalProps) {
    const [pickedIdx, setPickedIdx] = useState<number | null>(null);
    const [pickedWpId, setPickedWpId] = useState<string | null>(null);
    const [pickedHandIdx, setPickedHandIdx] = useState<number | null>(null);

    const me = G.players[myPid];
    if (!me) return null;

    // 1. 新宿駅（3枚公開→1枚選択）
    if (G.phase === 'shinjuku' && G.shinjukuState) {
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="新宿駅">
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">新宿駅 — 1枚選んで手札に加える</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        山札から公開されたカードから1枚を選びます。残りは捨て札になります。
                    </p>
                    <div className="ne-design-cards">
                        {G.shinjukuState.revealedCards.map((c, ci) => {
                            const def = getTokyoCardDef(c.defId);
                            const isSelected = pickedIdx === ci;
                            return (
                                <button
                                    key={c.uid}
                                    type="button"
                                    className="ne-design-card is-paper"
                                    data-selected={isSelected || undefined}
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                        soundManager.playSFX('click');
                                        setPickedIdx(isSelected ? null : ci);
                                    }}
                                >
                                    <img
                                        src={cardImgUrl(def.image)}
                                        alt={def.name}
                                        className="paper-card-face-image"
                                        draggable={false}
                                    />
                                    {isSelected && <span className="ne-design-card-check" aria-hidden="true">✓</span>}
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

    // 2. 霞が関（他プレイヤーのコスト4以下職場をコピー）
    if (G.phase === 'kasumigaseki' && G.kasumigasekiState) {
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="霞が関">
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">霞が関 — リーク実行する相手職場を選択</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        他プレイヤー所有のコスト4以下職場（使用済み可）の効果を自分の効果として実行します。
                    </p>
                    <div className="ne-design-cards">
                        {G.kasumigasekiState.targets.map((t, ti) => {
                            const def = getTokyoCardDef(t.defId);
                            const isSelected = pickedIdx === ti;
                            return (
                                <button
                                    key={`${t.ownerPid}-${t.buildingIndex}-${ti}`}
                                    type="button"
                                    className="ne-design-card is-paper"
                                    data-selected={isSelected || undefined}
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                        soundManager.playSFX('click');
                                        setPickedIdx(isSelected ? null : ti);
                                    }}
                                >
                                    <img
                                        src={cardImgUrl(def.image)}
                                        alt={def.name}
                                        className="paper-card-face-image"
                                        draggable={false}
                                    />
                                    <span style={{
                                        position: 'absolute', left: 3, bottom: 3, right: 3,
                                        background: 'rgba(15, 23, 26, 0.9)', color: '#f6d88b',
                                        fontSize: 10, fontWeight: 700, padding: '2px 4px', borderRadius: 4, textAlign: 'center',
                                    }}>
                                        {G.playerNames[t.ownerPid]} 所有
                                    </span>
                                    {isSelected && <span className="ne-design-card-check" aria-hidden="true">✓</span>}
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
                            リーク実行
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    // 3. 山手線（自社職場から労働者回収＋1ドロー）
    if (G.phase === 'yamanote' && G.yamanoteState) {
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="山手線">
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">山手線 — 再稼働する自社職場を選択</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        選んだ職場の労働者を手元に戻して再使用可能にし、建物カードを1枚引きます。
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
                                    className="ne-design-card is-paper"
                                    data-selected={isSelected || undefined}
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                        soundManager.playSFX('click');
                                        setPickedIdx(isSelected ? null : bi);
                                    }}
                                >
                                    <img
                                        src={cardImgUrl(def.image)}
                                        alt={def.name}
                                        className="paper-card-face-image"
                                        draggable={false}
                                    />
                                    {isSelected && <span className="ne-design-card-check" aria-hidden="true">✓</span>}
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
                            労働者を回収
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    // 4. 六本木ヒルズ（半額TOB買収）
    if (G.phase === 'roppongi' && G.roppongiState) {
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="六本木ヒルズ">
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">六本木ヒルズ — 買収する売却済み職場を選択</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        資産価値の半額（切上）を銀行へ支払い自社建物にします（当R使用不可）。
                    </p>
                    <div className="ne-design-cards">
                        {G.roppongiState.options.map(opt => {
                            const def = getTokyoCardDef(opt.defId);
                            const isSelected = pickedWpId === opt.workplaceId;
                            return (
                                <button
                                    key={opt.workplaceId}
                                    type="button"
                                    className="ne-design-card is-paper"
                                    data-selected={isSelected || undefined}
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                        soundManager.playSFX('click');
                                        setPickedWpId(isSelected ? null : opt.workplaceId);
                                    }}
                                >
                                    <img
                                        src={cardImgUrl(def.image)}
                                        alt={opt.name}
                                        className="paper-card-face-image"
                                        draggable={false}
                                    />
                                    <span style={{
                                        position: 'absolute', left: 3, bottom: 3, right: 3,
                                        background: 'rgba(15, 23, 26, 0.92)', color: '#f6d88b',
                                        fontSize: 10, fontWeight: 800, padding: '2px 4px', borderRadius: 4, textAlign: 'center',
                                    }}>
                                        ${opt.price} → {opt.vp}VP
                                    </span>
                                    {isSelected && <span className="ne-design-card-check" aria-hidden="true">✓</span>}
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
                            TOB買収する
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    // 5. タワマン再開発（解体→無料建設）
    if (G.phase === 'towaman' && G.towamanState) {
        const demolishIdx = G.towamanState.selectedDemolishIndex;
        const buildCandidates = demolishIdx !== null ? getTowamanBuildCandidates(me, demolishIdx) : [];
        return (
            <div className="ne-dialog-backdrop ne-design-backdrop" role="dialog" aria-modal="true" aria-label="タワマン再開発">
                <section className="ne-dialog ne-design-dialog">
                    <header className="ne-dialog-head">
                        <h2 className="ne-dialog-title">タワマン再開発 — 解体して無料建設</h2>
                    </header>
                    <p className="ne-dialog-desc ne-design-desc">
                        ① 解体する自社建物を選び、② 解体元の印刷コスト+3以下の手札を無料建設します。
                    </p>

                    <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', marginBottom: 10 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-light)', marginBottom: 4 }}>
                            ① 解体する建物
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
                                        className="ne-design-card is-paper"
                                        data-selected={isSelected || undefined}
                                        aria-pressed={isSelected}
                                        onClick={() => {
                                            soundManager.playSFX('click');
                                            setPickedHandIdx(null);
                                            moves.selectTowamanDemolish(bi);
                                        }}
                                    >
                                        <img
                                            src={cardImgUrl(def.image)}
                                            alt={def.name}
                                            className="paper-card-face-image"
                                            draggable={false}
                                        />
                                        <span style={{
                                            position: 'absolute', left: 3, bottom: 3, right: 3,
                                            background: 'rgba(15, 23, 26, 0.92)', color: '#f6d88b',
                                            fontSize: 10, fontWeight: 800, padding: '2px 4px', borderRadius: 4, textAlign: 'center',
                                        }}>
                                            上限C{def.cost + 3}
                                        </span>
                                        {isSelected && <span className="ne-design-card-check" aria-hidden="true">✓</span>}
                                    </button>
                                );
                            })}
                        </div>

                        {demolishIdx !== null && (
                            <>
                                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-light)', marginBottom: 4 }}>
                                    ② 無料建設する手札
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
                                                className="ne-design-card is-paper"
                                                data-selected={isSelected || undefined}
                                                aria-pressed={isSelected}
                                                onClick={() => {
                                                    soundManager.playSFX('click');
                                                    setPickedHandIdx(isSelected ? null : hi);
                                                }}
                                            >
                                                <img
                                                    src={cardImgUrl(def.image)}
                                                    alt={def.name}
                                                    className="paper-card-face-image"
                                                    draggable={false}
                                                />
                                                {isSelected && <span className="ne-design-card-check" aria-hidden="true">✓</span>}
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
                            再開発を実行
                        </button>
                    </div>
                </section>
            </div>
        );
    }

    return null;
}
