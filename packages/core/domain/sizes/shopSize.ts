/**
 * Her size on a shop's chart: the size she told us she wears there (one up or down for how it
 * fits), else her bust, waist and hips on the chart, else what's still missing. The Your size
 * page and every piece's answer come from here, so they agree. Pure.
 */

import {
  answerFromPlaces,
  MEASURES_FOR,
  placeByCm,
  soldSizes,
  type BodyChart,
  type BodyChartAnswer,
  type BodyMeasure,
  type BrandKey,
  type PieceKind,
  type PlacedMeasure,
  type SizeRange,
} from '../links';
import { offeredSizes, pageChart, type WornSize } from './record';
import { KIND_FOR, type BodyPart, type ShopBody } from './shopBody';

/** What to ask for before a kind can be sized. */
export type Need = 'bust' | 'waist-or-hips';

export type ChartAnswer = BodyChartAnswer | { kind: 'missing'; need: Need };

/** The part, when it may decide a size: a waist only when it was typed, since the estimated one isn't where shops measure. */
export function decidingPart(body: ShopBody, measure: BodyMeasure): BodyPart | null {
  const part = body.parts[measure];
  return part && (measure !== 'waist' || part.source === 'tape') ? part : null;
}

/** What a kind still needs, or null when it can be sized. */
export function missingNeed(kind: PieceKind, body: ShopBody): Need | null {
  if (kind !== 'bottoms' && !decidingPart(body, 'bust')) return 'bust';
  if (kind !== 'top' && !decidingPart(body, 'waist') && !decidingPart(body, 'hips')) return 'waist-or-hips';
  return null;
}

/** The size she wears for a kind at the chart's shop, if she gave it on this chart (Oh Polly's letters, not its numbers). */
const toldOn = (chart: BodyChart, kind: PieceKind, { worn }: ShopBody): WornSize | undefined =>
  chart.key === pageChart(chart.brand).key ? worn.find((w) => w.shop === chart.brand && w.kind === kind) : undefined;

/** The size to buy where she wears this one: one up when it's tight, one down when it's loose (the smallest at least). */
function placeByWorn(chart: BodyChart, { size, fit }: WornSize): Pick<PlacedMeasure, 'place' | 'index'> {
  const labels = chart.sizes.map((s) => s.label);
  const step = fit === 'tight' ? 1 : fit === 'loose' ? -1 : 0;
  const index = Math.max(0, labels.indexOf(size) + step);
  const label = labels[index];
  return { index, place: label === undefined ? { at: 'above', largest: labels[labels.length - 1]! } : { at: 'in', size: label } };
}

/**
 * Her size in a piece sold in the ranges `sold` (the handle picks one), or what's missing. A size
 * she wears there stands in for the measurements it covers: her own for this kind for all of them;
 * for a dress, her top for the bust and her bottoms for the waist and hips, though a waist she hasn't
 * typed isn't counted then. `own` is set only when her size for this very kind is the answer.
 */
export function chartAnswer(chart: BodyChart, sold: readonly SizeRange[], handle: string, kind: PieceKind, body: ShopBody): ChartAnswer {
  const need = missingNeed(kind, body);
  if (need) return { kind: 'missing', need };
  const own = toldOn(chart, kind, body);
  const placed = MEASURES_FOR[kind].flatMap((measure): PlacedMeasure[] => {
    const part = body.parts[measure];
    if (!part) return [];
    const { cm } = part;
    const worn = own ?? toldOn(chart, KIND_FOR[measure], body);
    const at = { measure, cm, ...(worn ? placeByWorn(chart, worn) : placeByCm(chart, measure, cm)) };
    return [own || decidingPart(body, measure) ? at : { ...at, unused: true }];
  });
  const soldHere = { sizes: chart.sizes, ranges: sold };
  const found = answerFromPlaces(soldHere, handle, placed);
  // Hers is loose, and the piece starts at it: still the one to buy, and her own.
  const startsAtHers = found.kind === 'size' && found.loose && own?.fit === 'loose' && found.size === own.size;
  const answer = startsAtHers ? { ...found, loose: false } : found;
  // Loose is a larger size than hers, and a gap in the sizes sold leaves one she can't buy.
  const isHers = own && answer.kind === 'size' && !answer.loose && soldSizes(soldHere, handle).sizes.includes(answer.size);
  return isHers ? { ...answer, own: { size: own.size, fit: own.fit } } : answer;
}

/** What a shop's row on the page says for one kind. */
export type ShopCell =
  | { kind: 'missing'; need: Need }
  | { kind: 'size'; size: string; own: boolean }
  /** She needs a bigger size than the shop sells. */
  | { kind: 'stops'; largest: string };

/** Her size at a shop, of every size it sells. */
export function shopSize(shop: BrandKey, kind: PieceKind, body: ShopBody): ShopCell {
  const chart = pageChart(shop);
  const answer = chartAnswer(chart, [{ sizes: offeredSizes(chart) }], '', kind, body);
  switch (answer.kind) {
    case 'missing':
      return answer;
    case 'too-big':
      return { kind: 'stops', largest: answer.largest };
    case 'size':
      return { kind: 'size', size: answer.size, own: answer.own !== undefined };
  }
}
