/**
 * Real products from body-chart brands (bodyCharts.ts), for Discover's brand cards. Reads one product
 * of a store's public Shopify list (/products.json; app/scripts/brand-catalogue.mjs asks for it). A
 * product is read with the brand's chart its sizes use (readBrandProduct); one no chart of the brand
 * can size is left out, never mapped by guesswork. Never seed.json, the fit engine or the mannequin. Pure.
 */

import { AFFILIATE_PROGRAMS, affiliateUrl, isValidProgram, type AffiliateProgram } from './affiliate';
import { BODY_CHARTS, chartsOf, mainChart, type BodyChart, type BodyChartKey, type BrandKey } from './bodyCharts';
import { pieceKindOf, pieceSizingOf, type PieceKind } from './bodyChartFit';
import { titleCase } from './names';

export interface BrandProduct {
  /** "princesspolly:7412345", by brand (not chart): the colon keeps it apart from every garment id. */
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
  /** The day its brand's prices were read ("2026-12-03"): added when the page loads the list (withCheckedOn), not in the file. */
  checkedOn?: string;
  /**
   * A saved copy of a product the list no longer has (ui-logic/state/savedProducts.ts). Nobody knows its stock:
   * `sizesInStock` is empty, and that doesn't mean sold out.
   */
  unlisted?: true;
}

/**
 * Why a product isn't in the feed: not clothes, not sized by this brand's charts (men's, unisex, swim,
 * intimates, cup-sized), one size, sizes no chart has, nothing in stock, or no id, name, date or photo.
 */
export type DropReason = 'noKind' | 'skipped' | 'noSize' | 'labelMismatch' | 'soldOut' | 'unreadable';
export const DROP_REASONS: readonly DropReason[] = ['noKind', 'skipped', 'noSize', 'labelMismatch', 'soldOut', 'unreadable'];

const MAX_PHOTOS = 3;

/**
 * What each brand's body charts don't size, by the store's product type, tags and option names.
 * `onlyTypes`: a product type that doesn't match is skipped.
 */
export const BRAND_SKIPS: Record<BrandKey, { types?: RegExp; tags?: RegExp; options?: RegExp; onlyTypes?: RegExp }> = {
  princesspolly: {},
  edikted: {},
  // Alo's types read "Women:Tops:Tanks" / "Men:Tops"; its chart is women's. Not every unisex piece has one of these
  // tags: readBase asks the style code in its handle too.
  alo: { onlyTypes: /^women:/i, tags: /^(?:BR:unisex|Unisex:DuplicateSKU)$/i },
  // "ski" as a word: "Skirts" stay.
  ohpolly: { options: /^cup size$/i, types: /swim|\bski(?:wear)?\b|foot|shoe/i },
  whitefox: { types: /intimate|swim|shoe/i },
  // Swimwear and intimates have charts of their own; shoes are sized by foot.
  meshki: { types: /intimate|swim|shoe/i },
};

/** Shopify's tags: an array, or one comma-separated string. */
const tagsOf = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).flatMap((t) => (typeof t === 'string' && t.trim() ? [t.trim()] : []));

function isSkipped(brand: BrandKey, raw: Row): boolean {
  const { types, tags, options, onlyTypes } = BRAND_SKIPS[brand];
  const type = text(raw.product_type);
  if (onlyTypes && !onlyTypes.test(type)) return true;
  if (types?.test(type)) return true;
  if (tags && tagsOf(raw.tags).some((t) => tags.test(t))) return true;
  return options !== undefined && rows(raw.options).some((o) => options.test(text(o.name)));
}

/** Accessories' words: one after the piece's own word means it isn't clothes ("jean-belt"; "boot-cut-jeans" is). */
const ACCESSORY =
  /(?:^|[-_\s])(?:bag|purse|tote|clutch|wallet|clip|scrunchie|belt|hat|cap|beanie|headband|scarf|glove|mitten|sock|tights|warmer|shoe|boot|heel|sandal|sneaker|slipper|flat|mule|loafer|earring|necklace|choker|anklet|bracelet|ring|sunglasses|accessor(?:y|ies)|jewell?ery|gift|pet)(?:e?s)?(?=[-_\s]|$)/gi;

/** Whether a name is an accessory's: no word that names a piece after it (a length doesn't: "shoulder-bag-mini"). */
function isAccessory(name: string): boolean {
  const last = [...name.matchAll(ACCESSORY)].pop();
  return last !== undefined && !pieceKindOf({ handle: name.slice(last.index + last[0].length).replace(/mini|midi|maxi/g, '') });
}

/** Whether a product's type, handle or title says it's an accessory. */
const namesAccessory = (handle: string, productType: string, title: string): boolean =>
  productType.match(ACCESSORY) !== null || isAccessory(handle) || isAccessory(title);

/**
 * The kind of clothes a product is, or null: pieceKindOf on the handle, the store's product type, then
 * the title (Edikted's handles are style codes), without accessories named like clothes.
 */
function clothesKind(handle: string, productType: string, title: string): PieceKind | null {
  if (namesAccessory(handle, productType, title)) return null;
  return pieceKindOf({ handle, collection: productType }) ?? pieceKindOf({ handle: title });
}

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

type Read = { product: BrandProduct } | { dropped: DropReason };

