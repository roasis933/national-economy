import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BASE_CARD_DEFS } from './base_cards';
import { GLORY_CARD_DEFS } from './glory_cards';
import { MECENAT_CARD_DEFS } from './mecenat_cards';
import { TOKYO_CARD_DEFS, getTokyoVariableCostText } from './modes/tokyo/tokyoCards';
import type { CardDef, GameVersion } from './types';
import { getThemedCardImagePath } from './themeUtils';
import { Desk, Sheet, useOverlayBack } from './Desk';
import { soundManager } from './SoundManager';
import { IconSearch, TagFactory, TagFarm, TagLock } from './components/Icons';
import './CardGallery.css';

export type GalleryEdition = GameVersion | 'tokyo';

export type GalleryCard = {
    definition: CardDef;
    edition: GalleryEdition;
    order: number;
};

export const EDITION_ORDER: readonly GalleryEdition[] = ['base', 'mecenat', 'glory', 'tokyo'] as const;

export const EDITION_LABELS: Record<GalleryEdition, string> = {
    base: '基本版',
    mecenat: 'メセナ',
    glory: 'グローリー',
    tokyo: 'トウキョウ',
};

const TOKYO_AS_CARD_DEFS: CardDef[] = TOKYO_CARD_DEFS.map(d => ({
    id: d.id,
    name: d.name,
    cost: d.cost,
    vp: d.vp,
    copies: d.copies,
    tags: d.tags,
    unsellable: d.unsellable,
    consumeOnUse: false,
    effectText: d.effectText,
    image: d.image,
}));

export const EDITION_CARDS: Record<GalleryEdition, GalleryCard[]> = {
    base: BASE_CARD_DEFS.map((definition, order) => ({ definition, edition: 'base', order })),
    mecenat: MECENAT_CARD_DEFS.map((definition, order) => ({ definition, edition: 'mecenat', order })),
    glory: GLORY_CARD_DEFS.map((definition, order) => ({ definition, edition: 'glory', order })),
    tokyo: TOKYO_AS_CARD_DEFS.map((definition, order) => ({ definition, edition: 'tokyo', order })),
};

type SortKey = 'cost' | 'vp' | 'set' | 'name';
type CategoryFilter = 'all' | 'farm' | 'factory' | 'unsellable' | 'other';
type SpecialFilter = 'all' | 'variable_cost' | 'two_workers';
type ViewMode = 'grid' | 'list';

const SORT_LABELS: Record<SortKey, string> = {
    cost: 'コスト順',
    vp: '勝利点順',
    set: '収録順',
    name: '名前順',
};

function playClick() {
    try {
        soundManager.playSFX('click');
    } catch {
        // 音声再生できない環境でも操作は継続する
    }
}

/** 建設コスト割引（変動コスト）の正確な説明。対象外カードは null */
export function getVariableCostText(card: CardDef): string | null {
    switch (card.id) {
        case 'gl_steam_factory':
            return '勝利点カード2枚以上で建設コスト-1（コスト1）';
        case 'gl_refinery':
            return '勝利点カード3枚以上で建設コスト-2（コスト3）';
        case 'gl_greenhouse':
            return '勝利点カード4枚以上で建設コスト-2（コスト4）';
        case 'gl_locomotive_factory':
            return '勝利点カード5枚以上で建設コスト-3（コスト4）';
        case 'mc_cathedral':
            return '勝利点カード5枚以上で建設コスト-4（コスト6）';
        case 'mc_food_factory':
            return '農業の建物を所有していれば建設コスト-1（コスト1）';
        case 'mc_industrial_park':
            return '所有する工業の建物1つにつき建設コスト-1（最小0）';
        default: {
            const tk = TOKYO_CARD_DEFS.find(d => d.id === card.id);
            return tk ? getTokyoVariableCostText(tk) : null;
        }
    }
}

export function hasVariableConstructionCost(card: CardDef): boolean {
    return getVariableCostText(card) !== null;
}

