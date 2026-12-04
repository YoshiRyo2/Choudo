import { useState } from 'react';
import type { BrandProduct } from '@choudo/core/domain/links';

/** The same photo at a smaller size (Shopify's image server resizes on request), so a grid doesn't load full-size ones. */
const atWidth = (src: string, width: number) => `${src}${src.includes('?') ? '&' : '?'}width=${width} ${width}w`;

/** The brand's own photo, as it is; the next one when it doesn't load. Give it a `key` per product. */
export function BrandPhoto({ product, className, sizes }: { product: BrandProduct; className: string; sizes: string }) {
  const [at, setAt] = useState(0);
  const src = product.photos[at];
  if (!src) return null;
  return (
    <img
      className={className}
      // Before src: some browsers start loading as soon as src is set.
      loading="lazy"
      sizes={sizes}
      srcSet={[400, 800, 1200].map((w) => atWidth(src, w)).join(', ')}
      src={src}
      alt={product.title}
      referrerPolicy="no-referrer"
      decoding="async"
      onError={() => setAt(at + 1)}
    />
  );
}
