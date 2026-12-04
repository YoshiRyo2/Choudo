import type { BodyModel } from '@choudo/core/domain/body';
import { BODY_CHARTS, type BrandProduct, type PieceKind } from '@choudo/core/domain/links';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { BETTER_FITS_TEXT } from '@choudo/core/ui-logic/checkText';
import { BrandPhoto } from '../../components/BrandPhoto';
import './BetterFits.css';

interface BetterFitsProps {
  items: readonly BrandProduct[];
  kind: PieceKind;
  model: BodyModel;
  onOpenItem: (item: BrandProduct) => void;
}

/** Pieces like the pasted one that fit you in one size. */
export function BetterFits({ items, kind, model, onOpenItem }: BetterFitsProps) {
  return (
    <section className="better-fits" aria-labelledby="better-fits">
      <h2 id="better-fits">{BETTER_FITS_TEXT.title}</h2>
      <p>{BETTER_FITS_TEXT.why(kind)}</p>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpenItem(item)}>
              <BrandPhoto product={item} className="better-fits__img" sizes="(min-width: 768px) 140px, 50vw" />
              <span className="better-fits__brand">{BODY_CHARTS[item.chartKey].name}</span> <span className="better-fits__name">{item.title}</span>{' '}
              <span>{brandAnswer(item, model).size} for you</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
