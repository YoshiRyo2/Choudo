/**
 * Brands that publish one body chart for everything they sell (bust / waist / hip per size), so a
 * pasted link from them gets a size without fetching anything ("body-chart mode"). The numbers are
 * copied as published, in inches, so each line can be checked against the source; `chartSizesCm`
 * converts them. Never guess a number: copy it from the brand's own size guide. Pure, imports nothing.
 */

export type BodyChartKey = 'princesspolly' | 'edikted';
export const BODY_CHART_KEYS: readonly BodyChartKey[] = ['princesspolly', 'edikted'];

/** The body measurements a body chart gives. */
export type BodyMeasure = 'bust' | 'waist' | 'hips';
export const BODY_MEASURES: readonly BodyMeasure[] = ['bust', 'waist', 'hips'];

/** A printed value: one number (a point) or a range [min, max]. */
export type PrintedValue = number | readonly [number, number];

export interface PrintedSize {
  label: string;
  bust: PrintedValue;
  waist: PrintedValue;
  hips: PrintedValue;
}

/** The sizes a piece is sold in. The first range whose `handle` matches the product's handle wins; the last has none. */
export interface SizeRange {
  /** "Curve": named in the answer when the size someone needs is in it rather than this piece's range. */
  name?: string;
  handle?: RegExp;
  sizes: readonly string[];
}

export interface BodyChart {
  key: BodyChartKey;
  name: string;
  /** The store's address, for "Open at" (https, no slash at the end). */
  store: string;
  /** Hosts whose product links are read with this chart (lower case). */
  hosts: readonly string[];
  /** Where the chart was copied from. */
  sourceUrl: string;
  checkedOn: string;
  unit: 'in';
  /** Every size on the chart, smallest first, as published. */
  sizes: readonly PrintedSize[];
  ranges: readonly SizeRange[];
}

const PRINCESS_POLLY: BodyChart = {
  key: 'princesspolly',
  name: 'Princess Polly',
  store: 'https://us.princesspolly.com',
  hosts: ['us.princesspolly.com'],
  // The "Size guide" on every product page (checked on this one). The site's /pages/size-guide shows
  // an older chart (US 0–12, bust and hip 1 in smaller): not this one.
  sourceUrl: 'https://us.princesspolly.com/products/lucky-one-lace-mini-dress-black',
  checkedOn: '2026-11-29',
  unit: 'in',
  sizes: [
    { label: 'US 0', bust: 31, waist: 24, hips: 34 },
    { label: 'US 2', bust: 32, waist: 25, hips: 35 },
    { label: 'US 4', bust: 34, waist: 27, hips: 37 },
    { label: 'US 6', bust: 36, waist: 29, hips: 39 },
    { label: 'US 8', bust: 38, waist: 31, hips: 41 },
    { label: 'US 10', bust: 40, waist: 33, hips: 43 },
    { label: 'US 12', bust: 42, waist: 35.5, hips: 45 },
    { label: 'US 14', bust: 46.5, waist: 39.5, hips: 51 },
    { label: 'US 16', bust: 49, waist: 42, hips: 53.5 },
    { label: 'US 18', bust: 52, waist: 45, hips: 56 },
    { label: 'US 20', bust: 55, waist: 48, hips: 59 },
  ],
  // Checked on 16 products (29 Nov 2026): "-curve" handles are sold in US 14–20; regular, petite and
  // tall ones in US 0–12.
  ranges: [
    { name: 'Curve', handle: /-curve(?:-\d+)?$/, sizes: ['US 14', 'US 16', 'US 18', 'US 20'] },
    { sizes: ['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12'] },
  ],
};

const EDIKTED: BodyChart = {
  key: 'edikted',
  name: 'Edikted',
  store: 'https://edikted.com',
  hosts: ['edikted.com', 'www.edikted.com'],
  sourceUrl: 'https://edikted.com/pages/size-guide',
  checkedOn: '2026-11-29',
  unit: 'in',
  sizes: [
    { label: 'XS', bust: [31.5, 32.5], waist: [24, 25], hips: [33, 34.5] },
    { label: 'S', bust: [32.5, 34], waist: [25, 27], hips: [35, 36.5] },
    { label: 'M', bust: [34, 35.5], waist: [27.5, 29.5], hips: [37, 38.5] },
    { label: 'L', bust: [35.5, 38], waist: [30, 32], hips: [39, 40.5] },
    { label: 'XL', bust: [38, 39.5], waist: [32, 34], hips: [41, 43] },
    { label: 'XXL', bust: [40, 42], waist: [34.5, 36.5], hips: [43.5, 45.5] },
  ],
  // The chart goes to XXL, but all 1,000 products in the store's listing (29 Nov 2026) are sold in XS–XL.
  ranges: [{ sizes: ['XS', 'S', 'M', 'L', 'XL'] }],
};

export const BODY_CHARTS: Record<BodyChartKey, BodyChart> = { princesspolly: PRINCESS_POLLY, edikted: EDIKTED };

/** The chart a host's links are read with, or undefined. */
export function bodyChartForHost(host: string): BodyChart | undefined {
  const h = host.toLowerCase();
  return BODY_CHART_KEYS.map((k) => BODY_CHARTS[k]).find((c) => c.hosts.includes(h));
}

/** One size in cm: each measurement a [min, max] range (a point has min = max). */
export interface ChartSizeCm {
  label: string;
  cm: Record<BodyMeasure, readonly [number, number]>;
}

/** Inches → cm, one decimal. */
export const inchesToCm = (inches: number): number => Math.round(inches * 2.54 * 10) / 10;

const rangeCm = (v: PrintedValue): readonly [number, number] =>
  typeof v === 'number' ? [inchesToCm(v), inchesToCm(v)] : [inchesToCm(v[0]), inchesToCm(v[1])];

/** The chart's sizes in cm, smallest first, points kept as points. */
export function chartSizesCm(chart: Pick<BodyChart, 'sizes'>): ChartSizeCm[] {
  return chart.sizes.map((s) => ({ label: s.label, cm: { bust: rangeCm(s.bust), waist: rangeCm(s.waist), hips: rangeCm(s.hips) } }));
}

/** The sizes a piece with this handle is sold in. */
export function soldSizes(chart: Pick<BodyChart, 'ranges'>, handle: string): SizeRange {
  return chart.ranges.find((r) => r.handle === undefined || r.handle.test(handle)) ?? chart.ranges[chart.ranges.length - 1]!;
}
