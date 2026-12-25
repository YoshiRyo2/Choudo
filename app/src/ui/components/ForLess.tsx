import { useId } from 'react';
import type { BodyModel } from '@choudo/core/domain/body';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer, priceText } from '@choudo/core/ui-logic/brandText';
import { FOR_LESS_TITLE, pricesNote, savingText } from '@choudo/core/ui-logic/forLessText';
import { forYouLine } from '@choudo/core/ui-logic/itemText';
import { track } from '../analytics';
import { BrandPhoto } from './BrandPhoto';
import './ForLess.css';

interface ForLessProps {
  /** The piece these cost less than. */
  from: BrandProduct;
  /** From similarForLess: each has a price, and your size in stock. */
  items: readonly BrandProduct[];
  model: BodyModel;
  onOpenItem: (item: BrandProduct) => void;
}

/** Similar pieces that cost less, each in your size. Nothing at all when there are none. */
export function ForLess({ from, items, model, onOpenItem }: ForLessProps) {
  // Not a fixed id: Check stays mounted, hidden, under a suggestion's own page.
  const titleId = useId();
  if (items.length === 0) return null;
  const open = (item: BrandProduct) => {
    track('for-less-opened');
    onOpenItem(item);
  };
  return (
    <section className="for-less" aria-labelledby={titleId}>
      <h2 id={titleId}>{FOR_LESS_TITLE}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => open(item)}>
              <BrandPhoto product={item} className="for-less__img" sizes="(min-width: 768px) 17vw, 33vw" />
              <span className="for-less__quiet">{BODY_CHARTS[item.chartKey].name}</span> <span className="for-less__price num">{priceText(item.price)}</span>{' '}
              <span className="for-less__quiet num">{savingText(from, item)}</span> <span>{forYouLine(brandAnswer(item, model).size)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p>{pricesNote(items, from)}</p>
    </section>
  );
}
