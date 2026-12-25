/**
 * What someone has told us about their body: any detail may be missing, plus the sizes she
 * wears at the shops on the page. Sizes are kept as she gave them (shop, kind, label, fit) and
 * turned into cm when read, so a corrected chart corrects them. Pure.
 */

import type { BodyInput, BodyOverrides, BodyType } from '../body';
import { BODY_CHARTS, mainChart, PIECE_KINDS, type BodyChart, type BrandKey, type PieceKind } from '../links';

/** How the size she named fits her. */
export type WornFit = 'right' | 'tight' | 'loose';
const WORN_FITS: readonly WornFit[] = ['right', 'tight', 'loose'];

/** A size she wears: `size` is a label on the shop's `pageChart`. */
export interface WornSize {
  shop: BrandKey;
  kind: PieceKind;
  size: string;
  fit: WornFit;
}

export interface BodyRecord {
  bodyType: BodyType;
  heightCm?: number;
  weightKg?: number;
  overrides?: BodyOverrides;
  /** As stored, so an entry may be damaged or outdated: read it with `usableWorn`. */
  worn?: readonly WornSize[];
}

/** The shops on the page, in the order they always keep. */
export const SHOP_ORDER: readonly BrandKey[] = ['edikted', 'princesspolly', 'alo', 'whitefox', 'ohpolly', 'meshki'];

/** The chart the page asks for and shows a shop's sizes in: Oh Polly's letters, else the main chart. */
export const pageChart = (shop: BrandKey): BodyChart => (shop === 'ohpolly' ? BODY_CHARTS['ohpolly-alpha'] : mainChart(shop));

/** Every size the shop sells in any of the chart's ranges, in chart order. */
export function offeredSizes(chart: BodyChart): string[] {
  const sold = new Set(chart.ranges.flatMap((r) => r.sizes));
  return chart.sizes.map((s) => s.label).filter((label) => sold.has(label));
}

function isUsable(entry: unknown): entry is WornSize {
  if (typeof entry !== 'object' || entry === null) return false;
  const { shop, kind, size, fit } = entry as WornSize;
  return SHOP_ORDER.includes(shop) && PIECE_KINDS.includes(kind) && WORN_FITS.includes(fit) && offeredSizes(pageChart(shop)).includes(size);
}

/** The sizes she wears that still mean something. None for men's clothes: the charts are women's, so they're kept but not used. */
export function usableWorn(record: BodyRecord): WornSize[] {
  return record.bodyType === 'womens' ? (record.worn ?? []).filter(isUsable) : [];
}

/** Whether she gave any size at this shop, used or not: men's clothes and a changed chart leave it stored. */
export const namedShop = (record: BodyRecord, shop: BrandKey): boolean =>
  // `?.`: a damaged entry can be null.
  (record.worn ?? []).some((w: WornSize | null) => w?.shop === shop);

/** The stored entries except the one for this shop and kind. */
const wornExcept = (record: BodyRecord, shop: BrandKey, kind: PieceKind): WornSize[] =>
  // `?.`: a damaged entry can be null.
  (record.worn ?? []).filter((w: WornSize | null) => !(w?.shop === shop && w.kind === kind));

/** The record with this size, in place of any other she gave for the same shop and kind. */
export function tellSize(record: BodyRecord, worn: WornSize): BodyRecord {
  return { ...record, worn: [...wornExcept(record, worn.shop, worn.kind), worn] };
}

/** The record without the size she gave for this shop and kind. */
export function forgetSize(record: BodyRecord, shop: BrandKey, kind: PieceKind): BodyRecord {
  const { worn: _, ...rest } = record;
  const worn = wornExcept(record, shop, kind);
  return worn.length > 0 ? { ...rest, worn } : rest;
}

/**
 * The body the fit engine needs, or null without both a height and a weight. Nothing is added
 * and the key order stays (the phone's Your size compares it as JSON with what it saved).
 */
export function fullBody(record: BodyRecord | null): BodyInput | null {
  if (!record || record.heightCm === undefined || record.weightKg === undefined) return null;
  const { worn: _, ...body } = record;
  return body as BodyInput;
}
