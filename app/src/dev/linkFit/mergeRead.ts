/**
 * Several readers' parts merged into one read: Choudo's own brand readers win every
 * field they set, then code (tables, JSON-LD, Shopify's JSON), and the local model
 * only fills what's still empty. The chart says who supplied it.
 */

import type { ChartKey, ReadBy, ReaderChart, ReaderOutput, Sourced } from './types';

/** What one reader found; a field it didn't find is left out. */
export type ReadPart = Partial<Omit<ReaderOutput, 'found'>> & {
  /** One-size numbers from the description ("Length: 22""), used only when nothing better is found. */
  oneSize?: { unit: 'cm' | 'in'; values: Partial<Record<ChartKey, Sourced>> };
  /** The product description as plain text, for textFacts; never merged. */
  description?: string;
};

const RANK: Record<ReadBy, number> = { uniqlo: 0, zara: 0, code: 1, 'claude-saved': 1, 'local-model': 2 };

const isSet = (v: unknown) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);

/** Every fit word the best-ranked readers with any found (a name's and a description's both), each once. */
function fitWordsOf(ordered: { by: ReadBy; part: ReadPart }[]): Sourced[] {
  const best = ordered.find((p) => isSet(p.part.fitWords));
  if (!best) return [];
  const words = ordered.filter((p) => RANK[p.by] === RANK[best.by]).flatMap((p) => p.part.fitWords ?? []);
  return words.filter((w, i) => words.findIndex((o) => o.raw === w.raw) === i);
}

export function mergeRead(parts: { by: ReadBy; part: ReadPart }[]): ReaderOutput & { readBy: ReadBy } {
  const ordered = [...parts].sort((a, b) => RANK[a.by] - RANK[b.by]);
  const first = <K extends keyof ReadPart>(key: K) => ordered.find((p) => isSet(p.part[key]));
  const value = <K extends keyof ReadPart>(key: K) => first(key)?.part[key];

  const chartFrom = first('chart');
  let chart: ReaderChart<Sourced> | null = chartFrom ? { ...chartFrom.part.chart!, readBy: chartFrom.by } : null;
  const sizesSold = (value('sizesSold') as string[] | undefined) ?? null;
  // One size's garment measurements: the chart when no reader found one, else kept beside it.
  const sampleFrom = first('garmentSample');
  let garmentSample = sampleFrom?.part.garmentSample ?? null;
  if (!chart && sampleFrom && garmentSample) {
    const { size, unit, values, lengthFrom } = garmentSample;
    chart = { kind: 'garment', unit, girth: 'unknown', lengthFrom: lengthFrom ?? 'unknown', sleeveFrom: 'unknown', rows: [{ size, values }], readBy: sampleFrom.by };
    garmentSample = null;
  }
  const oneSizeFrom = first('oneSize');
  if (!chart && oneSizeFrom && sizesSold?.length === 1 && Object.keys(oneSizeFrom.part.oneSize!.values).length) {
    const { unit, values } = oneSizeFrom.part.oneSize!;
    chart = { kind: 'garment', unit, girth: 'unknown', lengthFrom: 'unknown', sleeveFrom: 'unknown', rows: [{ size: sizesSold[0]!, values }], readBy: oneSizeFrom.by };
  }
  const name = (value('name') as string | undefined) ?? '';
  const contributed = ordered.find((p) => Object.values(p.part).some(isSet));
  return {
    found: name ? 'product' : 'not-a-product',
    brand: (value('brand') as string | undefined) ?? '',
    name,
    isTop: (ordered.find((p) => p.part.isTop !== undefined)?.part.isTop as boolean | undefined) ?? false,
    garmentType: (value('garmentType') as ReaderOutput['garmentType'] | undefined) ?? null,
    sleeve: (value('sleeve') as ReaderOutput['sleeve'] | undefined) ?? null,
    neckline: (value('neckline') as ReaderOutput['neckline'] | undefined) ?? null,
    colours: (value('colours') as ReaderOutput['colours'] | undefined) ?? [],
    photos: (value('photos') as ReaderOutput['photos'] | undefined) ?? [],
    sizesSold,
    fitWords: fitWordsOf(ordered),
    chart,
    garmentSample,
    readBy: chart?.readBy ?? contributed?.by ?? ordered[0]?.by ?? 'code',
  };
}

/** A read's photos at most: a gallery, never a whole page of thumbnails, flags and related products. */
export const MAX_READ_PHOTOS = 40;

/**
 * A read with at most `max` photos: the ones a reader tagged (shirt alone, worn) first,
 * in order, then untagged ones. A colour keeps only its photos still in the list (or
 * never in it), `max` at most.
 */
export function capPhotos<T extends ReaderOutput>(raw: T, max = MAX_READ_PHOTOS): T {
  const photos = [...raw.photos.filter((p) => p.shows !== 'other'), ...raw.photos.filter((p) => p.shows === 'other')].slice(0, max);
  const all = new Set(raw.photos.map((p) => p.url));
  const kept = new Set(photos.map((p) => p.url));
  const colours = raw.colours.map((c) => ({ ...c, photoUrls: c.photoUrls.filter((u) => kept.has(u) || !all.has(u)).slice(0, max) }));
  return { ...raw, photos, colours };
}
