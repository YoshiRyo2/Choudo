/**
 * The matching must stay sensible when CLOSE is tuned from the fit test, even if
 * it ends up tighter than VERY_CLOSE in one direction.
 */
import { expect, it, vi } from 'vitest';
import { normalizeGarment } from '../garments';
import { closeness, closestSize, teeFromFlat } from './matchEngine';

vi.mock('./rules', () => ({
  VERY_CLOSE: { chestFlatCm: 1, lengthCm: 1.5 },
  CLOSE: { chestFlatCm: 1.5, lengthCm: 1 },
}));

it('never calls a tee very close when it is too far off to show', () => {
  expect(closeness({ chestFlatDiffCm: 0, lengthDiffCm: 1.4 })).toBeNull();
});

it('prefers a very close size over one that is only close', () => {
  const garment = normalizeGarment({
    id: 'a',
    brand: 'Test',
    name: 'Tee',
    category: 'top',
    type: 'tee',
    sizing: 'mens',
    color: '#000000',
    sleeve: 'short',
    stretch: 'none',
    chart: { unit: 'cm', girth: 'flat' },
    source: { placeholder: false, url: 'https://example.com' },
    sizes: [
      { label: 'close', measurements: { chest: 56.2, length: 72 } },
      { label: 'very close', measurements: { chest: 55.9, length: 72.9 } },
    ],
  });
  expect(closestSize(teeFromFlat(55, 72), garment)?.sizeLabel).toBe('very close');
});
