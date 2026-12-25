/**
 * How far to trust one garment + size's answer, in one of three plain levels. Pure:
 * reads the fit (which body numbers were typed in, which zones could be checked)
 * and the garment's confidence grade. The wording is fitText's `reliabilityText`.
 */

import type { EstimateBasis } from '../domain/body';
import { templateZones, type GarmentFit, type ZoneFit, type ZoneId } from '../domain/fit';
import type { Garment } from '../domain/garments';

export type ReliabilityLevel = 'good' | 'fair' | 'rough';
export const RELIABILITY_LEVELS: readonly ReliabilityLevel[] = ['good', 'fair', 'rough'];

/**
 * Why the level is what it is:
 * good  — `own-measurements` (every girth typed in) or `fit-reference` (a tee you know fits covers the chest);
 * fair  — `estimated-body` (an estimated girth: `zone` names the first, `basis` what it rests on),
 *         `unchecked-girth` (the chart can't check a girth the size needs, `zone` names it) or
 *         `estimated-extras` (nothing against this size, but the garment isn't graded verified / charted:
 *         some of its numbers, ones this size doesn't need, are estimated);
 * rough — `estimated-sizes` (a number this size needs is estimated, or the garment is a placeholder),
 *         `incomplete-chart` or `worked-out-weight` (a girth known only through a weight she never gave
 *         us, worked back from her sizes or measurements: `zone` and `basis` as above).
 */
export type ReliabilityReason =
  | 'own-measurements'
  | 'fit-reference'
  | 'estimated-body'
  | 'unchecked-girth'
  | 'estimated-extras'
  | 'estimated-sizes'
  | 'incomplete-chart'
  | 'worked-out-weight';
export const RELIABILITY_REASONS: readonly ReliabilityReason[] = [
  'own-measurements',
  'fit-reference',
  'estimated-body',
  'unchecked-girth',
  'estimated-extras',
  'estimated-sizes',
  'incomplete-chart',
  'worked-out-weight',
];

export interface Reliability {
  level: ReliabilityLevel;
  reason: ReliabilityReason;
  /** The zone the reason is about (`estimated-body`, `unchecked-girth` and `worked-out-weight`). */
  zone?: ZoneId;
  /** What that zone's estimated body number rests on, when it isn't height and weight. */
  basis?: EstimateBasis;
}

export interface ReliabilityOptions {
  /** The user has a fit reference: a tee they own and like (an anchor), not just a stated style. */
  hasFitReference: boolean;
}

/**
 * The rules, in one place. A first guess until the fit test says otherwise: tune these
 * against data/fit_tests.csv once there are enough results.
 * - rough when the garment is a placeholder, a non-optional zone of this size compares an
 *   estimated garment number (`garmentOrigin: 'estimated'`), the grade is in roughGrades
 *   (unscored), or at least roughUnknownShare of the size's non-optional zones can't be checked.
 *   An estimated number in an optional zone (a hoodie's hem band) doesn't make it rough;
 * - rough too when a non-optional girth the chart can check is known only through a worked-back
 *   weight (weightBases), unless a fit reference speaks to it;
 * - good when the grade is in GOOD_GRADES and every non-optional girth is checked against
 *   a body number the user typed in (or, for the girth a fit reference speaks to, one
 *   the anchor tee already pins down);
 * - fair otherwise (typically a real size chart with a body estimated from height and weight).
 */
export const RELIABILITY_RULES = {
  roughGrades: ['unscored'] as readonly Garment['grade'][],
  roughUnknownShare: 0.5,
  goodGrades: ['verified', 'charted'] as readonly Garment['grade'][],
  weightBases: ['height-and-worn', 'height-and-measurements'] as readonly (EstimateBasis | undefined)[],
} as const;

const required = (z: ZoneFit) => !z.optional;

/** How much to trust this size's answer, and why. */
export function reliability(
  fit: GarmentFit,
  garment: Pick<Garment, 'grade' | 'type'> & { source: Pick<Garment['source'], 'placeholder'> },
  { hasFitReference }: ReliabilityOptions,
): Reliability {
  const zones = fit.zones.filter(required);

  if (garment.source.placeholder || zones.some((z) => z.garmentOrigin === 'estimated')) {
    return { level: 'rough', reason: 'estimated-sizes' };
  }
  if (RELIABILITY_RULES.roughGrades.includes(garment.grade)) return { level: 'rough', reason: 'incomplete-chart' };
  const unknown = zones.filter((z) => z.label === 'unknown').length;
  if (zones.length > 0 && unknown / zones.length >= RELIABILITY_RULES.roughUnknownShare) {
    return { level: 'rough', reason: 'incomplete-chart' };
  }

  const girths = zones.filter((z) => z.kind === 'girth');
  // An anchor tee is compared with the same body draw, so it cancels the estimate of the girth it speaks to (a top's chest).
  const referenced = hasFitReference ? templateZones(garment).personal?.girth : undefined;
  const estimates = girths.filter((z) => z.bodySource === 'estimated' && z.zone !== referenced);
  const throughWeight = estimates.find((z) => z.label !== 'unknown' && RELIABILITY_RULES.weightBases.includes(z.bodyBasis));
  if (throughWeight) return { level: 'rough', reason: 'worked-out-weight', zone: throughWeight.zone, basis: throughWeight.bodyBasis };
  // One worked out from a number she measured is the surest, so it's named last.
  const estimated = estimates.find((z) => z.bodyBasis !== 'measurements') ?? estimates[0];
  const unchecked = girths.find((z) => z.label === 'unknown');

  if (RELIABILITY_RULES.goodGrades.includes(garment.grade) && !estimated && !unchecked) {
    const leansOnReference = girths.some((z) => z.bodySource === 'estimated');
    return { level: 'good', reason: leansOnReference ? 'fit-reference' : 'own-measurements' };
  }
  if (estimated) {
    const { zone, bodyBasis: basis } = estimated;
    return { level: 'fair', reason: 'estimated-body', zone, ...(basis ? { basis } : {}) };
  }
  if (unchecked) return { level: 'fair', reason: 'unchecked-girth', zone: unchecked.zone };
  // Nothing against this size, but the grade isn't verified / charted (an estimated number this size doesn't use).
  return { level: 'fair', reason: 'estimated-extras' };
}
