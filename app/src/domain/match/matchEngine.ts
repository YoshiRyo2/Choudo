/**
 * Shirt-to-shirt matching: given a tee that fits, find other tees that fit the
 * same way, and in which size. Compares garment to garment, so it needs no body
 * measurements (the fit engine in ../fit compares garment to body).
 */

import type { Garment } from '../garments';
import { CLOSE, VERY_CLOSE, type MatchLimits } from './rules';

/** The two measurements we match on. */
export interface TeeSize {
  /** Full circumference, like every girth in the domain. */
  chestCm: number;
  lengthCm: number;
}

/** Candidate minus target: positive means the candidate is bigger. */
export interface FitDifference {
  /** Measured flat, the way people measure a shirt. */
  chestFlatDiffCm: number;
  lengthDiffCm: number;
}

export type Closeness = 'very-close' | 'close';

export interface SizeMatch {
  sizeLabel: string;
  diff: FitDifference;
}

export interface TeeMatch extends SizeMatch {
  garmentId: string;
  closeness: Closeness;
}

/** Slack so inch-to-cm rounding can't push an exact limit just out of range. */
const FLOAT_SLACK_CM = 0.001;

/** Build a TeeSize from a shirt measured flat. */
export const teeFromFlat = (chestFlatCm: number, lengthCm: number): TeeSize => ({
  chestCm: chestFlatCm * 2,
  lengthCm,
});

export const fitDifference = (target: TeeSize, candidate: TeeSize): FitDifference => ({
  chestFlatDiffCm: (candidate.chestCm - target.chestCm) / 2,
  lengthDiffCm: candidate.lengthCm - target.lengthCm,
});

export const withinLimits = (diff: FitDifference, limits: MatchLimits): boolean =>
  Math.abs(diff.chestFlatDiffCm) <= limits.chestFlatCm + FLOAT_SLACK_CM &&
  Math.abs(diff.lengthDiffCm) <= limits.lengthCm + FLOAT_SLACK_CM;

/** null means too different to show. */
export function closeness(diff: FitDifference): Closeness | null {
  if (!withinLimits(diff, CLOSE)) return null;
  return withinLimits(diff, VERY_CLOSE) ? 'very-close' : 'close';
}

/**
 * How far apart two tees are: up to 1 is a match. Uses the worse of the two
 * measurements rather than their sum, so if any size of a tee can be shown, the
 * closest one can.
 */
const distance = (diff: FitDifference): number =>
  Math.max(
    Math.abs(diff.chestFlatDiffCm) / CLOSE.chestFlatCm,
    Math.abs(diff.lengthDiffCm) / CLOSE.lengthCm,
  );

/** Sort order for matches, best first: very close, then close, then too far off. */
function compareDiffs(a: FitDifference, b: FitDifference): number {
  const rank = (diff: FitDifference) => {
    const c = closeness(diff);
    return c === 'very-close' ? 0 : c === 'close' ? 1 : 2;
  };
  return rank(a) - rank(b) || distance(a) - distance(b);
}

/** We only match real tees whose chart says how the chest was measured. */
const canMatch = (garment: Garment): boolean =>
  garment.type === 'tee' && !garment.source.placeholder && garment.girthVerified;

/**
 * The size of `garment` closest to `target`, however far off it is. null when the
 * garment can't be compared; we never guess a missing measurement.
 */
export function closestSize(target: TeeSize, garment: Garment): SizeMatch | null {
  if (!canMatch(garment)) return null;
  let best: SizeMatch | null = null;
  for (const { label, measurements } of garment.sizes) {
    const { chest, length } = measurements;
    if (chest === undefined || length === undefined) continue;
    const diff = fitDifference(target, { chestCm: chest, lengthCm: length });
    if (best === null || compareDiffs(diff, best.diff) < 0) best = { sizeLabel: label, diff };
  }
  return best;
}

/**
 * Every garment that fits like `target`, in its closest size, best match first.
 * Pass the starting tee's id as `excludeId` so it doesn't match itself.
 */
export function findMatches(
  target: TeeSize,
  garments: readonly Garment[],
  excludeId?: string,
): TeeMatch[] {
  const matches: TeeMatch[] = [];
  for (const garment of garments) {
    if (garment.id === excludeId) continue;
    const size = closestSize(target, garment);
    const close = size && closeness(size.diff);
    if (size && close) matches.push({ garmentId: garment.id, ...size, closeness: close });
  }
  return matches.sort(
    (a, b) => compareDiffs(a.diff, b.diff) || a.garmentId.localeCompare(b.garmentId),
  );
}
