import type { BodyModel } from '@choudo/core/domain/body';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { BrandPhoto } from './BrandPhoto';
import { Sheet } from './Sheet';
import { ShopLink } from './ShopLink';
import './BrandSheet.css';

/** A brand's own product: its photo, the whole answer by the brand's body chart, and where to buy it. */
export function BrandSheet({ product, model, onClose }: { product: BrandProduct; model: BodyModel; onClose: () => void }) {
  const answer = brandAnswer(product, model);
  return (
    <Sheet title={product.title} kicker={BODY_CHARTS[product.chartKey].name} onClose={onClose}>
      <BrandPhoto product={product} className="brand-sheet__photo" sizes="(min-width: 560px) 528px, 100vw" />
      <div className="brand-sheet__answer">
        <p className="brand-sheet__headline">{answer.headline}</p>
        {answer.notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p className="brand-sheet__trust">{answer.trust.line}</p>
      </div>
      <div className="sheet__actions">
        <ShopLink product={product} className="button button--primary" />
      </div>
    </Sheet>
  );
}
