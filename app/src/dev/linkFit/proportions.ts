/**
 * The photo's own proportions (length and sleeve against the chest width), used to
 * estimate a body-chart garment's length and sleeve, and to check a photo against a
 * real garment chart. The photo never changes a size's outline: only the numbers do.
 */

import { normalizeGarment } from '@choudo/core/domain/garments';
import type { FitIntent, SeedGarment } from '@choudo/core/domain/garments/types';
import type { Landmarks, XY } from '../landmarks/suggest';

export interface PhotoRatios {
  /** Collar-to-hem length ÷ armpit-to-armpit width. */
  lengthToChestFlat: number;
  /** Shoulder-to-cuff ÷ armpit-to-armpit width; null for short sleeves. */
  sleeveToChestFlat: number | null;
}

/**
 * When there's no shirt-alone photo: Uniqlo Crew Neck T-Shirt E424873, size M,
 * 63.5 cm back length ÷ 46 cm chest flat
 * (packages/core/domain/links/__fixtures__/uniqlo-size-charts-E424873-000.json).
 * No sleeve estimate without a photo.
 */
export const NO_PHOTO_RATIOS: PhotoRatios = { lengthToChestFlat: 1.38, sleeveToChestFlat: null };

const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

export function photoRatios(lm: Landmarks, sleeve: 'short' | 'long'): PhotoRatios {
  const chestFlat = dist(lm.armpitLeft, lm.armpitRight);
  const length = (lm.hemLeft.y - lm.collarLeft.y + (lm.hemRight.y - lm.collarRight.y)) / 2;
  const sleeveLength = (dist(lm.shoulderLeft, lm.sleeveOuterLeft) + dist(lm.shoulderRight, lm.sleeveOuterRight)) / 2;
  return {
    lengthToChestFlat: length / chestFlat,
    sleeveToChestFlat: sleeve === 'long' ? sleeveLength / chestFlat : null,
  };
}

/** Each size's length ÷ flat chest against the photo's: diff = photo / chart − 1. */
export function ratioCheck(ratios: PhotoRatios, garment: SeedGarment): { size: string; chartRatio: number; diff: number }[] {
  const rows: { size: string; chartRatio: number; diff: number }[] = [];
  for (const size of normalizeGarment(garment).sizes) {
    const { chest, length } = size.measurements;
    if (!chest || !length) continue;
    const chartRatio = length / (chest / 2);
    rows.push({ size: size.label, chartRatio, diff: ratios.lengthToChestFlat / chartRatio - 1 });
  }
  return rows;
}

/** No size within ±15% of the photo's proportions: the points or the photo are likely off. */
export const RATIO_TOLERANCE = 0.15;
export function ratioWarning(rows: { diff: number }[]): boolean {
  return rows.length > 0 && rows.every((r) => Math.abs(r.diff) > RATIO_TOLERANCE);
}

/** A brand's fit words, by the fit intent they mean (productData.ts reads a description's with the same list). */
export const INTENT_WORDS: [FitIntent, RegExp][] = [
  ['oversized', /\b(oversized?|boxy)\b/i],
  ['relaxed', /\b(relaxed|loose|easy)\b/i],
  ['slim', /\b(slim|fitted|skinny|baby tee|baby t[- ]?shirt|shrunken|second[- ]skin|body[- ]hugging|skims your body|contour|bodycon|tight)\b/i],
];

/** The brand's fit words as a fit intent: the first match in the order above, else regular. */
export function fitIntentFromWords(words: string[]): FitIntent {
  const text = words.join(' ');
  return INTENT_WORDS.find(([, re]) => re.test(text))?.[0] ?? 'regular';
}
