/** Every fixed line the link-fit page shows. */

import type { SeedGarment } from '@choudo/core/domain/garments/types';

export function shapeLabel(garment: Pick<SeedGarment, 'brand' | 'source'>): string {
  return garment.source.tier === 'F' ? `Estimated from ${garment.brand}'s body chart` : `Measured by ${garment.brand}`;
}

export const photoCredit = (brand: string) => `Photo: ${brand}, shown unchanged`;
export const blockedText = (brand: string) => `Blocked by ${brand}`;

export const NO_FLAT_PHOTO = 'No shirt-alone photo for this colour (step b will redraw one).';
export const NO_PHOTO_LENGTH = 'Length estimated without a photo; no sleeve estimate.';
export const NOT_A_PRODUCT = "Couldn't find a product on this page";
export const RATIO_WARNING = "The photo's proportions don't match any size: check the points or the photo.";
