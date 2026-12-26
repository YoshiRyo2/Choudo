/**
 * The body the fit engine and the mannequin need, from everything she gave us, or null when it
 * isn't enough. It takes a height; a woman's weight can be worked back from her bust or hips.
 * What a shop's chart needs is in shopBody.ts. Pure.
 */

import { estimateBody, INPUT_LIMITS, WOMENS_REGRESSION, type BodyModel, type BodyOverrides } from '../body';
import type { BodyRecord } from './record';
import { PART_KEY, shopBody, type BodyPart, type PartSource, type ShopBody } from './shopBody';

const WORN: readonly PartSource[] = ['worn', 'worn-dress'];

/** The parts a woman's weight can be worked back from: bust and hips, taped or from sizes she wears. */
function weightParts({ bodyType, parts }: ShopBody) {
  if (bodyType !== 'womens') return [];
  return (['bust', 'hips'] as const).flatMap((measure) => {
    const part = parts[measure];
    return part && (part.source === 'tape' || WORN.includes(part.source)) ? [{ measure, ...part }] : [];
  });
}

/**
 * The weight (kg) her bust and hips point to at this height: the women's regressions solved for
 * weight, averaged. Only for legs and for drawing: never shown, stored or used on a shop's chart.
 */
function workedBackKg(heightCm: number, parts: ReturnType<typeof weightParts>): number {
  const kgs = parts.map(({ measure, cm }) => {
    const { intercept, perCm, perKg } = WOMENS_REGRESSION[PART_KEY[measure]];
    return (cm - intercept - perCm * heightCm) / perKg;
  });
  const { min, max } = INPUT_LIMITS.weightKg;
  return Math.min(max, Math.max(min, kgs.reduce((sum, kg) => sum + kg, 0) / kgs.length));
}

/** What she measured, for the engine: without a bra size kept from women's clothes on a men's body. */
function overridesFor({ bodyType, overrides }: BodyRecord): BodyOverrides | undefined {
  if (bodyType === 'womens' || !overrides) return overrides;
  const { braSize: _, ...tape } = overrides;
  return tape;
}

/** The fit engine's body, or null when there's a height or a weight still to ask for (see `modelNeeds`). */
export function bodyModel(record: BodyRecord): BodyModel | null {
  const { bodyType, heightCm, weightKg } = record;
  if (heightCm === undefined) return null;
  const shop = shopBody(record);
  const given = { bodyType, heightCm, overrides: overridesFor(record) };
  const fromSizes = (part: BodyPart | undefined) => (part && WORN.includes(part.source) ? part.cm : undefined);
  const girths = { chestCm: fromSizes(shop.parts.bust), hipsCm: fromSizes(shop.parts.hips) };
  if (weightKg !== undefined) return estimateBody({ ...given, weightKg }, girths);

  const known = weightParts(shop);
  if (known.length === 0) return null;
  const weight = known.some((p) => p.source === 'tape') ? 'measurements' : 'worn';
  return estimateBody({ ...given, weightKg: workedBackKg(heightCm, known) }, { ...girths, weight });
}

/** What to ask for before there's a `bodyModel`; null when there is one. */
export function modelNeeds(record: BodyRecord): 'height' | 'height-and-weight' | null {
  if (bodyModel(record)) return null;
  return weightParts(shopBody(record)).length > 0 ? 'height' : 'height-and-weight';
}
