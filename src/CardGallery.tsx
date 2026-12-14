import { useEffect, useRef, useState } from 'react';
import { BASE_CARD_DEFS } from './base_cards';
import { GLORY_CARD_DEFS } from './glory_cards';
import { MECENAT_CARD_DEFS } from './mecenat_cards';
import type { CardDef } from './types';
import { getThemedCardImagePath } from './themeUtils';
import { FullscreenToggleButton } from './components/FullscreenToggleButton';

const EDITIONS = { all: 'すべて', base: '基本版', mecenat: 'メセナ', glory: 'グローリー' } as const;
type Edition = keyof typeof EDITIONS;
type GalleryCard = { definition: CardDef; edition: Exclude<Edition, 'all'> };

const CARDS: GalleryCard[] = [
    ...BASE_CARD_DEFS.map(definition => ({ definition, edition: 'base' as const })),
    ...MECENAT_CARD_DEFS.map(definition => ({ definition, edition: 'mecenat' as const })),
    ...GLORY_CARD_DEFS.map(definition => ({ definition, edition: 'glory' as const })),
];

function CardArt({ card, preview = false }: { card: CardDef; preview?: boolean }) {
    const [failedPath, setFailedPath] = useState<string>();
    const [failed, setFailed] = useState(false);
    const themedPath = card.image && getThemedCardImagePath(card.image, {
        defId: card.id,
        paperVariant: card.id === 'gl_automaton' ? '01' : undefined,
    }, 'paper');
    const path = failedPath === themedPath ? card.image : themedPath;
    return (
        <div className="gallery-art">
            {path && !failed ? (
                <img src={`${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`} alt=""
                    loading={preview ? 'eager' : 'lazy'} decoding="async" onError={() => {
                        if (path === themedPath && path !== card.image) setFailedPath(path);
                        else setFailed(true);
                    }} />
            ) : <span className="gallery-card-caption">
                <b>{card.name}</b>
                <span>コスト {card.cost} · {card.vp} VP</span>
            </span>}
        </div>
    );
}

export function CardGallery({ onBack }: { onBack: () => void }) {
    const [edition, setEdition] = useState<Edition>('all');
    const [query, setQuery] = useState('');
    const [sortByCost, setSortByCost] = useState(true);
    const [showImages, setShowImages] = useState(true);
    const [selected, setSelected] = useState<GalleryCard | null>(null);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const queryKey = query.normalize('NFKC').trim().toLowerCase();
    const cards = CARDS.filter(({ definition, edition: cardEdition }) =>
        (edition === 'all' || edition === cardEdition) && [definition.name, definition.id, definition.effectText]
            .some(value => value.normalize('NFKC').toLowerCase().includes(queryKey)));
    if (sortByCost) cards.sort((a, b) => a.definition.cost - b.definition.cost || a.definition.name.localeCompare(b.definition.name, 'ja'));

    useEffect(() => {
        const dialog = dialogRef.current;
        if (selected && dialog && !dialog.open) dialog.showModal();
    }, [selected]);

    const detail = selected?.definition;
    return (
        <main className="front-desk gallery-screen">
            <header className="gallery-header">
                <div className="gallery-title">
                    <button type="button" className="front-button" onClick={onBack}>タイトルへ</button>
                    <h1>カード一覧</h1>
                    <span className="gallery-count" role="status">{cards.length}種</span>
                    <FullscreenToggleButton className="gallery-fullscreen" />
                </div>
                <div className="gallery-controls">
                    <div className="gallery-editions" role="group" aria-label="収録セット">
                        {(Object.keys(EDITIONS) as Edition[]).map(key => (
                            <button key={key} type="button" className="front-button" aria-pressed={edition === key}
                                onClick={() => setEdition(key)}>{EDITIONS[key]}</button>
                        ))}
                    </div>
                    <div className="gallery-search-wrap">
                        <input type="search" aria-label="カードを検索" placeholder="名前・効果で検索"
                            value={query} onChange={event => setQuery(event.target.value)} />
                        {query && (
                            <button type="button" className="gallery-search-clear" aria-label="検索をクリア"
                                onClick={() => setQuery('')}>×</button>
                        )}
                    </div>
                    <label className="gallery-order">
                        <select aria-label="並び順" value={sortByCost ? 'cost' : 'set'}
                            onChange={event => setSortByCost(event.target.value === 'cost')}>
                            <option value="cost">コスト順</option>
                            <option value="set">収録順</option>
                        </select>
                    </label>
                    <button type="button" className="front-button" aria-pressed={!showImages}
                        onClick={() => setShowImages(visible => !visible)}>テキスト表示</button>
                </div>
            </header>

            <div className="gallery-results">
                {cards.length === 0 && <p className="gallery-empty">一致するカードがありません。</p>}
                <ul className={`gallery-grid${showImages ? '' : ' gallery-grid-text'}`}>
                    {cards.map(card => (
                        <li key={card.definition.id}>
                            <button type="button" className="gallery-card" aria-label={card.definition.name} onClick={() => setSelected(card)}>
                                {showImages ? <CardArt card={card.definition} /> : <>
                                <span className="gallery-card-caption">
                                    <b>{card.definition.name}</b>
                                    <span>コスト {card.definition.cost} · {card.definition.vp} VP</span>
                                </span>
                                <span className="gallery-card-effect">{card.definition.effectText}</span>
                                </>}
                            </button>
                        </li>
                    ))}
                </ul>
            </div>

            <dialog ref={dialogRef} className="gallery-dialog" aria-labelledby="gallery-card-name"
                onClose={() => setSelected(null)} onClick={event => {
                    if (event.target === event.currentTarget) dialogRef.current?.close();
                }}>
                {selected && detail && (
                    <article className={`gallery-detail${showImages ? '' : ' gallery-detail-text'}`}>
                        {showImages && <CardArt key={detail.id} card={detail} preview />}
                        <div className="gallery-detail-info">
                            <div className="gallery-detail-heading">
                                <div><span>{EDITIONS[selected.edition]}</span><h2 id="gallery-card-name" className={showImages ? 'sr-only' : undefined}>{detail.name}</h2></div>
                                <button type="button" className="front-button" autoFocus onClick={() => dialogRef.current?.close()}>閉じる</button>
                            </div>
                            <dl className="gallery-card-stats">
                                {(!showImages || !detail.image) && <>
                                    <div><dt>{detail.variableCostType ? '基本コスト' : '建設コスト'}</dt><dd>{detail.cost}</dd></div>
                                    <div><dt>得点</dt><dd>{detail.vp} VP</dd></div>
                                </>}
                                <div><dt>収録枚数</dt><dd>{detail.copies}枚</dd></div>
                            </dl>
                            <p className="gallery-effect">{detail.effectText}</p>
                            <div className="gallery-card-notes">
                                {detail.variableCostType === 'vp_token' && <span>勝利点カードが{detail.variableCostParam}枚以上で建設コスト軽減</span>}
                                {detail.variableCostType === 'has_farm' && <span>農業の建物を所有していれば建設コスト-1</span>}
                                {detail.variableCostType === 'per_factory' && <span>所有する工業の建物1つにつき建設コスト-1</span>}
                                {detail.tags.includes('farm') && <span>農業</span>}
                                {detail.tags.includes('factory') && <span>工業</span>}
                                {detail.unsellable && <span>売却不可</span>}
                                {detail.consumeOnUse && <span>使い捨て</span>}
                                {(detail.workerReq ?? 1) > 1 && <span>労働者 {detail.workerReq}人</span>}
                            </div>
                        </div>
                    </article>
                )}
            </dialog>
        </main>
    );
}
