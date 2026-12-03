/**
 * Real products from body-chart brands (bodyCharts.ts), for Discover's brand cards. Reads one product
 * of a store's public Shopify list (/products.json; app/scripts/brand-catalogue.mjs asks for it on a
 * developer's machine). A product the brand's chart can't size is left out, never mapped by guesswork.
 * Never seed.json, the fit engine or the mannequin. Pure.
 */

import type { BodyChart, BodyChartKey } from './bodyCharts';
import { pieceKindOf, type PieceKind } from './bodyChartFit';
import { titleCase } from './names';

export interface BrandProduct {
  /** "princesspolly:7412345": the colon keeps it apart from every garment id. */
  id: string;
  chartKey: BodyChartKey;
  handle: string;
  title: string;
  url: string;
  /** Up to MAX_PHOTOS, https only, as the store orders them. */
  photos: string[];
  price: { amount: number; currency: string } | null;
  /** Every size it's made in: the chart's own labels, in its order. */
  sizes: string[];
  sizesInStock: string[];
  kind: PieceKind;
  /** ISO, UTC. */
  publishedAt: string;
}

/** Why a product isn't in the feed: not clothes, one size, sizes the chart doesn't have, nothing in stock, or no id, name, date or photo. */
export type DropReason = 'noKind' | 'noSize' | 'labelMismatch' | 'soldOut' | 'unreadable';
export const DROP_REASONS: readonly DropReason[] = ['noKind', 'noSize', 'labelMismatch', 'soldOut', 'unreadable'];

const MAX_PHOTOS = 3;

/** What each store's prices are in: /products.json doesn't say. Checked on a product page of each, 3 Dec 2026. */
const STORE_CURRENCY: Record<BodyChartKey, string> = { princesspolly: 'USD', edikted: 'USD' };

/** Accessories' words: one after the piece's own word means it isn't clothes ("jean-belt"; "boot-cut-jeans" is). */
const ACCESSORY =
  /(?:^|[-_\s])(?:bag|purse|tote|clutch|wallet|clip|scrunchie|belt|hat|cap|beanie|headband|scarf|glove|mitten|sock|tights|warmer|shoe|boot|heel|sandal|sneaker|slipper|flat|mule|loafer|earring|necklace|choker|anklet|bracelet|ring|sunglasses|accessor(?:y|ies)|jewell?ery|gift|pet)(?:e?s)?(?=[-_\s]|$)/gi;

/** Whether a name is an accessory's: no word that names a piece after it (a length doesn't: "shoulder-bag-mini"). */
function isAccessory(name: string): boolean {
  const last = [...name.matchAll(ACCESSORY)].pop();
  return last !== undefined && !pieceKindOf({ handle: name.slice(last.index + last[0].length).replace(/mini|midi|maxi/g, '') });
}

/**
 * The kind of clothes a product is, or null: pieceKindOf on the handle, the store's product type, then
 * the title (Edikted's handles are style codes), without accessories named like clothes.
 */
function clothesKind(handle: string, productType: string, title: string): PieceKind | null {
  if (productType.match(ACCESSORY) || isAccessory(handle) || isAccessory(title)) return null;
  return pieceKindOf({ handle, collection: productType }) ?? pieceKindOf({ handle: title });
}

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** A product as a card needs it, or why it's left out. Never throws. */
export function readShopifyProduct(chart: BodyChart, raw: unknown): { product: BrandProduct } | { dropped: DropReason } {
  if (!isRow(raw)) return { dropped: 'unreadable' };
  const { id } = raw;
  const handle = text(raw.handle);
  const title = text(raw.title);
  const published = Date.parse(text(raw.published_at));
  const photos = rows(raw.images)
    .map((i) => text(i.src))
    .filter((src) => src.startsWith('https://'))
    .slice(0, MAX_PHOTOS);
  if (typeof id !== 'number' || !handle || !title || Number.isNaN(published) || photos.length === 0) return { dropped: 'unreadable' };

  const kind = clothesKind(handle, text(raw.product_type).toLowerCase(), title.toLowerCase());
  if (!kind) return { dropped: 'noKind' };

  const sizeAt = rows(raw.options).findIndex((o) => text(o.name).toLowerCase() === 'size');
  const variants = rows(raw.variants);
  if (sizeAt < 0 || variants.length === 0) return { dropped: 'noSize' };
  const sizeOf = (v: Row) => text(v[`option${sizeAt + 1}`]);
  const labels = chart.sizes.map((s) => s.label);
  if (!variants.every((v) => labels.includes(sizeOf(v)))) return { dropped: 'labelMismatch' };

  const inStock = variants.filter((v) => v.available === true);
  if (inStock.length === 0) return { dropped: 'soldOut' };
  const price = Number.parseFloat(text(inStock[0]!.price));

  return {
    product: {
      id: `${chart.key}:${id}`,
      chartKey: chart.key,
      handle,
      title: titleCase(title),
      url: `${chart.store}/products/${handle}`,
      photos,
      price: price > 0 ? { amount: price, currency: STORE_CURRENCY[chart.key] } : null,
      sizes: labels.filter((l) => variants.some((v) => sizeOf(v) === l)),
      sizesInStock: labels.filter((l) => inStock.some((v) => sizeOf(v) === l)),
      kind,
      publishedAt: new Date(published).toISOString(),
    },
  };
}

/** A product as a card needs it, or null when it's left out. */
export function fromShopifyProduct(chart: BodyChart, raw: unknown): BrandProduct | null {
  const read = readShopifyProduct(chart, raw);
  return 'product' in read ? read.product : null;
}

/** The link a product opens with: the only place outgoing product links are built (affiliate links go here later). */
export function outboundUrl(product: Pick<BrandProduct, 'url'>): string {
  return product.url;
}
