import { useMemo } from 'react';
import type { BrandProduct } from '@choudo/core/domain/links';
import generated from '@choudo/core/domain/links/brandProducts.generated.json';
import { withShownPhotos } from '@choudo/core/ui-logic/state/brandFeed';

import { useTesting } from '@/hooks/use-test-mode';

/**
 * Whether a store build shows brand products (For you's cards, liked ones in Saved, "Also fits you").
 * Off until affiliate approval, as the website's BRAND_FEED_ON_WEB; development and Test mode always
 * show them. Before turning it on, say in the privacy policy that For you loads photos from
 * BRAND_IMAGE_HOSTS.
 */
export const BRAND_FEED_IN_APP: boolean = false;

const NONE: readonly BrandProduct[] = [];

/**
 * The brands' own products the app may show (packages/core/domain/links/brandProducts.generated.json,
 * a static file: nothing is fetched), with only the photos from BRAND_IMAGE_HOSTS. None in a store build
 * while BRAND_FEED_IN_APP is off.
 */
export function useBrandProducts(): readonly BrandProduct[] {
  const testing = useTesting();
  const shown = __DEV__ || testing || BRAND_FEED_IN_APP;
  return useMemo(() => (shown ? withShownPhotos(generated.products as unknown as BrandProduct[]) : NONE), [shown]);
}
