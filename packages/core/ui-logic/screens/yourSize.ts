/**
 * How the Your size page behaves, without drawing it: which kind of clothes and which shop are on
 * show, what a tap or a typed measurement does to them, and what the headline, the shops' rows and
 * her three numbers say. Women's clothes only: men have their own form. The design is in
 * docs/superpowers/specs/2026-12-24-opening-design.md, "The page". Pure.
 */

import { MEASURES_FOR, PIECE_KINDS, type BodyChart, type BodyMeasure, type BrandKey, type PieceKind, type PrintedValue } from '../../domain/links';
import {
  forgetSize,
  fullBody,
  missingNeed,
  offeredSizes,
  pageChart,
  SHOP_ORDER,
  shopBody,
  shopSize,
  tellSize,
  usableWorn,
  type BodyRecord,
  type Need,
  type ShopBody,
  type WornFit,
} from '../../domain/sizes';
import { cmToIn, inToCm } from '../../domain/units';
import type { UnitSystem } from '../state/stored';

export interface YourSizeView {
  /** The kind of clothes on show. */
  kind: PieceKind;
  /** The shop open to pick a size. */
  open: BrandKey | null;
  /** The size `kind` can't do without, which an open shop asks for in place of `kind`'s own. */
  ask: 'top' | 'bottoms' | null;
}

export const FIRST_VIEW: YourSizeView = { kind: 'top', open: null, ask: null };

export function canSize(body: ShopBody): Record<PieceKind, boolean> {
  const can = (kind: PieceKind) => missingNeed(kind, body) === null;
  return { top: can('top'), bottoms: can('bottoms'), dress: can('dress') };
}

const canSizeAny = (body: ShopBody): boolean => PIECE_KINDS.some((kind) => canSize(body)[kind]);

/** Whether there's an answer to show: a size for women's clothes, a full body for men's. */
export function hasSizes(record: BodyRecord | null): boolean {
  if (!record) return false;
  return record.bodyType === 'womens' ? canSizeAny(shopBody(record)) : fullBody(record) !== null;
}

/** The kind to show: this one when it has sizes, else the first that has, else still this one. */
function settle(kind: PieceKind, body: ShopBody): PieceKind {
  const can = canSize(body);
  if (can[kind]) return kind;
  return can.top ? 'top' : can.bottoms ? 'bottoms' : kind;
}

const closed = (kind: PieceKind): YourSizeView => ({ kind, open: null, ask: null });

/** The kind she was on last if it has sizes, else as on a first visit. */
export const openingView = (body: ShopBody, last: PieceKind = FIRST_VIEW.kind): YourSizeView =>
  closed(canSize(body)[last] ? last : settle(FIRST_VIEW.kind, body));

const ASK_FOR: Record<Need, 'top' | 'bottoms'> = { bust: 'top', 'waist-or-hips': 'bottoms' };

/** What a kind lacks when another kind has sizes. Before any has, nothing counts as missing. */
const gapIn = (kind: PieceKind, body: ShopBody): Need | null => (canSizeAny(body) ? missingNeed(kind, body) : null);

/** A shop she named: `from` when it's one of them, else the first in the page's order. */
function namedShop({ worn }: ShopBody, from?: BrandKey): BrandKey | null {
  const named = SHOP_ORDER.filter((shop) => worn.some((w) => w.shop === shop));
  return named.find((shop) => shop === from) ?? named[0] ?? null;
}

/** A kind on show: when it lacks something, the open shop asks for it, or else the first shop she named opens to. */
function look(kind: PieceKind, open: BrandKey | null, body: ShopBody): YourSizeView {
  const gap = gapIn(kind, body);
  if (!gap) return { kind, open, ask: null };
  return { kind, open: open ?? namedShop(body), ask: ASK_FOR[gap] };
}

export const tapKind = (view: YourSizeView, kind: PieceKind, body: ShopBody): YourSizeView => look(kind, view.open, body);

/** Opens a shop, or closes the open one, which goes back to a kind that has sizes. */
export const tapShop = (view: YourSizeView, shop: BrandKey, body: ShopBody): YourSizeView =>
  view.open === shop ? closed(settle(view.kind, body)) : look(view.kind, shop, body);

/** The kind of size an open shop asks for. */
const askedKind = (view: YourSizeView): PieceKind => view.ask ?? view.kind;

/** Picks a size, just right until she says otherwise, and closes the row. The picked one again takes it back. */
export function tapSize(record: BodyRecord, view: YourSizeView, shop: BrandKey, size: string): { record: BodyRecord; view: YourSizeView } {
  const kind = askedKind(view);
  const picked = usableWorn(record).some((w) => w.shop === shop && w.kind === kind && w.size === size);
  if (picked) return { record: forgetSize(record, shop, kind), view };
  return { record: tellSize(record, { shop, kind, size, fit: 'right' }), view: closed(view.kind) };
}

