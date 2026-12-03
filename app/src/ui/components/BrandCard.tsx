import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import { priceText, type BrandAnswer } from '@choudo/core/ui-logic/brandText';
import type { SwipeOutcome } from '@choudo/core/ui-logic/components/SwipeCard/swipe';
import { BrandPhoto } from './BrandPhoto';
import { SwipeFrame } from './SwipeCard/SwipeFrame';
import './BrandCard.css';

interface BrandCardProps {
  product: BrandProduct;
  answer: BrandAnswer;
  leaving: SwipeOutcome;
  interactive: boolean;
  onDecide: (outcome: 'like' | 'pass') => void;
}

/** A brand's own product in Discover: its photo, and your size by the brand's body chart. Never on the mannequin. */
export function BrandCard({ product, answer, ...frame }: BrandCardProps) {
  const brand = BODY_CHARTS[product.chartKey].name;
  const price = priceText(product.price);
  return (
    <SwipeFrame
      {...frame}
      label={`${brand} ${product.title}`}
      stage={<BrandPhoto product={product} className="brand-card__photo" />}
      info={
        <>
          <p className="swipe-card__brand">
            <span>{brand}</span>
            {price && <span className="brand-card__price num">{price}</span>}
          </p>
          <h2 className="swipe-card__name">{product.title}</h2>
          <p className="brand-card__answer">{answer.headline}</p>
          {answer.notes.map((note) => (
            <p key={note} className="brand-card__note">
              {note}
            </p>
          ))}
          <p className="brand-card__note">{answer.trust.line}</p>
        </>
      }
    />
  );
}
