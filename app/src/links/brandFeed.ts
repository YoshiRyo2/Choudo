/**
 * The brand products Discover shows (packages/core/domain/links/brandProducts.generated.json, written by
 * `npm run catalogue:sync`). A static file: nothing is fetched. Left out of a production build while
 * BRAND_FEED_ON_WEB is off (dist:check makes sure).
 */

import type { BrandProduct } from '@choudo/core/domain/links';
import generated from '@choudo/core/domain/links/brandProducts.generated.json';
import { BRAND_FEED_ON_WEB, BRAND_IMAGE_HOSTS } from './service';

/** The products with only the photos the page may show; none left, no card. */
export function withShownPhotos<P extends { photos: string[] }>(products: readonly P[]): P[] {
  const shown = (url: string) => BRAND_IMAGE_HOSTS.some((host) => url.startsWith(`https://${host}/`));
  return products.map((p) => ({ ...p, photos: p.photos.filter(shown) })).filter((p) => p.photos.length > 0);
}

export const BRAND_PRODUCTS: readonly BrandProduct[] =
  import.meta.env.DEV || BRAND_FEED_ON_WEB ? withShownPhotos(generated.products as unknown as BrandProduct[]) : [];
