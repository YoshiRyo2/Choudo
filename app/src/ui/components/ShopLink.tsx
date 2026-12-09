import { outboundUrl, type BrandProduct } from '@choudo/core/domain/links';
import { shopAtText } from '@choudo/core/ui-logic/brandText';
import { track } from '../analytics';
import { useFitFeedback } from '../state/fitFeedback';

/**
 * "Shop at Princess Polly" ("Shop the US 4 at …"): the product's page, in a new tab. The tap is kept on the device
 * (with the size it named), so the piece's item page can ask "How did it fit?".
 */
export function ShopLink({ product, className, size }: { product: BrandProduct; className: string; size?: string }) {
  const feedback = useFitFeedback();
  return (
    <a
      className={className}
      href={outboundUrl(product)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        track('brand-shop-opened');
        feedback?.shop(product.id, size ?? null);
      }}
    >
      {shopAtText(product, size)}
    </a>
  );
}
