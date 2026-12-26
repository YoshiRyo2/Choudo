/**
 * Her bust, waist and hips, from everything she gave us: what a shop's chart needs. Each part
 * comes from its best source (tape measure, sizes she wears, bra size, height and weight) and
 * says which, and any may be missing. What the fit engine needs is in bodyModel.ts. Pure.
 */

import { bustFromBraCm, estimateBody, type BodyType } from '../body';
import { BODY_MEASURES, chartSizesCm, type BodyMeasure, type BrandKey, type PieceKind } from '../links';
import { fullBody, pageChart, SHOP_ORDER, usableWorn, type BodyRecord, type WornSize } from './record';

/** What a part rests on, best first; `worn-dress` = only dress sizes, no top or bottoms. */
export type PartSource = 'tape' | 'worn' | 'worn-dress' | 'bra' | 'height';

export interface BodyPart {
  cm: number;
  source: PartSource;
  /** The shops whose sizes set it, in `SHOP_ORDER`: none unless its source is worn. */
  shops: readonly BrandKey[];
  /** The shops with the lowest and the highest value, when those don't match (more than `APART_CM`). */
  apart?: readonly [BrandKey, BrandKey];
}

export interface ShopBody {
  bodyType: BodyType;
  parts: Partial<Record<BodyMeasure, BodyPart>>;
  /** The sizes behind the parts: the usable ones she gave. */
  worn: readonly WornSize[];
}

/** Shops further apart than this on one part don't agree: about two sizes. */
const APART_CM = 10;

/** How much her sizes count when she also gave height and weight, which have the rest. */
const WORN_SHARE = 0.8;

/** The body model's name for each part. */
export const PART_KEY = { bust: 'chestCm', waist: 'waistCm', hips: 'hipsCm' } as const satisfies Record<BodyMeasure, string>;

/** The kind of piece that says most about each part. A dress size fills in where she didn't give one. */
export const KIND_FOR: Record<BodyMeasure, PieceKind> = { bust: 'top', waist: 'bottoms', hips: 'bottoms' };

/**
 * What a size she wears says about one part (cm): the number printed for it, or the middle of
 * its range, half a size up when it's tight on her and half a size down when it's loose.
 */
export function wornCm(worn: WornSize, measure: BodyMeasure): number {
  const sizes = chartSizesCm(pageChart(worn.shop));
  const mid = (i: number) => (sizes[i]!.cm[measure][0] + sizes[i]!.cm[measure][1]) / 2;
  const at = sizes.findIndex((s) => s.label === worn.size);
  if (worn.fit === 'right') return mid(at);
  const up = Math.min(at + 1, sizes.length - 1);
  const down = Math.max(at - 1, 0);
  const halfStep = (mid(up) - mid(down)) / (up - down) / 2;
  return mid(at) + (worn.fit === 'tight' ? halfStep : -halfStep);
}

/** One part from the sizes she wears, the average of her shops, or null when none of them says. */
function wornPart(worn: readonly WornSize[], measure: BodyMeasure): BodyPart | null {
  const found = SHOP_ORDER.flatMap((shop) => {
    const told = (kind: PieceKind) => worn.find((w) => w.shop === shop && w.kind === kind);
    const size = told(KIND_FOR[measure]) ?? told('dress');
    return size ? [{ shop, kind: size.kind, cm: wornCm(size, measure) }] : [];
  });
  if (found.length === 0) return null;
  const low = found.reduce((a, b) => (b.cm < a.cm ? b : a));
  const high = found.reduce((a, b) => (b.cm > a.cm ? b : a));
  return {
    cm: found.reduce((sum, f) => sum + f.cm, 0) / found.length,
    source: found.every((f) => f.kind === 'dress') ? 'worn-dress' : 'worn',
    shops: found.map((f) => f.shop),
    ...(high.cm - low.cm > APART_CM ? { apart: [low.shop, high.shop] as const } : {}),
  };
}

/** Bust, waist and hips from the record, each from its best source; a part nothing speaks for is left out. */
export function shopBody(record: BodyRecord): ShopBody {
  const { bodyType, overrides = {} } = record;
  const worn = usableWorn(record);
  // A bra size may be left over from women's clothes.
  const bra = bodyType === 'womens' ? overrides.braSize : undefined;
  const full = fullBody(record);
  const estimate = full && estimateBody({ bodyType, heightCm: full.heightCm, weightKg: full.weightKg }).measurements;

  const partFor = (measure: BodyMeasure): BodyPart | null => {
    const taped = overrides[PART_KEY[measure]];
    if (taped !== undefined) return { cm: taped, source: 'tape', shops: [] };
    const estimated = estimate?.[PART_KEY[measure]];
    const fromSizes = wornPart(worn, measure);
    if (fromSizes) {
      // The estimated waist is at the navel, lower than where shops measure it: never mixed in.
      if (estimated === undefined || measure === 'waist') return fromSizes;
      return { ...fromSizes, cm: WORN_SHARE * fromSizes.cm + (1 - WORN_SHARE) * estimated };
    }
    if (measure === 'bust' && bra) return { cm: bustFromBraCm(bra), source: 'bra', shops: [] };
    return estimated === undefined ? null : { cm: estimated, source: 'height', shops: [] };
  };

  const parts: ShopBody['parts'] = {};
  for (const measure of BODY_MEASURES) {
    const part = partFor(measure);
    if (part) parts[measure] = part;
  }
  return { bodyType, parts, worn };
}
