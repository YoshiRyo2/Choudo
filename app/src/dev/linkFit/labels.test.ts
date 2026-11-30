import { describe, expect, it } from 'vitest';
import type { SeedGarment } from '@choudo/core/domain/garments/types';
import { blockedText, NO_FLAT_PHOTO, NO_PHOTO_LENGTH, NOT_A_PRODUCT, photoCredit, shapeLabel } from './labels';

const withTier = (tier: 'D' | 'F', brand: string) => ({ brand, source: { placeholder: false, tier } }) as unknown as SeedGarment;

describe('labels', () => {
  it('says where the shape came from, exactly', () => {
    expect(shapeLabel(withTier('D', 'Uniqlo'))).toBe('Measured by Uniqlo');
    expect(shapeLabel(withTier('F', 'Princess Polly'))).toBe("Estimated from Princess Polly's body chart");
  });

  it('credits the photo and names a block, exactly', () => {
    expect(photoCredit('Uniqlo')).toBe('Photo: Uniqlo, shown unchanged');
    expect(blockedText('zara.com')).toBe('Blocked by zara.com');
  });

  it('keeps the fixed lines word for word', () => {
    expect(NO_FLAT_PHOTO).toBe('No shirt-alone photo for this colour (step b will redraw one).');
    expect(NO_PHOTO_LENGTH).toBe('Length estimated without a photo; no sleeve estimate.');
    expect(NOT_A_PRODUCT).toBe("Couldn't find a product on this page");
  });
});
