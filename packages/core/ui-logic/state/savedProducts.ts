/**
 * Saved brand products, copied onto the device (STORAGE_KEYS.savedProducts), so one stays in Saved after the
 * weekly update drops it from the list. A copy has no stock: nobody knows it once the product isn't listed.
 * Pure; nothing here is ever sent.
 */

import { BODY_CHART_KEYS, BODY_CHARTS, PIECE_KINDS, productUrl, type BodyChart, type BrandProduct } from '../../domain/links';
import { withShownPhotos } from './brandFeed';

/** What's kept of a saved product. Its link is built again from the brand's store when it's read. */
export type SavedProduct = Omit<BrandProduct, 'url' | 'sizesInStock' | 'unlisted'>;

function toCopy({ id, chartKey, handle, title, photos, price, sizes, kind, publishedAt, checkedOn }: BrandProduct): SavedProduct {
  return { id, chartKey, handle, title, photos, price, sizes, kind, publishedAt, checkedOn };
}

/**
 * The copies to keep: one per saved product, fresh from `products` where it's there, else the one we had.
 * The same array when nothing changed, so there's nothing to write.
 */
export function keepSavedProducts(copies: SavedProduct[], likedIds: readonly string[], products: readonly BrandProduct[]): SavedProduct[] {
  const liked = new Set(likedIds);
  const fresh = new Map(products.filter((p) => liked.has(p.id)).map((p) => [p.id, toCopy(p)]));
  const kept = copies.filter((c) => isRecord(c) && liked.has(c.id));
  const had = new Set(kept.map((c) => c.id));
  const next = [...kept.map((c) => fresh.get(c.id) ?? c), ...[...fresh.values()].filter((c) => !had.has(c.id))];
  return JSON.stringify(next) === JSON.stringify(copies) ? copies : next;
}

/** The saved products that aren't in `listed` any more, as the screens show them. A damaged copy is skipped. */
export function unlistedProducts(copies: readonly SavedProduct[], listed: readonly BrandProduct[]): BrandProduct[] {
  const listedIds = new Set(listed.map((p) => p.id));
  return withShownPhotos(copies.flatMap((c) => readCopy(c) ?? []).filter((p) => !listedIds.has(p.id)));
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isText = (v: unknown): v is string => typeof v === 'string' && v !== '';
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);
const isDay = (v: unknown): boolean => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isPrice = (v: unknown): boolean =>
  isRecord(v) && typeof v.amount === 'number' && v.amount > 0 && typeof v.currency === 'string' && /^[A-Z]{3}$/.test(v.currency);

/** A stored copy as a product, or null when it's damaged or its brand's chart can't size it any more. */
function readCopy(v: unknown): BrandProduct | null {
  if (!isRecord(v) || !(BODY_CHART_KEYS as readonly unknown[]).includes(v.chartKey)) return null;
  const chart: BodyChart = BODY_CHARTS[v.chartKey as BrandProduct['chartKey']];
  if (!isText(v.id) || !isText(v.handle) || !isText(v.title) || !isText(v.publishedAt)) return null;
  if (!isTextList(v.photos) || !isTextList(v.sizes) || !(PIECE_KINDS as readonly unknown[]).includes(v.kind)) return null;
  if (v.price !== null && !isPrice(v.price)) return null;
  if (v.checkedOn !== undefined && !isDay(v.checkedOn)) return null;
  const copy = v as unknown as SavedProduct;
  const sizes = copy.sizes.filter((size) => chart.sizes.some((s) => s.label === size));
  if (sizes.length === 0) return null;
  return {
    ...toCopy({ ...copy, url: '', sizesInStock: [] }),
    url: productUrl(chart, copy.handle),
    sizes,
    sizesInStock: [],
    // A price is only worth showing with the day it was read.
    price: copy.checkedOn ? copy.price : null,
    unlisted: true,
  };
}

/** Any list reads: each copy is checked on its own (unlistedProducts), so one damaged copy never loses the rest. */
export const isSavedProductList = (v: unknown): v is SavedProduct[] => Array.isArray(v);
