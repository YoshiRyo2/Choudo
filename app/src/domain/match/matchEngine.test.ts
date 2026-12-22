import { expect, it } from 'vitest';
import { GARMENTS, normalizeGarment, type Garment, type SeedGarment } from '../garments';
import { inToCm } from '../units';
import { closeness, closestSize, findMatches, fitDifference, teeFromFlat } from './matchEngine';

/** A real (non-placeholder) tee with flat cm measurements: [label, chest, length]. */
const tee = (id: string, sizes: [string, number, number][], extra: Partial<SeedGarment> = {}): Garment =>
  normalizeGarment({
    id,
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
    sizes: sizes.map(([label, chest, length]) => ({ label, measurements: { chest, length } })),
    ...extra,
  });
const target = teeFromFlat(55, 72);

it('stores a flat chest as a full circumference', () => {
  expect(target).toEqual({ chestCm: 110, lengthCm: 72 });
});

it('reports chest differences flat, as candidate minus target', () => {
  expect(fitDifference(target, teeFromFlat(56, 71))).toEqual({ chestFlatDiffCm: 1, lengthDiffCm: -1 });
});

it.each([
  [1, 1.5, 'very-close'], [-1, -1.5, 'very-close'],
  [1.1, 0, 'close'], [0, 1.6, 'close'], [-2, 3, 'close'],
  [2.1, 0, null], [0, -3.1, null],
])('chest %d, length %d -> %s', (chestFlatDiffCm, lengthDiffCm, expected) => {
  expect(closeness({ chestFlatDiffCm, lengthDiffCm })).toBe(expected);
});

it('treats a difference of exactly 1 cm as very close after inch conversion', () => {
  const chest = inToCm(20), length = inToCm(28);
  expect(closeness(fitDifference(teeFromFlat(chest, length), teeFromFlat(chest + 1, length + 1.5)))).toBe('very-close');
});

it('prefers a size that can be shown over one that is just out of range', () => {
  const g = tee('a', [['S', 55, 75.1], ['M', 56.9, 74.9]]);
  expect(closestSize(target, g)?.sizeLabel).toBe('M');
});

it('returns the closest size even when it is too far off to be a match', () => {
  const g = tee('a', [['S', 45, 60], ['M', 47, 62]]);
  expect(closestSize(target, g)?.sizeLabel).toBe('M');
  expect(findMatches(target, [g])).toEqual([]);
});

it('returns one size per tee, very close first', () => {
  const found = findMatches(target, [
    tee('far', [['M', 56.5, 74]]),
    tee('near', [['M', 54, 72], ['L', 55, 72]]),
  ]);
  expect(found.map((m) => [m.garmentId, m.sizeLabel, m.closeness])).toEqual([
    ['near', 'L', 'very-close'], ['far', 'M', 'close'],
  ]);
});

it('leaves out anything it cannot compare honestly', () => {
  const sizes: [string, number, number][] = [['L', 55, 72]];
  expect(findMatches(target, [
    tee('placeholder', sizes, { source: { placeholder: true } }),
    tee('unknown-chest', sizes, { chart: { unit: 'cm', girth: 'unknown' } }),
    tee('polo', sizes, { type: 'polo' }),
    tee('no-length', [], { sizes: [{ label: 'L', measurements: { chest: 55 } }] }),
  ])).toEqual([]);
});

it('matches Gildan L to Knightweave L in the real catalogue', () => {
  const gildanL = teeFromFlat(inToCm(22), inToCm(30));
  const found = findMatches(gildanL, GARMENTS, 'gildan-5000');
  expect(found.map((m) => [m.garmentId, m.sizeLabel, m.closeness])).toEqual([['knightweave-tee', 'L', 'very-close']]);
});