function isNonPlaceable(card: CardDef): boolean {
    // 焼畑は売却不可だが労働者を配置できる
    return card.unsellable && card.id !== 'slash_burn';
}

function cardSearchHaystack(card: CardDef, edition: GalleryEdition): string {
    const tokens: string[] = [card.name, card.id, card.effectText];
    if (card.tags.includes('farm')) tokens.push('農業', '農園');
    if (card.tags.includes('factory')) tokens.push('工業', '工場');
    if (card.unsellable) tokens.push('売却不可', ...(edition === 'mecenat' ? ['施設'] : []));
    if (card.consumeOnUse) tokens.push('使い捨て');
    if ((card.workerReq ?? 1) > 1) tokens.push('労働者2体', '2体');
    const discount = getVariableCostText(card);
    if (discount) tokens.push('変動コスト', discount);
    return tokens.join(' ').normalize('NFKC').toLowerCase();
}

export function CardArt({
    card,
    preview = false,
    className,
}: {
    card: CardDef;
    preview?: boolean;
    className?: string;
}) {
    const [failedPath, setFailedPath] = useState<string>();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailedPath(undefined);
        setFailed(false);
    }, [card.id]);

    const isTokyoCard = card.id.startsWith('tk_');
    const themedPath = isTokyoCard
        ? card.image
        : card.image && getThemedCardImagePath(
            card.image,
            {
                defId: card.id,
                paperVariant: card.id === 'gl_automaton' ? '01' : undefined,
            },
            'paper',
        );
    const path = failedPath === themedPath ? card.image : themedPath;

    return (
        <div className={className ? `cg-art ${className}` : 'cg-art'}>
            {path && !failed ? (
                <img
                    src={`${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`}
                    alt=""
                    draggable={false}
                    loading={preview ? 'eager' : 'lazy'}
                    decoding="async"
                    onError={() => {
                        if (path === themedPath && path !== card.image) setFailedPath(path);
                        else setFailed(true);
                    }}
                />
            ) : (
                <span className="cg-art-fallback">
                    <b>{card.name}</b>
                    <span>コスト {card.cost} / {card.vp}点</span>
                </span>
            )}
        </div>
    );
}

function CardTagChips({ card, edition }: { card: CardDef; edition: GalleryEdition }) {
    const items: { key: string; className: string; label: string; icon?: 'farm' | 'factory' | 'lock' }[] = [];
    if (card.tags.includes('farm')) {
        items.push({ key: 'farm', className: 'cg-tag cg-tag-farm', label: '農業', icon: 'farm' });
    }
    if (card.tags.includes('factory')) {
        items.push({ key: 'factory', className: 'cg-tag cg-tag-factory', label: '工業', icon: 'factory' });
    }
    if (card.unsellable) {
        items.push({
            key: 'lock',
            className: 'cg-tag cg-tag-lock',
            label: edition === 'mecenat' ? '施設・売却不可' : '売却不可',
            icon: 'lock',
        });
    }
    if (isNonPlaceable(card)) {
        items.push({ key: 'noplace', className: 'cg-tag cg-tag-special', label: '配置不可' });
    }
    if ((card.workerReq ?? 1) > 1) {
        items.push({ key: 'workers', className: 'cg-tag cg-tag-special', label: `労働者${card.workerReq}体` });
    }
    if (card.consumeOnUse) {
        items.push({ key: 'consume', className: 'cg-tag cg-tag-special', label: '使い捨て' });
    }
    if (items.length === 0) return null;

    return (
        <div className="cg-list-tags">
            {items.map(item => (
                <span key={item.key} className={item.className}>
                    {item.icon === 'farm' && <TagFarm size={12} />}
                    {item.icon === 'factory' && <TagFactory size={12} />}
                    {item.icon === 'lock' && <TagLock size={12} />}
                    {item.label}
                </span>
            ))}
        </div>
    );
}

