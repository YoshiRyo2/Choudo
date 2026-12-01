/**
 * A checked read as a seed garment: a garment chart copied as printed (tier D,
 * core converts units and flat widths once), or a body chart turned into an
 * estimate (tier F): bust + the fit's ease, length and sleeve from the photo's
 * proportions. Tops only.
 */

import { fitRules } from '@choudo/core/domain/fit';
import { categorySpec, isGarmentType } from '@choudo/core/domain/garments';
import { isSleevelessNeckline, type GarmentType, type MeasuredValue, type MeasurementKey, type SeedGarment, type SeedSize } from '@choudo/core/domain/garments/types';
import { colorHex, FETCHED_COLOR } from '@choudo/core/domain/links';
import { inToCm } from '@choudo/core/domain/units';
import { fitIntentFromWords, type PhotoRatios } from './proportions';
import type { ChartKey, CheckedRead, CheckedValue } from './types';

export interface GarmentContext {
  url: string;
  /** ISO date the page was read. */
  capturedOn: string;
  colourName: string | null;
}

export const TOPS_ONLY = 'Tops only in this test.';

/** FNV-1a, 32 bits, as 8 hex characters: a stable id for a link. */
function hash8(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export const linkFitId = (url: string) => `linkfit-${hash8(url)}`;

/** A size label to match on: case and a region before it aside ("US 0" is the chart's "0"). */
const label = (s: string) => s.trim().toUpperCase().replace(/^(US|UK|EU|AU)\s+/, '');

/**
 * The chart's rows, only the sizes sold when the page says which, in chart order.
 * When no size sold matches a chart label ("Small" vs "S", letters vs numbers), every
 * chart size: drawing nothing would hide the chart (soldSizesMatch tells the page).
 */
function soldRows<T extends { size: string }>(rows: T[], sizesSold: string[] | null): T[] {
  if (!sizesSold?.length) return rows;
  const sold = new Set(sizesSold.map(label));
  const kept = rows.filter((r) => sold.has(label(r.size)));
  return kept.length ? kept : rows;
}

/** False when the page lists sizes sold and none of them is a chart label. */
export function soldSizesMatch(read: CheckedRead): boolean {
  if (!read.sizesSold?.length || !read.chart) return true;
  const sold = new Set(read.sizesSold.map(label));
  return read.chart.rows.some((r) => sold.has(label(r.size)));
}

function garmentType(read: CheckedRead): GarmentType {
  if (read.garmentType && isGarmentType(read.garmentType)) return read.garmentType;
  return read.sleeve === 'long' ? 'long-sleeve-tee' : 'tee';
}

/**
 * The sleeve and neckline as drawn. A tee-like top is sleeveless when the read says
 * sleeve "none", or gives a sleeveless neckline and no sleeve (sleeve "none" alone is
 * drawn as a cami); it is then a tee. A short or long sleeve the read names wins over a
 * sleeveless neckline, which is then dropped. Otherwise short unless the type says long.
 */
function cutOf(read: CheckedRead, type: GarmentType): Pick<SeedGarment, 'type' | 'sleeve' | 'neckline'> {
  const { template } = categorySpec({ type });
  if (template === 'tee' && (read.sleeve === 'none' || (read.sleeve === null && isSleevelessNeckline(read.neckline ?? undefined)))) {
    return { type: 'tee', sleeve: 'none', neckline: isSleevelessNeckline(read.neckline ?? undefined) ? read.neckline! : 'cami' };
  }
  const sleeve = read.sleeve === 'short' || read.sleeve === 'long' ? read.sleeve : type === 'long-sleeve-tee' ? 'long' : 'short';
  const neckline = read.neckline && !isSleevelessNeckline(read.neckline) && (template === 'tee' || template === 'shirt') ? read.neckline : null;
  return { type, sleeve, ...(neckline ? { neckline } : {}) };
}

/** Everything both kinds share, or the reason it isn't a top. */
function base(read: CheckedRead, ctx: GarmentContext): Omit<SeedGarment, 'chart' | 'sizes' | 'source'> | { error: string } {
  const type = garmentType(read);
  if (!read.isTop || categorySpec({ type }).category !== 'top') return { error: TOPS_ONLY };
  const cut = cutOf(read, type);
  return {
    id: linkFitId(ctx.url),
    brand: read.brand,
    name: read.name,
    category: 'top',
    sizing: 'unisex',
    color: ctx.colourName ? colorHex(ctx.colourName) : FETCHED_COLOR,
    ...cut,
    stretch: 'none',
    stretchAssumed: true,
    fitIntent: fitIntentFromWords(read.fitWords.map((w) => w.raw)),
  };
}

/** Which chart keys go to which seed measurement on a top (bust is the chest). */
const GARMENT_KEYS: [MeasurementKey, ChartKey[]][] = [
  ['chest', ['chest', 'bust']],
  ['length', ['length']],
  ['sleeve', ['sleeve']],
  ['shoulder', ['shoulder']],
];

const pick = (values: Partial<Record<ChartKey, CheckedValue>>, keys: ChartKey[]) =>
  keys.map((k) => values[k]).find((x) => x !== undefined);

/** A garment chart, as printed: tier D. */
export function garmentSeed(read: CheckedRead, ctx: GarmentContext): SeedGarment | { error: string } {
  const common = base(read, ctx);
  if ('error' in common) return common;
  const chart = read.chart;
  if (!chart || chart.kind !== 'garment') return { error: 'No garment measurements on this page.' };
  const sizes: SeedSize[] = [];
  for (const row of soldRows(chart.rows, read.sizesSold)) {
    const measurements: SeedSize['measurements'] = {};
    for (const [key, from] of GARMENT_KEYS) {
      const value = pick(row.values, from);
      if (!value) continue;
      measurements[key] = value.range
        ? ({ value: value.value, origin: 'chart', how: `midpoint of ${value.range[0]}–${value.range[1]}` } satisfies MeasuredValue)
        : value.value;
    }
    // Core needs a top's chest and length in every size; a size without them can't be drawn.
    if (measurements.chest !== undefined && measurements.length !== undefined) sizes.push({ label: row.size, measurements });
  }
  if (!sizes.length) return { error: 'No size has both a chest and a length.' };
  return {
    ...common,
    chart: {
      unit: chart.unit,
      girth: chart.girth,
      definitions: { length: chart.lengthFrom, ...(chart.sleeveFrom !== 'unknown' ? { sleeve: chart.sleeveFrom } : {}) },
    },
    sizes,
    source: {
      placeholder: false,
      tier: 'D',
      url: ctx.url,
      capturedOn: ctx.capturedOn,
      notes: `Garment measurements read from ${read.brand}'s page (link-fit test).`,
    },
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** A body chart turned into garment numbers: tier F, every value marked estimated. */
export function estimatedSeed(read: CheckedRead, ratios: PhotoRatios, ctx: GarmentContext): SeedGarment | { error: string } {
  const common = base(read, ctx);
  if ('error' in common) return common;
  const chart = read.chart;
  if (!chart || chart.kind !== 'body') return { error: 'No body chart on this page.' };
  const ease = fitRules.INTENT_EASE[common.fitIntent].easeCm;
  const toCm = (n: number) => (chart.unit === 'in' ? inToCm(n) : n);
  const sizes: SeedSize[] = [];
  for (const row of soldRows(chart.rows, read.sizesSold)) {
    const bust = pick(row.values, ['bust', 'chest']);
    if (!bust) continue;
    const printed = bust.range ? `midpoint of ${bust.range[0]}–${bust.range[1]} ${chart.unit}` : `${bust.value} ${chart.unit}`;
    const chest = toCm(bust.value) + ease;
    const measurements: SeedSize['measurements'] = {
      chest: { value: round1(chest), origin: 'estimated', how: `body bust ${printed} + ${ease} cm ${common.fitIntent} ease` },
      length: { value: round1((chest / 2) * ratios.lengthToChestFlat), origin: 'estimated', how: `chest flat × ${ratios.lengthToChestFlat.toFixed(2)} (photo's proportions)` },
    };
    if (ratios.sleeveToChestFlat !== null && common.sleeve === 'long') {
      measurements.sleeve = { value: round1((chest / 2) * ratios.sleeveToChestFlat), origin: 'estimated', how: `chest flat × ${ratios.sleeveToChestFlat.toFixed(2)} (photo's proportions)` };
    }
    sizes.push({ label: row.size, measurements });
  }
  if (!sizes.length) return { error: 'No size has a bust in the body chart.' };
  return {
    ...common,
    chart: { unit: 'cm', girth: 'circumference', definitions: { length: 'hps', sleeve: 'shoulder_to_cuff' } },
    sizes,
    source: {
      placeholder: false,
      tier: 'F',
      url: ctx.url,
      capturedOn: ctx.capturedOn,
      notes: `Estimated from ${read.brand}'s body chart and the photo's proportions (link-fit test).`,
    },
  };
}
