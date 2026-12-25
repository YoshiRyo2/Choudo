/**
 * The brand products For you shows (packages/core/domain/links/brandProducts.generated.json, written by
 * `npm run catalogue:sync`). A static file: nothing is fetched. Left out of a production build while
 * BRAND_FEED_ON_WEB is off (dist:check makes sure).
 */

import type { BrandProduct } from '@choudo/core/domain/links';
import generated from '@choudo/core/domain/links/brandProducts.generated.json';
import { withCheckedOn } from '@choudo/core/ui-logic/forLessText';
import { withShownPhotos } from '@choudo/core/ui-logic/state/brandFeed';
import { BRAND_FEED_ON_WEB } from './service';

export const BRAND_PRODUCTS: readonly BrandProduct[] =
  import.meta.env.DEV || BRAND_FEED_ON_WEB ? withCheckedOn(withShownPhotos(generated.products as unknown as BrandProduct[]), generated) : [];