/** Says how the size she picked fits, and closes the row. */
export function tapFit(record: BodyRecord, view: YourSizeView, shop: BrandKey, fit: WornFit): { record: BodyRecord; view: YourSizeView } {
  const worn = usableWorn(record).find((w) => w.shop === shop && w.kind === askedKind(view));
  return worn ? { record: tellSize(record, { ...worn, fit }), view: closed(view.kind) } : { record, view };
}

/**
 * After a measurement was typed, changed or emptied. The first sizes it gives show on a kind that has
 * them; after that the kind on show never changes, and asks for what it lacks. Sizes close the open shop.
 */
export function measured(view: YourSizeView, before: ShopBody, after: ShopBody): YourSizeView {
  const kind = canSizeAny(before) ? view.kind : settle(view.kind, after);
  return canSize(after)[kind] ? closed(kind) : look(kind, view.open, after);
}

export const KIND_LABEL: Record<PieceKind, string> = { top: 'Tops', bottoms: 'Bottoms', dress: 'Dresses' };
/** The record with one measurement typed (cm), or emptied. */
export function withGirth(record: BodyRecord, key: 'chestCm' | 'waistCm' | 'hipsCm', cm: number | undefined): BodyRecord {
  const { overrides, ...rest } = record;
  const { [key]: _, ...others } = overrides ?? {};
  const next = cm === undefined ? others : { ...others, [key]: cm };
  return Object.keys(next).length > 0 ? { ...rest, overrides: next } : rest;
}

const NEEDS: Record<PieceKind, string> = { top: 'Tops need', bottoms: 'Bottoms need', dress: 'Dresses need' };
const NEED_WORDS: Record<Need, string> = { bust: 'bust', 'waist-or-hips': 'waist or hips' };

export function headline(view: YourSizeView, body: ShopBody): string {
  if (!canSizeAny(body)) return 'Know your size before you buy.';
  const { kind, open, ask } = view;
  const gap = gapIn(kind, body);
  if (!gap) return 'Your size, shop by shop.';
  if (kind !== 'dress') return `${NEEDS[kind]} your ${NEED_WORDS[gap]}.`;
  // An open shop asks for a size, not a measurement.
  const missing = open && ask === ASK_FOR[gap] ? `${ask} size` : NEED_WORDS[gap];
  return `${NEEDS[kind]} your ${missing} too.`;
}

/** How a size she wears fits her. */
export const FITS: readonly { fit: WornFit; label: string }[] = [
  { fit: 'right', label: 'Just right' },
  { fit: 'tight', label: 'A bit tight' },
  { fit: 'loose', label: 'A bit loose' },
];

/** Whole rows of sizes, each at least 44 px wide on a phone. */
export const columns = (sizes: number): number => (sizes <= 5 ? 5 : sizes <= 8 ? 4 : 6);

/** Princess Polly's labels start with it; its question says it once instead. */
const US = 'US ';

/** A shop's sizes to tap: `size` as on its chart, `label` as its button says it. */
function sizeButtons(chart: BodyChart): { sizes: { size: string; label: string }[]; inUs: boolean } {
  const sizes = offeredSizes(chart).map((size) => ({ size, label: size.replace(US, '') }));
  return { sizes, inUs: sizes.some((s) => s.label !== s.size) };
}

/** What to ask before a piece can be sized, wherever its size would be. */
export interface MissingAsk {
  heading: string;
  /** Her other size at a shop she named, the quicker way to answer; null when she named none. */
  pick: { shop: BrandKey; kind: 'top' | 'bottoms'; sizes: { size: string; label: string }[] } | null;
  fields: readonly ('chest' | 'waist' | 'hips')[];
}

/** `from` is the piece's own shop: asked about first, when she named it. */
export function askMissing(kind: PieceKind, need: Need, body: ShopBody, from?: BrandKey): MissingAsk {
  const fields = need === 'bust' ? (['chest'] as const) : (['waist', 'hips'] as const);
  const shop = namedShop(body, from);
  if (shop) {
    const asked = ASK_FOR[need];
    const { sizes, inUs } = sizeButtons(pageChart(shop));
    return { heading: `What ${inUs ? 'US ' : ''}size ${asked} do you wear at ${pageChart(shop).name}?`, pick: { shop, kind: asked, sizes }, fields };
  }
  const words = need === 'bust' && body.bodyType === 'mens' ? 'chest' : NEED_WORDS[need];
  return { heading: `${NEEDS[kind]} your ${words}${kind === 'dress' && canSizeAny(body) ? ' too' : ''}.`, pick: null, fields };
}

/** To the nearest half inch or whole cm, in her units. */
const shown = (cm: number, units: UnitSystem): string => String(units === 'metric' ? Math.round(cm) : Math.round(cmToIn(cm) * 2) / 2);

