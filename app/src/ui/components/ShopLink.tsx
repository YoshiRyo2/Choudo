import { outboundUrl, type BrandProduct } from '@choudo/core/domain/links';
import { shopAtText } from '@choudo/core/ui-logic/brandText';
import { track } from '../analytics';

/**
 * "Shop at Princess Polly" ("Shop the US 4 at …"): the product's page, in a new tab. `onShop` hears the tap
 * (the item page keeps it, to ask "How did it fit?").
 */
export function ShopLink({ product, className, size, onShop }: { product: BrandProduct; className: string; size?: string; onShop?: () => void }) {
  return (
    <a
      className={className}
      href={outboundUrl(product)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        track('brand-shop-opened');
        onShop?.();
      }}
    >
      {shopAtText(product, size)}
    </a>
  );
}
