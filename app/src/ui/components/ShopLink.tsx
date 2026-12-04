import { outboundUrl, type BrandProduct } from '@choudo/core/domain/links';
import { shopAtText } from '@choudo/core/ui-logic/brandText';
import { track } from '../analytics';

/** "Shop at Princess Polly" ("Shop the US 4 at …"): the product's page, in a new tab. */
export function ShopLink({ product, className, size }: { product: BrandProduct; className: string; size?: string }) {
  return (
    <a className={className} href={outboundUrl(product)} target="_blank" rel="noopener noreferrer" onClick={() => track('brand-shop-opened')}>
      {shopAtText(product, size)}
    </a>
  );
}
