/**
 * Brands that publish body charts for what they sell (bust / waist / hip per size), so a pasted link
 * from them gets a size without fetching anything ("body-chart mode"). A brand may have more than one
 * chart (Princess Polly's US sizes and its letters); its main chart has `key === brand` and carries
 * the brand's hosts, the others have none. The numbers are copied as published, in the unit printed
 * (inches or cm), so each line can be checked against the source; `chartSizesCm` gives them in cm.
 * Never guess a number: copy it from the brand's own size guide. Pure, imports only a type.
 */

import type { BodyType } from '../body';

/** A brand read by its body charts. */
export type BrandKey = 'princesspolly' | 'edikted' | 'alo' | 'ohpolly' | 'whitefox' | 'meshki';
export const BRAND_KEYS: readonly BrandKey[] = ['princesspolly', 'edikted', 'alo', 'ohpolly', 'whitefox', 'meshki'];

export type BodyChartKey = BrandKey | 'princesspolly-letters' | 'ohpolly-alpha';
/** Each brand's main chart before its others. */
export const BODY_CHART_KEYS: readonly BodyChartKey[] = [
  'princesspolly',
  'princesspolly-letters',
  'edikted',
  'alo',
  'ohpolly',
  'ohpolly-alpha',
  'whitefox',
  'meshki',
];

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
  brand: BrandKey;
  name: string;
  /** The store's address, for "Open at" (https, no slash at the end). */
  store: string;
  /** Hosts whose product links are read with this chart (lower case): the main chart's only, [] on the others. */
  hosts: readonly string[];
  /** Whose bodies it measures. Every chart here is the brand's women's one. */
  sizing: BodyType;
  /** Where the chart was copied from. */
  sourceUrl: string;
  checkedOn: string;
  /** The unit the chart is printed in; its numbers are stored as printed. */
  unit: 'in' | 'cm';
  /** The store's prices' currency. */
  currency: string;
  /** The Shopify option that holds the size (default 'Size', compared case-insensitively). */
  sizeOption?: string;
  /** Where the numbers came from, when it takes more than `sourceUrl` to say. Shown nowhere. */
  note?: string;
  /** Every size on the chart, smallest first, as published. */
  sizes: readonly PrintedSize[];
  ranges: readonly SizeRange[];
}