/** A number from a shop's chart: as printed when it's in her units, else converted. */
function printed(value: number, chart: BodyChart, units: UnitSystem): string {
  if ((chart.unit === 'cm') === (units === 'metric')) return String(value);
  return shown(chart.unit === 'cm' ? value : inToCm(value), units);
}

const ends = (value: PrintedValue): readonly number[] => (typeof value === 'number' ? [value] : value);

/** What a size measures where this kind goes by it ("Waist 30–32, hips 39–40.5"), or how far a shop's largest goes ("Bust to 39.5"). */
function measuresText(chart: BodyChart, size: string, kind: PieceKind, units: UnitSystem, largest: boolean): string {
  const row = chart.sizes.find((s) => s.label === size)!;
  const text = MEASURES_FOR[kind]
    .map((measure) => {
      const numbers = ends(row[measure]).map((n) => printed(n, chart, units));
      return `${measure} ${largest ? `to ${numbers[numbers.length - 1]}` : numbers.join('–')}`;
    })
    .join(', ');
  return text[0]!.toUpperCase() + text.slice(1);
}

const FIT_WORDS: Record<Exclude<WornFit, 'right'>, string> = { tight: 'a bit tight', loose: 'a bit loose' };

export interface ShopRowText {
  shop: BrandKey;
  name: string;
  open: boolean;
  /** Greyed, because another shop is open. */
  dim: boolean;
  /** The size to buy there. */
  size: string | null;
  /** On the peach tag: she told us her size for this shop and kind. */
  tag: boolean;
  /** "Stops at XL", in place of a size. */
  stops: string | null;
  /** What that size measures, as the shop prints it. */
  measures: string | null;
  /** How her own size there fits. */
  fitLine: string | null;
  /** What the open shop asks for. */
  question: string | null;
  /** The open shop's sizes: `size` as on its chart, `label` as its button says it. */
  sizes: { size: string; label: string; picked: boolean }[];
  /** How the picked size fits. */
  fit: WornFit | null;
  /** The row's accessible name. */
  says: string;
}

export function shopRow(shop: BrandKey, view: YourSizeView, body: ShopBody, units: UnitSystem): ShopRowText {
  const chart = pageChart(shop);
  const { name } = chart;
  const told = (kind: PieceKind) => body.worn.find((w) => w.shop === shop && w.kind === kind);
  const row: ShopRowText = {
    shop,
    name,
    open: view.open === shop,
    dim: view.open !== null && view.open !== shop,
    size: null,
    tag: false,
    stops: null,
    measures: null,
    fitLine: null,
    question: null,
    sizes: [],
    fit: null,
    says: name,
  };

  if (row.open) {
    const kind = askedKind(view);
    const picked = told(kind);
    const { sizes, inUs } = sizeButtons(chart);
    return { ...row, question: `Your ${kind} size${inUs ? ', US' : ''}`, sizes: sizes.map((s) => ({ ...s, picked: s.size === picked?.size })), fit: picked?.fit ?? null };
  }

  const cell = shopSize(shop, view.kind, body);
  if (cell.kind === 'missing') return row;
  const size = cell.kind === 'size' ? cell.size : null;
  const stops = cell.kind === 'stops' ? `Stops at ${cell.largest}` : null;
  const measures = measuresText(chart, cell.kind === 'size' ? cell.size : cell.largest, view.kind, units, cell.kind === 'stops');
  // While another shop is open, this one stays quiet: no tag, nothing to change.
  const own = row.dim ? undefined : told(view.kind);
  const fitLine = own ? (own.fit === 'right' ? 'fits just right' : `your ${own.size} is ${FIT_WORDS[own.fit]}`) : null;
  const tag = cell.kind === 'size' && cell.own && !row.dim;
  return { ...row, size, tag, stops, measures, fitLine, says: [name, size ?? stops, measures, fitLine].filter(Boolean).join(', ') };
}

/** What a screen reader hears after a change: every shop's size at once, or what the kind on show still needs. */
export function announcement(view: YourSizeView, body: ShopBody, units: UnitSystem): string {
  const can = canSize(body);
  if (!can[view.kind]) return can.top || can.bottoms ? headline(view, body) : '';
  if (view.open) return '';
  const sizes = SHOP_ORDER.map((shop) => {
    const { name, size, stops } = shopRow(shop, view, body, units);
    return `${name} ${size ?? stops!.replace('Stops', 'stops')}`;
  });
  return `${KIND_LABEL[view.kind]}: ${sizes.join(', ')}.`;
}

/** Our estimate for one of her three numbers, or null: nothing to go on, or she typed it. */
export function girthField(measure: BodyMeasure, body: ShopBody, units: UnitSystem): { estimate: string | null } {
  const part = body.parts[measure];
  // Height and weight put the waist lower than shops measure it, so that one isn't shown.
  if (!part || part.source === 'tape' || (measure === 'waist' && part.source === 'height')) return { estimate: null };
  return { estimate: shown(part.cm, units) };
}