/** What every chart of a brand reads alike, or why the product is left out: unreadable, skipped, noKind. */
type Base = { raw: Row; id: number; handle: string; title: string; published: number; photos: string[]; kind: PieceKind };

function readBase(brand: BrandKey, raw: unknown): Base | { dropped: DropReason } {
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
  if (isSkipped(brand, raw)) return { dropped: 'skipped' };

  const kind = clothesKind(handle, text(raw.product_type).toLowerCase(), title.toLowerCase());
  if (!kind) return { dropped: 'noKind' };
  // Its handle says men's, or doesn't say whose (Alo's unisex): not in the sizes the brand's charts measure.
  if (pieceSizingOf({ chart: brand, handle }) !== mainChart(brand).sizing) return { dropped: 'skipped' };
  return { raw, id, handle, title, published, photos, kind };
}

/** A product's page on its brand's own store. */
export const productUrl = (chart: Pick<BodyChart, 'store'>, handle: string): string => `${chart.store}/products/${handle}`;

/** The product's sizes read with one chart (its size option and labels), or why that chart can't. */
function readSizes(chart: BodyChart, { raw, id, handle, title, published, photos, kind }: Base): Read {
  const option = (chart.sizeOption ?? 'Size').toLowerCase();
  const sizeAt = rows(raw.options).findIndex((o) => text(o.name).toLowerCase() === option);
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
      id: `${chart.brand}:${id}`,
      chartKey: chart.key,
      handle,
      title: titleCase(title),
      url: productUrl(chart, handle),
      photos,
      price: price > 0 ? { amount: price, currency: chart.currency } : null,
      sizes: labels.filter((l) => variants.some((v) => sizeOf(v) === l)),
      sizesInStock: labels.filter((l) => inStock.some((v) => sizeOf(v) === l)),
      kind,
      publishedAt: new Date(published).toISOString(),
    },
  };
}

/** A product as a card needs it, read with this one chart, or why it's left out. Never throws. */
export function readShopifyProduct(chart: BodyChart, raw: unknown): Read {
  const base = readBase(chart.brand, raw);
  return 'dropped' in base ? base : readSizes(chart, base);
}

/** How far a chart got before it gave up: the furthest wins the drop reason. */
const FURTHEST: readonly DropReason[] = ['noSize', 'labelMismatch', 'soldOut'];

/**
 * A brand's product, read with the first of its charts (main chart first) whose size option and labels
 * it uses. When none can, the reason is the furthest any got: soldOut over labelMismatch over noSize.
 * Never throws.
 */
export function readBrandProduct(brand: BrandKey, raw: unknown): Read {
  const base = readBase(brand, raw);
  if ('dropped' in base) return base;
  let furthest: DropReason = 'noSize';
  for (const chart of chartsOf(brand)) {
    const read = readSizes(chart, base);
    if ('product' in read) return read;
    if (FURTHEST.indexOf(read.dropped) > FURTHEST.indexOf(furthest)) furthest = read.dropped;
  }
  return { dropped: furthest };
}

/**
 * How well the reader understood a product, for the health check (app/scripts/health-check.mjs): `read`; `soldOut`,
 * when every variant says so (a store that stopped saying drops as soldOut too); `notClothes`, when an accessory's word
 * says so; else `unclear`, which a store changing its answer's shape would give.
 */
export type ProductReading = 'read' | 'soldOut' | 'notClothes' | 'unclear';

export function productReading(brand: BrandKey, raw: unknown): ProductReading {
  const read = readBrandProduct(brand, raw);
  if ('product' in read) return 'read';
  if (!isRow(raw)) return 'unclear';
  if (read.dropped === 'soldOut' && rows(raw.variants).every((v) => v.available === false)) return 'soldOut';
  if (read.dropped === 'noKind' && namesAccessory(text(raw.handle), text(raw.product_type).toLowerCase(), text(raw.title).toLowerCase())) return 'notClothes';
  return 'unclear';
}

/** A product as a card needs it, or null when it's left out. */
export function fromShopifyProduct(chart: BodyChart, raw: unknown): BrandProduct | null {
  const read = readShopifyProduct(chart, raw);
  return 'product' in read ? read.product : null;
}

/** The brand's affiliate program, when it has one with usable IDs. */
function programOf(product: Pick<BrandProduct, 'chartKey'>, programs: Record<BrandKey, AffiliateProgram | null>): AffiliateProgram | null {
  const program = programs[BODY_CHARTS[product.chartKey].brand];
  return program && isValidProgram(program) ? program : null;
}

/**
 * The link a product opens with: the only place outgoing product links are built. The brand's own page,
 * through its affiliate network once the brand has approved Choudo (affiliate.ts).
 */
export function outboundUrl(product: Pick<BrandProduct, 'url' | 'chartKey'>, programs = AFFILIATE_PROGRAMS): string {
  const program = programOf(product, programs);
  return program ? affiliateUrl(program, product.url) : product.url;
}

/** Whether Shop may earn Choudo a commission: its link carries a tag. Only then is the commission line shown. */
export const earnsCommission = (product: Pick<BrandProduct, 'chartKey'>, programs = AFFILIATE_PROGRAMS): boolean =>
  programOf(product, programs) !== null;