/** 再利用可能な暗幕カード拡大詳細モーダル（左右スワイプ・戻る操作対応） */
export function CardDetailModal({
    cards,
    index,
    onChangeIndex,
    onClose,
}: {
    cards: readonly GalleryCard[];
    index: number | null;
    onChangeIndex: (nextIndex: number) => void;
    onClose: () => void;
}) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [dragX, setDragX] = useState(0);
    const swipeRef = useRef<{
        offset: number;
        startX: number;
        startY: number;
        axis: 'x' | 'y' | null;
        active: boolean;
    }>({ offset: 0, startX: 0, startY: 0, axis: null, active: false });

    const safeIndex = index !== null && index >= 0 && index < cards.length ? index : null;
    const isOpen = safeIndex !== null;
    const current = isOpen ? cards[safeIndex] : null;
    const detail = current?.definition ?? null;

    useOverlayBack(isOpen, onClose);

    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (isOpen && !dialog.open) {
            dialog.showModal();
            dialog.querySelector<HTMLElement>('#cg-detail-title')?.focus({preventScroll:true});
        }
        else if (!isOpen && dialog.open) dialog.close();
    }, [isOpen]);

    useEffect(() => {
        setDragX(0);
    }, [safeIndex]);

    const goPrev = useCallback(() => {
        if (safeIndex === null || safeIndex <= 0) return;
        playClick();
        onChangeIndex(safeIndex - 1);
    }, [safeIndex, onChangeIndex]);

    const goNext = useCallback(() => {
        if (safeIndex === null || safeIndex >= cards.length - 1) return;
        playClick();
        onChangeIndex(safeIndex + 1);
    }, [safeIndex, cards.length, onChangeIndex]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'ArrowLeft') {
                event.preventDefault();
                goPrev();
            } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                goNext();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, goPrev, goNext]);

    const handleTouchStart = (event: React.TouchEvent) => {
        if (event.touches.length !== 1) {
            swipeRef.current.active = false;
            return;
        }
        const touch = event.touches[0];
        swipeRef.current = {
            offset: 0, startX: touch.clientX,
            startY: touch.clientY,
            axis: null,
            active: true,
        };
    };

    const handleTouchMove = (event: React.TouchEvent) => {
        const s = swipeRef.current;
        if (!s.active || event.touches.length !== 1 || safeIndex === null) return;
        const touch = event.touches[0];
        const dx = touch.clientX - s.startX;
        const dy = touch.clientY - s.startY;
        if (s.axis === null) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            s.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
        }
        if (s.axis !== 'x') return;
        const atStart = safeIndex === 0 && dx > 0;
        const atEnd = safeIndex === cards.length - 1 && dx < 0;
        const damped = (atStart || atEnd) ? dx * 0.28 : Math.max(-130, Math.min(130, dx * 0.65));
        s.offset = damped;
        setDragX(damped);
    };

    const handleTouchEnd = () => {
        const s = swipeRef.current;
        swipeRef.current.active = false;
        if (s.axis === 'x') {
            if (s.offset <= -42) goNext();
            else if (s.offset >= 42) goPrev();
        }
        setDragX(0);
    };

    const discountText = detail ? getVariableCostText(detail) : null;
    // 効果本文に `*割引条件` が含まれている場合、詳細モーダルでの注釈二重表示を防ぐ
    const { modalEffectText, showModalDiscount } = (() => {
        if (!detail) return { modalEffectText: '', showModalDiscount: false };
        const raw = detail.effectText.trim();
        if (!discountText || !raw.startsWith('*')) {
            return { modalEffectText: raw, showModalDiscount: Boolean(discountText) };
        }
        const parts = raw.split(' / ').map(s => s.trim()).filter(Boolean);
        const bodyParts = parts.filter(p => !p.startsWith('*'));
        if (bodyParts.length > 0) {
            return { modalEffectText: bodyParts.join(' / '), showModalDiscount: true };
        }
        // 東京スカイツリー・大聖堂のように `*` 割引条件のみのカードは空本文にせずそのまま表示し、重複注釈は出さない
        return { modalEffectText: raw, showModalDiscount: false };
    })();

    return (
        <dialog
            ref={dialogRef}
            className="cg-modal"
            aria-labelledby={detail ? 'cg-detail-title' : undefined}
            onCancel={event => {
                event.preventDefault();
                playClick();
                onClose();
            }}
            onClick={event => {
                if (event.target === event.currentTarget) {
                    playClick();
                    onClose();
                }
            }}
        >
            {current && detail && safeIndex !== null && (
                <div
                    className="cg-modal-shell"
                    onClick={event => {
                        if (event.target === event.currentTarget) {
                            playClick();
                            onClose();
                        }
                    }}
                >
                    <div
                        className="cg-modal-top"
                        onClick={event => {
                            if (event.target === event.currentTarget) {
                                playClick();
                                onClose();
                            }
                        }}
                    >
                        <div className="cg-modal-meta">
                            <span className="cg-modal-edition">{EDITION_LABELS[current.edition]}</span>
                            <span>{safeIndex + 1} / {cards.length}</span>
                        </div>
                        <button
                            type="button"
                            className="cg-modal-close"
                            aria-label="閉じる"
                            onClick={() => {
                                playClick();
                                onClose();
                            }}
                        >
                            ×
                        </button>
                    </div>

                    <div
                        className="cg-modal-stage"
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        onTouchCancel={handleTouchEnd}
                        onClick={event => {
                            if (event.target === event.currentTarget) {
                                playClick();
                                onClose();
                            }
                        }}
                    >
                        <button
                            type="button"
                            className="cg-modal-nav"
                            aria-label="前のカード"
                            disabled={safeIndex <= 0}
                            onClick={goPrev}
                        >
                            ‹
                        </button>

                        <div
                            className="cg-modal-card-wrap"
                            style={{
                                transform: dragX ? `translateX(${dragX}px)` : undefined,
                                transition: dragX ? 'none' : 'transform 160ms ease-out',
                            }}
                            onClick={event => {
                                if (event.target === event.currentTarget) {
                                    playClick();
                                    onClose();
                                }
                            }}
                        >
                            <div className="cg-modal-card">
                                <CardArt key={detail.id} card={detail} preview />
                            </div>
                        </div>

                        <button
                            type="button"
                            className="cg-modal-nav"
                            aria-label="次のカード"
                            disabled={safeIndex >= cards.length - 1}
                            onClick={goNext}
                        >
                            ›
                        </button>
                    </div>

                    <article className="cg-modal-info">
                        <div className="cg-modal-heading">
                            <h2 id="cg-detail-title" tabIndex={-1}>{detail.name}</h2>
                        </div>
                        <dl className="cg-modal-stats">
                            <div>
                                <dt>コスト</dt>
                                <dd>{detail.cost}{discountText ? '*' : ''}</dd>
                            </div>
                            <div>
                                <dt>勝利点</dt>
                                <dd>{detail.vp}点</dd>
                            </div>
                            <div>
                                <dt>収録枚数</dt>
                                <dd>{detail.copies}枚</dd>
                            </div>
                        </dl>
                        <p className="cg-modal-effect">{modalEffectText}</p>
                        {showModalDiscount && discountText && <p className="cg-modal-discount">* {discountText}</p>}
                        <div className="cg-modal-notes">
                            <CardTagChips card={detail} edition={current.edition} />
                        </div>
                        {cards.length > 1 && (
                            <p className="cg-modal-hint">左右スワイプで前後のカードへ</p>
                        )}
                    </article>
                </div>
            )}
        </dialog>
    );
}

