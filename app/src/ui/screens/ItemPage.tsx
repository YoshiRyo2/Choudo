import { useEffect, useState, type ReactNode } from 'react';
import type { BodyModel } from '@choudo/core/domain/body';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer, priceText, soldOutNote } from '@choudo/core/ui-logic/brandText';
import { TRUST_WORD } from '@choudo/core/ui-logic/feedCard';
import { brandSizeLine } from '@choudo/core/ui-logic/itemText';
import { alsoFits } from '@choudo/core/ui-logic/state/feed';
import { track } from '../analytics';
import { BrandPhoto } from '../components/BrandPhoto';
import { HangTag } from '../components/HangTag';
import { ShopLink } from '../components/ShopLink';
import { SizeTabs } from '../components/SizeTabs';
import './ItemPage.css';

interface ItemPageProps {
  item: BrandProduct;
  model: BodyModel;
  /** The brand products "Also fits you" picks from. */
  candidates: readonly BrandProduct[];
  saved: boolean;
  onToggleSave: (size: string) => void;
  onBack: () => void;
  onOpen: (item: BrandProduct) => void;
}

/** One piece: its photo, its sizes, and how the picked one fits you. Give it a `key` per item. */
export function ItemPage({ item: product, model, candidates, saved, onToggleSave, onBack, onOpen }: ItemPageProps) {
  useEffect(() => track('item-opened'), []);
  const answer = brandAnswer(product, model);
  // Your size, when it's one the piece is made in.
  const yours = product.sizes.includes(answer.size) ? answer.size : null;
  const [size, setSize] = useState(yours ?? product.sizesInStock[0] ?? product.sizes[0]!);
  const brand = BODY_CHARTS[product.chartKey].name;
  const others = alsoFits(product, candidates, model);

  // Without a size of yours, why not goes with every size. The sentence already says when one is sold out.
  const notes = yours === null ? [answer.headline, ...answer.notes] : size === yours ? answer.notes.filter((n) => n !== soldOutNote(size)) : [];
  const [trustLead, trustWhy] = answer.trust.line.split(/(?=:)/);

  return (
    <ItemFrame
      brand={brand}
      name={product.title}
      price={priceText(product.price)}
      photo={
        <>
          <BrandPhoto product={product} className="item-page__img" sizes="(min-width: 768px) 50vw, 100vw" />
          <span className="item-page__credit">Photo: {brand}, shown unchanged</span>
          {yours !== null && <HangTag size={size} note={size === yours ? 'your size' : 'trying on'} />}
        </>
      }
      saved={saved}
      onToggleSave={() => onToggleSave(size)}
      onBack={onBack}
    >
      <SizeTabs sizes={product.sizes} selected={size} soldOut={product.sizes.filter((s) => !product.sizesInStock.includes(s))} onSelect={setSize} />
      <div className="item-page__answer" aria-live="polite">
        <p className="item-page__sentence">{brandSizeLine(product, model, size)}</p>
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </div>
      <p className="item-page__trust">
        <strong className={`tone-${TRUST_WORD[answer.trust.level].tone}`}>{trustLead}</strong>
        {trustWhy}
      </p>
      <div className="item-page__shop">
        <ShopLink product={product} className="button button--primary" size={yours === null ? undefined : size} />
        <p>Your measurements never leave your phone.</p>
      </div>
      {others.length > 0 && (
        <section className="item-page__also" aria-labelledby="also-fits">
          <h2 id="also-fits">Also fits you</h2>
          <ul>
            {others.map((other) => (
              <li key={other.id}>
                <button type="button" onClick={() => onOpen(other)}>
                  <BrandPhoto product={other} className="item-page__also-img" sizes="(min-width: 768px) 17vw, 33vw" />
                  <span className="item-page__also-brand">{BODY_CHARTS[other.chartKey].name}</span> <span>{brandAnswer(other, model).size} for you</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </ItemFrame>
  );
}

interface ItemFrameProps {
  brand: string;
  name: string;
  price: string | null;
  photo: ReactNode;
  saved: boolean;
  onToggleSave: () => void;
  onBack: () => void;
  children: ReactNode;
}

/** What every item page shares: the photo with Back and Save on it, then the piece's name over its sizes. */
function ItemFrame({ brand, name, price, photo, saved, onToggleSave, onBack, children }: ItemFrameProps) {
  return (
    <main className="item-page">
      <div className="item-page__photo">
        <button type="button" className="item-page__icon item-page__back" aria-label="Back" data-tip="Back" onClick={onBack}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        {photo}
        <button
          type="button"
          className="item-page__icon item-page__save"
          aria-pressed={saved}
          aria-label={`Save ${brand} ${name}`}
          data-tip={saved ? 'Remove' : 'Save'}
          onClick={onToggleSave}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
          </svg>
        </button>
      </div>
      <div className="item-page__details">
        <header>
          <p className="item-page__brand">
            <span>{brand}</span> {price && <span className="num">{price}</span>}
          </p>
          <h1>{name}</h1>
        </header>
        {children}
      </div>
    </main>
  );
}