const PRINCESS_POLLY: BodyChart = {
  key: 'princesspolly',
  brand: 'princesspolly',
  name: 'Princess Polly',
  store: 'https://us.princesspolly.com',
  hosts: ['us.princesspolly.com'],
  sizing: 'womens',
  // The "Size guide" on every product page (checked on this one). The site's /pages/size-guide shows
  // an older chart (US 0–12, bust and hip 1 in smaller): not this one.
  sourceUrl: 'https://us.princesspolly.com/products/lucky-one-lace-mini-dress-black',
  checkedOn: '2026-11-29',
  unit: 'in',
  currency: 'USD',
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
  brand: 'edikted',
  name: 'Edikted',
  store: 'https://edikted.com',
  hosts: ['edikted.com', 'www.edikted.com'],
  sizing: 'womens',
  sourceUrl: 'https://edikted.com/pages/size-guide',
  checkedOn: '2026-11-29',
  unit: 'in',
  currency: 'USD',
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

/** Princess Polly's letter sizes (XS/S … L/XL): each spans the two US sizes its letters convert to. */
const PRINCESS_POLLY_LETTERS: BodyChart = {
  key: 'princesspolly-letters',
  brand: 'princesspolly',
  name: 'Princess Polly',
  store: 'https://us.princesspolly.com',
  hosts: [],
  sizing: 'womens',
  sourceUrl: 'https://us.princesspolly.com/pages/sizing',
  checkedOn: '2026-12-05',
  unit: 'in',
  currency: 'USD',
  note: "Built from PP's US chart and its letter → US conversion, both on the product page's Size Guide",
  // XS = US 2, S = US 4, M = US 6, L = US 8, XL = US 10.
  sizes: [
    { label: 'XS/S', bust: [32, 34], waist: [25, 27], hips: [35, 37] },
    { label: 'S/M', bust: [34, 36], waist: [27, 29], hips: [37, 39] },
    { label: 'M/L', bust: [36, 38], waist: [29, 31], hips: [39, 41] },
    { label: 'L/XL', bust: [38, 40], waist: [31, 33], hips: [41, 43] },
  ],
  ranges: [{ sizes: ['XS/S', 'S/M', 'M/L', 'L/XL'] }],
};

const ALO: BodyChart = {
  key: 'alo',
  brand: 'alo',
  name: 'Alo Yoga',
  store: 'https://www.aloyoga.com',
  hosts: ['www.aloyoga.com', 'aloyoga.com'],
  sizing: 'womens',
  // Women, United States, the Bodysuits & Dresses tab (the same numbers as every other tab).
  sourceUrl: 'https://www.aloyoga.com/pages/size-chart',
  checkedOn: '2026-12-05',
  unit: 'in',
  currency: 'USD',
  sizes: [
    { label: 'XXS', bust: [30, 32], waist: [23.5, 24.5], hips: [33, 34] },
    { label: 'XS', bust: [32, 34], waist: [25, 26.5], hips: [34.5, 36] },
    { label: 'S', bust: [34, 36], waist: [27, 28.5], hips: [36.5, 38] },
    { label: 'M', bust: [36, 38], waist: [29, 30.5], hips: [38.5, 40] },
    { label: 'L', bust: [38, 40], waist: [31, 33.5], hips: [40.5, 42.5] },
    { label: 'XL', bust: [40, 42.5], waist: [34, 36.5], hips: [43, 45.5] },
    { label: '2XL', bust: [42.5, 45.5], waist: [37, 40], hips: [46, 49] },
  ],
  ranges: [{ sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', '2XL'] }],
};

/** Oh Polly US, Numerical Single Sizing (printed in cm). Its products name the option "US Size". */
const OH_POLLY: BodyChart = {
  key: 'ohpolly',
  brand: 'ohpolly',
  name: 'Oh Polly',
  store: 'https://us.ohpolly.com',
  hosts: ['us.ohpolly.com'],
  sizing: 'womens',
  sourceUrl: 'https://us.ohpolly.com/pages/us-size-guide',
  checkedOn: '2026-12-05',
  unit: 'cm',
  currency: 'USD',
  sizeOption: 'US Size',
  sizes: [
    { label: '0', bust: 80, waist: 60, hips: 88 },
    { label: '2', bust: 84, waist: 64, hips: 92 },
    { label: '4', bust: 88, waist: 68, hips: 96 },
    { label: '6', bust: 92, waist: 72, hips: 100 },
    { label: '8', bust: 96, waist: 76, hips: 104 },
    { label: '10', bust: 100, waist: 80, hips: 108 },
    { label: '12', bust: 104, waist: 84, hips: 112 },
    { label: '14', bust: 110, waist: 92, hips: 117 },
  ],
  ranges: [{ sizes: ['0', '2', '4', '6', '8', '10', '12', '14'] }],
};

/** Oh Polly US, Alpha Dual Sizing (printed in cm only). */
const OH_POLLY_ALPHA: BodyChart = {
  key: 'ohpolly-alpha',
  brand: 'ohpolly',
  name: 'Oh Polly',
  store: 'https://us.ohpolly.com',
  hosts: [],
  sizing: 'womens',
  sourceUrl: 'https://us.ohpolly.com/pages/us-size-guide',
  checkedOn: '2026-12-05',
  unit: 'cm',
  currency: 'USD',
  sizes: [
    { label: 'XXS', bust: [76, 80], waist: [56, 60], hips: [84, 88] },
    { label: 'XS', bust: [80, 84], waist: [60, 64], hips: [88, 92] },
    { label: 'S', bust: 88, waist: 68, hips: 96 },
    { label: 'M', bust: [92, 96], waist: [72, 76], hips: [100, 104] },
    { label: 'L', bust: 100, waist: 80, hips: 108 },
    { label: 'XL', bust: [104, 110], waist: [84, 92], hips: [112, 117] },
    { label: 'XXL', bust: 116, waist: 98, hips: 123 },
  ],
  ranges: [{ sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'] }],
};

/** White Fox, clothing (printed in cm). The waist is the chart's "True waist". */
const WHITE_FOX: BodyChart = {
  key: 'whitefox',
  brand: 'whitefox',
  name: 'White Fox',
  store: 'https://whitefoxboutique.com',
  hosts: ['whitefoxboutique.com', 'www.whitefoxboutique.com'],
  sizing: 'womens',
  sourceUrl: 'https://whitefoxboutique.com/pages/size-guide?category=clothing',
  checkedOn: '2026-12-05',
  unit: 'cm',
  currency: 'USD',
  sizes: [
    { label: '3XS', bust: [72.5, 75.5], waist: [57, 59.5], hips: [82.5, 85.5] },
    { label: 'XXS', bust: [76, 78.5], waist: [60, 62.5], hips: [86, 88.5] },
    { label: 'XS', bust: [79, 83.5], waist: [63, 67.5], hips: [89, 93.5] },
    { label: 'S', bust: [84, 88.5], waist: [68, 72.5], hips: [94, 98.5] },
    { label: 'M', bust: [89, 93.5], waist: [73, 77.5], hips: [99, 103.5] },
    { label: 'L', bust: [94, 98.5], waist: [78, 82.5], hips: [104, 108.5] },
    { label: 'XL', bust: [99, 103.5], waist: [83, 87.5], hips: [109, 113.5] },
    { label: 'XXL', bust: [104, 109], waist: [88, 93], hips: [114, 119] },
  ],
  // The chart goes to XXL, but nothing is sold in it (as Edikted's XXL).
  ranges: [{ sizes: ['3XS', 'XXS', 'XS', 'S', 'M', 'L', 'XL'] }],
};

/**
 * Meshki US (printed in cm). The Dresses, Tops, Bottoms and Activewear tabs print the same numbers.
 * The chart's top size reads "XXXL"; every product names it "3XL", so the label is the products'.
 */
const MESHKI: BodyChart = {
  key: 'meshki',
  brand: 'meshki',
  name: 'Meshki',
  store: 'https://www.meshki.us',
  hosts: ['www.meshki.us', 'meshki.us'],
  sizing: 'womens',
  sourceUrl: 'https://www.meshki.us/pages/size-guide',
  checkedOn: '2026-12-09',
  unit: 'cm',
  currency: 'USD',
  note: 'The chart prints the top size as XXXL; products sell it as 3XL',
  sizes: [
    { label: 'XXS', bust: [81, 83], waist: [61, 63], hips: [91, 93] },
    { label: 'XS', bust: [83.5, 85.5], waist: [63.5, 65.5], hips: [93.5, 95.5] },
    { label: 'S', bust: [86, 88], waist: [66, 68], hips: [96, 98] },
    { label: 'M', bust: [91, 93], waist: [71, 73], hips: [101, 103] },
    { label: 'L', bust: [96, 98], waist: [76, 78], hips: [106, 108] },
    { label: 'XL', bust: [101, 103], waist: [81, 83], hips: [111, 113] },
    { label: 'XXL', bust: [108, 110], waist: [88, 90], hips: [118, 120] },
    { label: '3XL', bust: [115, 117], waist: [95, 97], hips: [125, 127] },
  ],
  ranges: [{ sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'] }],
};

export const BODY_CHARTS: Record<BodyChartKey, BodyChart> = {
  princesspolly: PRINCESS_POLLY,
  'princesspolly-letters': PRINCESS_POLLY_LETTERS,
  edikted: EDIKTED,
  alo: ALO,
  ohpolly: OH_POLLY,
  'ohpolly-alpha': OH_POLLY_ALPHA,
  whitefox: WHITE_FOX,
  meshki: MESHKI,
};

/** A brand's charts, main chart first. */
export const chartsOf = (brand: BrandKey): BodyChart[] => BODY_CHART_KEYS.map((k) => BODY_CHARTS[k]).filter((c) => c.brand === brand);

/** A brand's main chart: the one pasted links are read with, carrying its hosts. */
export const mainChart = (brand: BrandKey): BodyChart => BODY_CHARTS[brand];

/** The chart a host's links are read with (always a main chart), or undefined. */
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

const rangeCm = (v: PrintedValue, toCm: (n: number) => number): readonly [number, number] =>
  typeof v === 'number' ? [toCm(v), toCm(v)] : [toCm(v[0]), toCm(v[1])];

/** The chart's sizes in cm, smallest first, points kept as points. A chart printed in cm passes through as printed. */
export function chartSizesCm(chart: Pick<BodyChart, 'sizes' | 'unit'>): ChartSizeCm[] {
  const toCm = chart.unit === 'cm' ? (n: number) => n : inchesToCm;
  return chart.sizes.map((s) => ({
    label: s.label,
    cm: { bust: rangeCm(s.bust, toCm), waist: rangeCm(s.waist, toCm), hips: rangeCm(s.hips, toCm) },
  }));
}

/** The sizes a piece with this handle is sold in. */
export function soldSizes(chart: Pick<BodyChart, 'ranges'>, handle: string): SizeRange {
  return chart.ranges.find((r) => r.handle === undefined || r.handle.test(handle)) ?? chart.ranges[chart.ranges.length - 1]!;
}
