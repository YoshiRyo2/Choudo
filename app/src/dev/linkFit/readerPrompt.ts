/**
 * What Claude is asked when it reads a product page: the instructions, the JSON
 * schema its answer must match (structured outputs), and the plain-code checks
 * around it (a blocked page is never sent; a read is tidied before it's checked).
 */

import { GARMENT_TYPES, isGarmentType } from '@choudo/core/domain/garments';
import { NECKLINES, type Neckline } from '@choudo/core/domain/garments/types';
import { CHART_KEYS, type ReaderOutput, type Sourced } from './types';

const BLOCKED_STATUS = new Set([403, 429, 503]);
const BLOCKED_WORDS = /access denied|are you a robot|verify you are human|captcha|pardon our interruption/i;
/** A real product page says more than this; a bot wall says less. */
const SHORT_PAGE = 500;

/** The shop refused the browser (status), or showed a short bot wall instead of the page. */
export function looksBlocked(capture: { status: number; title: string; text: string }): boolean {
  if (BLOCKED_STATUS.has(capture.status)) return true;
  return BLOCKED_WORDS.test(`${capture.title}\n${capture.text}`) && capture.text.trim().length < SHORT_PAGE;
}

/** A navigation error that means the shop dropped or refused the browser (Akamai-style), not a broken link. */
export function blockedError(message: string): boolean {
  return /ERR_HTTP2_PROTOCOL_ERROR|ERR_CONNECTION_(RESET|REFUSED|CLOSED)|ERR_EMPTY_RESPONSE|ERR_BLOCKED_BY_RESPONSE/i.test(message);
}

/** The shop as its host ("uniqlo.com"), for messages written before the page is read. */
export function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'this shop';
  }
}

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: 'null' }] });
const object = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const str = { type: 'string' };
const SOURCED = object({
  raw: { type: 'string', description: 'The value exactly as printed, e.g. "19 1/2" or "34-35".' },
  source: { type: 'string', description: 'The exact snippet of page text it was copied from (or the words in the image).' },
  from: { type: 'string', enum: ['text', 'image'] },
});

/** The JSON schema of ReaderOutput (every field required; absent = null). */
export const READER_SCHEMA = object({
  found: { type: 'string', enum: ['product', 'not-a-product', 'blocked'] },
  brand: str,
  name: str,
  isTop: { type: 'boolean', description: 'A top worn on the upper body: tee, shirt, polo, blouse, knit, hoodie.' },
  garmentType: nullable({ type: 'string', enum: GARMENT_TYPES }),
  sleeve: nullable({ type: 'string', enum: ['short', 'long'] }),
  neckline: nullable({ type: 'string', enum: NECKLINES }),
  colours: { type: 'array', items: object({ name: str, photoUrls: { type: 'array', items: str } }) },
  photos: {
    type: 'array',
    items: object({
      url: str,
      shows: { type: 'string', enum: ['shirt-alone', 'worn', 'other'] },
      view: { type: 'string', enum: ['front', 'back', 'other'] },
      colour: nullable(str),
    }),
  },
  sizesSold: nullable({ type: 'array', items: str }),
  fitWords: { type: 'array', items: SOURCED },
  chart: nullable(
    object({
      kind: { type: 'string', enum: ['garment', 'body'] },
      unit: { type: 'string', enum: ['cm', 'in'] },
      girth: { type: 'string', enum: ['flat', 'circumference', 'unknown'] },
      lengthFrom: { type: 'string', enum: ['hps', 'center_back', 'unknown'] },
      sleeveFrom: { type: 'string', enum: ['shoulder_to_cuff', 'center_back_to_cuff', 'top_of_sleeve', 'unknown'] },
      rows: {
        type: 'array',
        items: object({
          size: str,
          values: object(Object.fromEntries(CHART_KEYS.map((k) => [k, nullable(SOURCED)]))),
        }),
      },
    }),
  ),
});

export function readerInstructions(): string {
  return `You read one shop's product page for a clothing size app. You get the page's text, its size guide's text if one opened, and screenshots of both. Fill in the schema.

Rules:
- found: "blocked" if the page is a bot check, captcha or access-denied wall; "not-a-product" if it isn't one product's page; else "product".
- Copy every number as printed in "raw", and in "source" quote the exact snippet of page text it came from, word for word, including the size label or column name next to it, so a program can find that snippet in the page text. If the number is only in a screenshot (a size chart drawn as an image), set from: "image" and quote the words you read there.
- You must never invent a number, never convert units, never work a number out from other numbers. If a size has no value for a measurement, use null. If there is no size chart, chart is null.
- chart.kind: "garment" only if the numbers describe the garment itself (words like "garment measurements", "product measurements", "laid flat", "body length", "pit to pit"); a chart of the wearer's bust / chest / waist / hips to pick a size is "body". If unsure, "body".
- chart.girth: "flat" for half-widths ("pit to pit", "width", "laid flat", "chest width", "1/2 chest"); "circumference" for measurements "around" and for every body chart; "unknown" if the page doesn't say.
- chart.unit: the chart's unit as printed. If the page shows both, use the one the numbers you copied are in.
- chart.lengthFrom: "hps" (high point of shoulder / from the shoulder by the collar), "center_back" (centre back neck), else "unknown". chart.sleeveFrom likewise, else "unknown".
- Put "bust" in bust and "chest" in chest. A top's length is "length".
- sizesSold: the size buttons the product is sold in, as labelled; null if the page doesn't show them.
- fitWords: the page's own words about the fit ("Relaxed fit", "oversized", "slim"), each with its snippet.
- photos: every product photo URL you can see, with what it shows: "shirt-alone" for the garment by itself (flat lay or ghost mannequin), "worn" on a model; which view; and its colour name when the page says.
- colours: each colour name with its photo URLs.`;
}

const pickEnum = <T extends string>(value: unknown, allowed: readonly T[]): T | null =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null;
const arr = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/**
 * The model's JSON as a ReaderOutput: null chart values left out (absent, not
 * zero), unknown enums as null, missing arrays as empty. Numbers aren't checked
 * here; sources.ts does that.
 */
export function normaliseRead(raw: unknown): ReaderOutput {
  const r = (raw ?? {}) as Record<string, unknown>;
  const chart = r.chart as (Omit<NonNullable<ReaderOutput['chart']>, 'rows'> & { rows: unknown }) | null | undefined;
  return {
    found: pickEnum(r.found, ['product', 'not-a-product', 'blocked'] as const) ?? 'not-a-product',
    brand: typeof r.brand === 'string' ? r.brand : '',
    name: typeof r.name === 'string' ? r.name : '',
    isTop: r.isTop === true,
    garmentType: typeof r.garmentType === 'string' && isGarmentType(r.garmentType) ? r.garmentType : null,
    sleeve: pickEnum(r.sleeve, ['short', 'long'] as const),
    neckline: pickEnum<Neckline>(r.neckline, NECKLINES),
    colours: arr(r.colours),
    photos: arr(r.photos),
    sizesSold: Array.isArray(r.sizesSold) ? (r.sizesSold as string[]) : null,
    fitWords: arr<Sourced>(r.fitWords),
    chart: chart
      ? {
          ...chart,
          rows: arr<{ size: string; values: Record<string, Sourced | null> }>(chart.rows).map((row) => ({
            size: row.size,
            values: Object.fromEntries(Object.entries(row.values ?? {}).filter(([k, v]) => v && (CHART_KEYS as readonly string[]).includes(k))),
          })),
        }
      : null,
  };
}
