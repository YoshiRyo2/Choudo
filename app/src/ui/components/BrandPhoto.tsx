import { useState } from 'react';
import type { BrandProduct } from '@choudo/core/domain/links';

/** The brand's own photo, as it is; the next one when it doesn't load. Give it a `key` per product. */
export function BrandPhoto({ product, className }: { product: BrandProduct; className: string }) {
  const [at, setAt] = useState(0);
  const src = product.photos[at];
  if (!src) return null;
  return (
    <img className={className} src={src} alt={product.title} referrerPolicy="no-referrer" decoding="async" draggable={false} onError={() => setAt(at + 1)} />
  );
}
