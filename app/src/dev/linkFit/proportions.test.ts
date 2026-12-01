import { describe, expect, it } from 'vitest';
import type { Landmarks } from '../landmarks/suggest';
import { fitIntentFromWords, NO_PHOTO_RATIOS, photoRatios, ratioCheck, ratioWarning } from './proportions';
import { garmentSeed } from './toGarment';
import { garmentRead, v } from './testReads';

/** A symmetric long-sleeve top: armpits 40 px apart, collar to hem 60 px, shoulder to cuff 50 px. */
const LM: Landmarks = {
  collarLeft: { x: 90, y: 10 },
  collarRight: { x: 110, y: 10 },
  neckFront: { x: 100, y: 18 },
  shoulderLeft: { x: 75, y: 15 },
  shoulderRight: { x: 125, y: 15 },
  armpitLeft: { x: 80, y: 30 },
  armpitRight: { x: 120, y: 30 },
  hemLeft: { x: 80, y: 70 },
  hemRight: { x: 120, y: 70 },
  sleeveOuterLeft: { x: 45, y: 55 },
  sleeveInnerLeft: { x: 55, y: 60 },
  sleeveOuterRight: { x: 155, y: 55 },
  sleeveInnerRight: { x: 145, y: 60 },
};

describe('photoRatios', () => {
  it('reads length and sleeve against the armpit-to-armpit width', () => {
    const r = photoRatios(LM, 'long');
    expect(r.lengthToChestFlat).toBeCloseTo(60 / 40);
    expect(r.sleeveToChestFlat).toBeCloseTo(50 / 40);
  });

  it('gives no sleeve ratio for a short sleeve', () => {
    expect(photoRatios(LM, 'short').sleeveToChestFlat).toBeNull();
  });
});

describe('fitIntentFromWords', () => {
  it('reads the first matching word, oversized first', () => {
    expect(fitIntentFromWords(['Oversized boxy tee'])).toBe('oversized');
    expect(fitIntentFromWords(['Relaxed fit'])).toBe('relaxed');
    expect(fitIntentFromWords(['A slim, fitted baby tee'])).toBe('slim');
    expect(fitIntentFromWords(['Relaxed but slim'])).toBe('relaxed');
  });

  it('reads a baby t shirt and body-hugging words as slim', () => {
    expect(fitIntentFromWords(['So Sweet Baby T Shirt'])).toBe('slim');
    expect(fitIntentFromWords(['Skims your body'])).toBe('slim');
    for (const w of ['Baby T-Shirt', 'Shrunken tee', 'Second-skin feel', 'Body hugging', 'Contour fabric']) expect(fitIntentFromWords([w])).toBe('slim');
  });

  it('is regular without fit words', () => {
    expect(fitIntentFromWords([])).toBe('regular');
    expect(fitIntentFromWords(['Soft cotton'])).toBe('regular');
  });
});

describe('ratioCheck', () => {
  const ctx = { url: 'https://x.com/p', capturedOn: '2026-11-30', colourName: 'Black' };
  // Chest flat 20 in, length 30 in: chart ratio 1.5 in every size.
  const read = garmentRead({
    chart: { ...garmentRead().chart!, rows: ['S', 'M'].map((size) => ({ size, values: { chest: v(20), length: v(30) } })) },
  });
  const garment = garmentSeed(read, ctx);
  if ('error' in garment) throw new Error(garment.error);

  it('compares the photo ratio with each size, chest taken flat', () => {
    const rows = ratioCheck({ lengthToChestFlat: 1.5, sleeveToChestFlat: null }, garment);
    expect(rows.map((r) => r.size)).toEqual(['S', 'M']);
    expect(rows[0]!.chartRatio).toBeCloseTo(1.5);
    expect(rows[0]!.diff).toBeCloseTo(0);
  });

  it('warns only when no size is within 15%', () => {
    expect(ratioWarning(ratioCheck({ lengthToChestFlat: 1.5 * 1.2, sleeveToChestFlat: null }, garment))).toBe(true);
    expect(ratioWarning(ratioCheck({ lengthToChestFlat: 1.5 * 1.1, sleeveToChestFlat: null }, garment))).toBe(false);
    expect(ratioWarning([])).toBe(false);
  });

  it('keeps the no-photo ratio from Uniqlo E424873 M', () => {
    expect(NO_PHOTO_RATIOS).toEqual({ lengthToChestFlat: 1.38, sleeveToChestFlat: null });
  });
});
