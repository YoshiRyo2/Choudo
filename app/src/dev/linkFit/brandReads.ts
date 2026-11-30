/**
 * Choudo's own Uniqlo and Zara readers (core's) as read parts: their chart rows
 * exactly as core builds them, sourced to the brand's chart, and their photos.
 * Uniqlo's JSON says which photos have a model in them; core doesn't keep that, so
 * it's read here from the raw details. Nothing is fetched here.
 */

import type { SeedGarment } from '@choudo/core/domain/garments/types';
import { parseProductLink, uniqloToSeedGarment, zaraToSeedGarment, type FetchedProduct } from '@choudo/core/domain/links';
import type { ReadPart } from './mergeRead';
import type { ChartKey, ReaderChart, ReaderOutput, Sourced } from './types';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const today = () => new Date().toISOString().slice(0, 10);

/** A core seed garment's sizes as chart rows, sourced to `chartName`. */
function chartOf(garment: SeedGarment, chartName: string): ReaderChart<Sourced> {
  const definitions = garment.chart.definitions ?? {};
  return {
    kind: 'garment',
    unit: garment.chart.unit,
    girth: typeof garment.chart.girth === 'string' ? garment.chart.girth : garment.chart.girth.default,
    lengthFrom: definitions.length ?? 'unknown',
    sleeveFrom: definitions.sleeve ?? 'unknown',
    rows: garment.sizes.map((s) => ({
      size: s.label,
      values: Object.fromEntries(
        Object.entries(s.measurements).map(([key, v]) => [
          key,
          { raw: String(typeof v === 'number' ? v : v.value), source: `${chartName} › ${s.label} › ${key}`, from: 'data' } satisfies Sourced,
        ]),
      ) as Partial<Record<ChartKey, Sourced>>,
    })),
  };
}

function common(garment: SeedGarment, product: FetchedProduct): ReadPart {
  return {
    brand: garment.brand,
    name: garment.name,
    isTop: true,
    garmentType: garment.type,
    sleeve: garment.sleeve ?? null,
    neckline: garment.neckline ?? null,
    colours: (product.colors ?? []).map((c) => ({ name: c.name, photoUrls: c.imageUrl ? [c.imageUrl] : [] })),
  };
}

/** Uniqlo's details result (the new shape, or the older items[0]). */
function itemOf(details: unknown): Json | null {
  const result = isObject(details) ? details.result : null;
  if (!isObject(result)) return null;
  return Array.isArray(result.items) ? (isObject(result.items[0]) ? result.items[0] : null) : result;
}

type Photo = ReaderOutput['photos'][number];

/** Every main and sub photo: no model in it = the shirt by itself, a model = worn. */
function uniqloPhotos(item: Json): { photos: Photo[]; byCode: Map<string, string[]> } {
  const images = isObject(item.images) ? item.images : {};
  const names = new Map<string, string>();
  for (const c of Array.isArray(item.colors) ? item.colors : []) {
    if (isObject(c) && typeof c.displayCode === 'string' && typeof c.name === 'string') names.set(c.displayCode, c.name);
  }
  const photos: Photo[] = [];
  const byCode = new Map<string, string[]>();
  const add = (entry: unknown, code: string | null, view: Photo['view']) => {
    if (!isObject(entry) || typeof entry.image !== 'string' || !entry.image.startsWith('https://')) return;
    if (photos.some((p) => p.url === entry.image)) return;
    const shows = Array.isArray(entry.model) ? (entry.model.length === 0 ? 'shirt-alone' : 'worn') : 'other';
    photos.push({ url: entry.image, shows, view, colour: code ? (names.get(code) ?? null) : null });
    if (code) byCode.set(code, [...(byCode.get(code) ?? []), entry.image]);
  };
  for (const [code, entry] of Object.entries(isObject(images.main) ? images.main : {})) add(entry, code, 'front');
  for (const entry of Array.isArray(images.sub) ? images.sub : []) add(entry, isObject(entry) && typeof entry.colorCode === 'string' ? entry.colorCode : null, 'other');
  return { photos, byCode };
}

/** Choudo's Uniqlo reader: the details and size-chart JSON as a read part; {} when core can't read them. */
export function fromUniqlo(details: unknown, sizeChart: unknown, url: string): ReadPart {
  const link = parseProductLink(url);
  if (!link || link.brand !== 'uniqlo') return {};
  const r = uniqloToSeedGarment(sizeChart, details, link, today());
  const item = itemOf(details);
  if (!r.ok || !item) return {};
  const { photos, byCode } = uniqloPhotos(item);
  const sizes = (Array.isArray(item.sizes) ? item.sizes : []).map((s) => (isObject(s) && typeof s.name === 'string' ? s.name : null)).filter((s) => s !== null);
  return {
    ...common(r.garment, r.product),
    colours: (r.product.colors ?? []).map((c) => ({ name: c.name, photoUrls: byCode.get(c.code) ?? (c.imageUrl ? [c.imageUrl] : []) })),
    photos,
    ...(sizes.length ? { sizesSold: sizes } : {}),
    chart: chartOf(r.garment, 'Uniqlo size chart'),
  };
}

/** Choudo's Zara reader: the search and size-guide JSON as a read part; {} when core can't read them. */
export function fromZara(search: unknown, guide: unknown, url: string): ReadPart {
  const link = parseProductLink(url);
  if (!link || link.brand !== 'zara') return {};
  const r = zaraToSeedGarment(search, guide, link, today());
  if (!r.ok) return {};
  const photos: Photo[] = (r.product.colors ?? [])
    .filter((c) => c.imageUrl)
    .map((c) => ({ url: c.imageUrl!, shows: 'other', view: 'other', colour: c.name }));
  return { ...common(r.garment, r.product), photos, chart: chartOf(r.garment, 'Zara size guide') };
}