export function CardGallery({
    onBack,
    initialEdition = 'base',
}: {
    onBack: () => void;
    initialEdition?: GalleryEdition;
}) {
    const [edition, setEdition] = useState<GalleryEdition>(initialEdition);
    const [viewMode, setViewMode] = useState<ViewMode>('grid');
    const [query, setQuery] = useState('');
    const [sortKey, setSortKey] = useState<SortKey>('cost');
    const [category, setCategory] = useState<CategoryFilter>('all');
    const [selectedCost, setSelectedCost] = useState<number | null>(null);
    const [special, setSpecial] = useState<SpecialFilter>('all');
    const [filterOpen, setFilterOpen] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

    const rootRef = useRef<HTMLDivElement>(null);
    const restoreRef = useRef<{ scrollTop: number; openedCardId: string } | null>(null);

    const editionCards = EDITION_CARDS[edition];
    const totalCopies = useMemo(
        () => editionCards.reduce((sum, item) => sum + item.definition.copies, 0),
        [editionCards],
    );

    const availableCosts = useMemo(
        () => [...new Set(editionCards.map(item => item.definition.cost))].sort((a, b) => a - b),
        [editionCards],
    );

    const hasAnyVariableCost = useMemo(
        () => editionCards.some(item => hasVariableConstructionCost(item.definition)),
        [editionCards],
    );

    const hasAnyTwoWorkers = useMemo(
        () => editionCards.some(item => (item.definition.workerReq ?? 1) > 1),
        [editionCards],
    );

    const queryKey = query.normalize('NFKC').trim().toLowerCase();

    const filteredCards = useMemo(() => {
        const list = editionCards.filter(({ definition, edition: cardEdition }) => {
            if (queryKey && !cardSearchHaystack(definition, cardEdition).includes(queryKey)) {
                return false;
            }
            if (selectedCost !== null && definition.cost !== selectedCost) {
                return false;
            }
            if (category === 'farm' && !definition.tags.includes('farm')) return false;
            if (category === 'factory' && !definition.tags.includes('factory')) return false;
            if (category === 'unsellable' && !definition.unsellable) return false;
            if (category === 'other' && (definition.tags.length > 0 || definition.unsellable)) return false;

            if (special === 'variable_cost' && !hasVariableConstructionCost(definition)) return false;
            if (special === 'two_workers' && (definition.workerReq ?? 1) <= 1) return false;

            return true;
        });

        const sorted = [...list];
        if (sortKey === 'cost') {
            sorted.sort((a, b) =>
                a.definition.cost - b.definition.cost ||
                a.definition.vp - b.definition.vp ||
                a.definition.name.localeCompare(b.definition.name, 'ja'));
        } else if (sortKey === 'vp') {
            sorted.sort((a, b) =>
                b.definition.vp - a.definition.vp ||
                a.definition.cost - b.definition.cost ||
                a.definition.name.localeCompare(b.definition.name, 'ja'));
        } else if (sortKey === 'name') {
            sorted.sort((a, b) => a.definition.name.localeCompare(b.definition.name, 'ja'));
        } else {
            sorted.sort((a, b) => a.order - b.order);
        }
        return sorted;
    }, [editionCards, queryKey, selectedCost, category, special, sortKey]);

    const otherEditionMatches = useMemo(() => {
        if (!queryKey) return [];
        return EDITION_ORDER.filter(ed => ed !== edition)
            .map(ed => ({
                edition: ed,
                count: EDITION_CARDS[ed].filter(item =>
                    cardSearchHaystack(item.definition, ed).includes(queryKey),
                ).length,
            }))
            .filter(entry => entry.count > 0);
    }, [edition, queryKey]);

    const activeFilterCount =
        (category !== 'all' ? 1 : 0) +
        (selectedCost !== null ? 1 : 0) +
        (special !== 'all' ? 1 : 0) +
        (sortKey !== 'cost' ? 1 : 0);

    const switchEdition = (nextEdition: GalleryEdition) => {
        if (nextEdition === edition) return;
        playClick();
        setEdition(nextEdition);
        setSelectedIndex(null);
        const nextCards = EDITION_CARDS[nextEdition];
        if (selectedCost !== null && !nextCards.some(c => c.definition.cost === selectedCost)) {
            setSelectedCost(null);
        }
        if (special === 'variable_cost' && !nextCards.some(c => hasVariableConstructionCost(c.definition))) {
            setSpecial('all');
        }
        if (special === 'two_workers' && !nextCards.some(c => (c.definition.workerReq ?? 1) > 1)) {
            setSpecial('all');
        }
    };

    const resetFilters = () => {
        playClick();
        setSortKey('cost');
        setCategory('all');
        setSelectedCost(null);
        setSpecial('all');
    };

    const openDetail = (index: number) => {
        playClick();
        const deskEl = rootRef.current?.closest('.desk') as HTMLElement | null;
        restoreRef.current = {
            scrollTop: deskEl?.scrollTop ?? 0,
            openedCardId: filteredCards[index].definition.id,
        };
        setSelectedIndex(index);
    };

    const closeDetail = useCallback(() => {
        const closingCardId = selectedIndex !== null ? filteredCards[selectedIndex]?.definition.id : undefined;
        setSelectedIndex(null);

        const saved = restoreRef.current;
        restoreRef.current = null;
        requestAnimationFrame(() => {
            const root = rootRef.current;
            if (!root) return;
            const deskEl = root.closest('.desk') as HTMLElement | null;
            const targetId = closingCardId ?? saved?.openedCardId;
            const button = targetId
                ? root.querySelector<HTMLButtonElement>(`button[data-card-id="${CSS.escape(targetId)}"]`)
                : null;

            if (saved && targetId === saved.openedCardId && deskEl) {
                deskEl.scrollTop = saved.scrollTop;
                button?.focus({ preventScroll: true });
            } else if (button) {
                button.scrollIntoView({ block: 'nearest', behavior: 'instant' });
                button.focus({ preventScroll: true });
            }
        });
    }, [selectedIndex, filteredCards]);

    const categoryLabel = (cat: CategoryFilter) => {
        switch (cat) {
            case 'all': return 'すべて';
            case 'farm': return '農業';
            case 'factory': return '工業';
            case 'unsellable': return edition === 'mecenat' ? '施設（売却不可）' : '売却不可';
            case 'other': return 'その他';
        }
    };

    return (
        <Desk title="カード一覧" onBack={onBack}>
            <div className="cg-root" ref={rootRef}>
                <div className="cg-editions" role="group" aria-label="収録作品">
                    {EDITION_ORDER.map(key => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={edition === key}
                            onClick={() => switchEdition(key)}
                        >
                            {EDITION_LABELS[key]}
                        </button>
                    ))}
                </div>

                <div className="cg-search-wrap">
                    <span className="cg-search-icon" aria-hidden="true">
                        <IconSearch size={18} />
                    </span>
                    <input
                        type="search"
                        className="cg-search"
                        aria-label="カードを検索"
                        placeholder="カード名・効果で検索"
                        value={query}
                        onChange={event => setQuery(event.target.value)}
                    />
                    {query && (
                        <button
                            type="button"
                            className="cg-search-clear"
                            aria-label="検索をクリア"
                            onClick={() => {
                                playClick();
                                setQuery('');
                            }}
                        >
                            ×
                        </button>
                    )}
                </div>

                <div className="cg-toolbar">
                    <div className="cg-view-switch" role="group" aria-label="表示形式">
                        <button
                            type="button"
                            aria-pressed={viewMode === 'grid'}
                            onClick={() => {
                                if (viewMode !== 'grid') playClick();
                                setViewMode('grid');
                            }}
                        >
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                                <rect x="1" y="1" width="4" height="6" rx="1" />
                                <rect x="6" y="1" width="4" height="6" rx="1" />
                                <rect x="11" y="1" width="4" height="6" rx="1" />
                                <rect x="1" y="9" width="4" height="6" rx="1" />
                                <rect x="6" y="9" width="4" height="6" rx="1" />
                                <rect x="11" y="9" width="4" height="6" rx="1" />
                            </svg>
                            図鑑
                        </button>
                        <button
                            type="button"
                            aria-pressed={viewMode === 'list'}
                            onClick={() => {
                                if (viewMode !== 'list') playClick();
                                setViewMode('list');
                            }}
                        >
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                                <rect x="1" y="2" width="3.5" height="3.5" rx="0.8" />
                                <rect x="6" y="2.8" width="9" height="2" rx="1" />
                                <rect x="1" y="6.5" width="3.5" height="3.5" rx="0.8" />
                                <rect x="6" y="7.3" width="9" height="2" rx="1" />
                                <rect x="1" y="11" width="3.5" height="3.5" rx="0.8" />
                                <rect x="6" y="11.8" width="9" height="2" rx="1" />
                            </svg>
                            リスト
                        </button>
                    </div>

                    <button
                        type="button"
                        className="cg-filter-trigger"
                        data-active={activeFilterCount > 0}
                        onClick={() => {
                            playClick();
                            setFilterOpen(true);
                        }}
                    >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                            <line x1="2" y1="4" x2="14" y2="4" />
                            <line x1="4" y1="8" x2="12" y2="8" />
                            <line x1="6.5" y1="12" x2="9.5" y2="12" />
                        </svg>
                        絞込・並替
                        {activeFilterCount > 0 && (
                            <span className="cg-filter-badge">{activeFilterCount}</span>
                        )}
                    </button>
                </div>

                <div className="cg-meta-bar" role="status">
                    <span>
                        {filteredCards.length === editionCards.length
                            ? `${editionCards.length}種・全${totalCopies}枚`
                            : `${filteredCards.length} / ${editionCards.length}種`}
                        {` ・ ${SORT_LABELS[sortKey]}`}
                    </span>

                    {activeFilterCount > 0 && (
                        <div className="cg-active-chips">
                            {category !== 'all' && <span className="cg-chip-pill">{categoryLabel(category)}</span>}
                            {selectedCost !== null && <span className="cg-chip-pill">コスト {selectedCost}</span>}
                            {special === 'variable_cost' && <span className="cg-chip-pill">変動コスト</span>}
                            {special === 'two_workers' && <span className="cg-chip-pill">労働者2体</span>}
                            <button type="button" className="cg-chip-reset" onClick={resetFilters}>
                                解除
                            </button>
                        </div>
                    )}
                </div>

                {otherEditionMatches.length > 0 && (
                    <div className="cg-other-editions">
                        <span>他の作品にも一致：</span>
                        {otherEditionMatches.map(match => (
                            <button
                                key={match.edition}
                                type="button"
                                className="cg-other-edition-btn"
                                onClick={() => switchEdition(match.edition)}
                            >
                                {EDITION_LABELS[match.edition]}（{match.count}）
                            </button>
                        ))}
                    </div>
                )}

                {filteredCards.length === 0 ? (
                    <div className="cg-empty">
                        <p>条件に一致するカードがありません。</p>
                        {(query || activeFilterCount > 0) && (
                            <button
                                type="button"
                                className="desk-secondary"
                                onClick={() => {
                                    setQuery('');
                                    resetFilters();
                                }}
                            >
                                検索・絞り込みをリセット
                            </button>
                        )}
                    </div>
                ) : viewMode === 'grid' ? (
                    <ul className="cg-grid">
                        {filteredCards.map((card, index) => (
                            <li key={card.definition.id}>
                                <button
                                    type="button"
                                    className="cg-grid-item"
                                    data-card-id={card.definition.id}
                                    aria-label={card.definition.name}
                                    onClick={() => openDetail(index)}
                                >
                                    <CardArt card={card.definition} />
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <ul className="cg-list">
                        {filteredCards.map((card, index) => {
                            const def = card.definition;
                            const isVariable = hasVariableConstructionCost(def);
                            return (
                                <li key={def.id}>
                                    <button
                                        type="button"
                                        className="cg-list-btn"
                                        data-card-id={def.id}
                                        aria-label={def.name}
                                        onClick={() => openDetail(index)}
                                    >
                                        <div className="cg-list-thumb">
                                            <CardArt card={def} />
                                        </div>
                                        <div className="cg-list-body">
                                            <div className="cg-list-head">
                                                <span className="cg-list-name">{def.name}</span>
                                                <span className="cg-list-stats">
                                                    <span className="cg-stat-cost">コスト {def.cost}{isVariable ? '*' : ''}</span>
                                                    <span className="cg-stat-vp">{def.vp}点</span>
                                                    <span className="cg-stat-copies">×{def.copies}</span>
                                                </span>
                                            </div>
                                            <CardTagChips card={def} edition={card.edition} />
                                            <p className="cg-list-effect">{def.effectText}</p>
                                        </div>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {filterOpen && (
                <Sheet title="絞り込み・並べ替え" onClose={() => setFilterOpen(false)}>
                    <div className="cg-sheet-group">
                        <h3 className="desk-section">並べ替え</h3>
                        <div className="cg-option-grid" role="group" aria-label="並べ替え">
                            {(['cost', 'vp', 'set', 'name'] as const).map(key => (
                                <button
                                    key={key}
                                    type="button"
                                    className="cg-option-btn"
                                    aria-pressed={sortKey === key}
                                    onClick={() => {
                                        playClick();
                                        setSortKey(key);
                                    }}
                                >
                                    {SORT_LABELS[key]}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="cg-sheet-group">
                        <h3 className="desk-section">カテゴリ</h3>
                        <div className="cg-option-grid" role="group" aria-label="カテゴリ">
                            {(['all', 'farm', 'factory', 'unsellable', 'other'] as const).map(cat => (
                                <button
                                    key={cat}
                                    type="button"
                                    className="cg-option-btn"
                                    aria-pressed={category === cat}
                                    onClick={() => {
                                        playClick();
                                        setCategory(cat);
                                    }}
                                >
                                    {categoryLabel(cat)}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="cg-sheet-group">
                        <h3 className="desk-section">建設コスト</h3>
                        <div className="cg-option-grid" role="group" aria-label="建設コスト">
                            <button
                                type="button"
                                className="cg-option-btn"
                                aria-pressed={selectedCost === null}
                                onClick={() => {
                                    playClick();
                                    setSelectedCost(null);
                                }}
                            >
                                すべて
                            </button>
                            {availableCosts.map(cost => (
                                <button
                                    key={cost}
                                    type="button"
                                    className="cg-option-btn"
                                    aria-pressed={selectedCost === cost}
                                    onClick={() => {
                                        playClick();
                                        setSelectedCost(prev => (prev === cost ? null : cost));
                                    }}
                                >
                                    {cost}
                                </button>
                            ))}
                        </div>
                    </div>

                    {(hasAnyVariableCost || hasAnyTwoWorkers) && (
                        <div className="cg-sheet-group">
                            <h3 className="desk-section">特徴</h3>
                            <div className="cg-option-grid" role="group" aria-label="特徴">
                                <button
                                    type="button"
                                    className="cg-option-btn"
                                    aria-pressed={special === 'all'}
                                    onClick={() => {
                                        playClick();
                                        setSpecial('all');
                                    }}
                                >
                                    指定なし
                                </button>
                                {hasAnyVariableCost && (
                                    <button
                                        type="button"
                                        className="cg-option-btn"
                                        aria-pressed={special === 'variable_cost'}
                                        onClick={() => {
                                            playClick();
                                            setSpecial(prev => (prev === 'variable_cost' ? 'all' : 'variable_cost'));
                                        }}
                                    >
                                        変動コスト（*）
                                    </button>
                                )}
                                {hasAnyTwoWorkers && (
                                    <button
                                        type="button"
                                        className="cg-option-btn"
                                        aria-pressed={special === 'two_workers'}
                                        onClick={() => {
                                            playClick();
                                            setSpecial(prev => (prev === 'two_workers' ? 'all' : 'two_workers'));
                                        }}
                                    >
                                        労働者2体配置
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="cg-sheet-actions">
                        <button type="button" className="desk-secondary" onClick={resetFilters}>
                            リセット
                        </button>
                        <button
                            type="button"
                            className="desk-primary"
                            onClick={() => {
                                playClick();
                                setFilterOpen(false);
                            }}
                        >
                            {filteredCards.length}種を表示
                        </button>
                    </div>
                </Sheet>
            )}

            <CardDetailModal
                cards={filteredCards}
                index={selectedIndex}
                onChangeIndex={setSelectedIndex}
                onClose={closeDetail}
            />
        </Desk>
    );
}
