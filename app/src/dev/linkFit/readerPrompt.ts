/**
 * What a model is asked when it reads a product page (the local model, the backup): the instructions, the JSON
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

/** Where a shop sends a browser it doesn't trust: a challenge or captcha page (Shein's /risk/challenge, PerimeterX). */
const CHALLENGE_PATH = /(^|\/)(risk|challenge|captcha|blocked)(\/|$)/i;
const CHALLENGE_URL = /px-captcha|perimeterx/i;
/** The browser landed on a challenge page: a whole path segment says so (never a product slug like "challenge-tee"). */
function challengeUrl(url: string): boolean {
  try {
    return CHALLENGE_PATH.test(new URL(url).pathname) || CHALLENGE_URL.test(url);
  } catch {
    return false;
  }
}
/** A page with less visible text than this, and no product data, is blank: the shop served the browser nothing. */
export const BLANK_PAGE = 200;

/**
 * The shop refused the browser (status), sent it to a challenge page, showed a short
 * bot wall instead of the page, or a near-blank page with no product data (H&M).
 * hasProductData undefined: not known, so a thin page isn't called blank.
 */
export function looksBlocked(capture: { status: number; title: string; text: string; finalUrl?: string; hasProductData?: boolean }): boolean {
  if (BLOCKED_STATUS.has(capture.status)) return true;
  if (capture.finalUrl && challengeUrl(capture.finalUrl)) return true;
  if (capture.hasProductData === false && capture.text.replace(/\s+/g, ' ').trim().length < BLANK_PAGE) return true;
  return BLOCKED_WORDS.test(`${capture.title}\n${capture.text}`) && capture.text.trim().length < SHORT_PAGE;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The page carried a product: a JSON-LD Product or ProductGroup (anywhere in a @graph), or Shopify's product. */
export function hasProductData(capture: { jsonLd: unknown[]; shopify: unknown | null }): boolean {
  if (isRecord(capture.shopify)) return true;
  const isProduct = (n: unknown): boolean => {
    if (Array.isArray(n)) return n.some(isProduct);
    if (!isRecord(n)) return false;
    const types = [n['@type']].flat();
    return types.includes('Product') || types.includes('ProductGroup') || (n['@graph'] !== undefined && isProduct(n['@graph']));
  };
  return isProduct(capture.jsonLd);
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

const nullable = <S>(schema: S) => ({ anyOf: [schema, { type: 'null' }] as const });
const object = <P extends Record<string, unknown>>(properties: P) => ({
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

/**
 * The JSON schema the model fills in. Only the chart may be null: every other
 * "don't know" is "unknown", "" or [], and the chart is a flat list of cells, not
 * rows with a nullable slot per measurement (that many unions made the API refuse
 * the schema: "The compiled grammar is too large"). normaliseRead turns it into a ReaderOutput.
 */
export const READER_SCHEMA = object({
  found: { type: 'string', enum: ['product', 'not-a-product', 'blocked'] },
  brand: str,
  name: str,
  isTop: { type: 'boolean', description: 'A top worn on the upper body: tee, shirt, polo, blouse, knit, hoodie.' },
  garmentType: { type: 'string', enum: [...GARMENT_TYPES, 'unknown'] },
  sleeve: { type: 'string', enum: ['short', 'long', 'none', 'unknown'] },
  neckline: { type: 'string', enum: [...NECKLINES, 'unknown'] },
  colours: { type: 'array', items: object({ name: str, photoUrls: { type: 'array', items: str } }) },
  photos: {
    type: 'array',
    items: object({
      url: str,
      shows: { type: 'string', enum: ['shirt-alone', 'worn', 'other'] },
      view: { type: 'string', enum: ['front', 'back', 'other'] },
      colour: { type: 'string', description: 'The colour name, or "" when the page does not say.' },
    }),
  },
  sizesSold: { type: 'array', items: str },
  fitWords: { type: 'array', items: SOURCED },
  chart: nullable(chartSchema()),
});

/** The chart: a flat list of cells (maxItems caps it, for a model that repeats itself). */
function chartSchema(maxCells?: number) {
  return object({
    kind: { type: 'string', enum: ['garment', 'body'] },
    unit: { type: 'string', enum: ['cm', 'in'] },
    girth: { type: 'string', enum: ['flat', 'circumference', 'unknown'] },
    lengthFrom: { type: 'string', enum: ['hps', 'center_back', 'unknown'] },
    sleeveFrom: { type: 'string', enum: ['shoulder_to_cuff', 'center_back_to_cuff', 'top_of_sleeve', 'unknown'] },
    cells: {
      type: 'array',
      description: 'One entry per number in the chart: its size, which measurement, and where it came from.',
      items: object({ size: str, measurement: { type: 'string', enum: CHART_KEYS }, ...SOURCED.properties }),
      ...(maxCells ? { maxItems: maxCells } : {}),
    },
  });
}

/** A chart of 20 sizes × 8 measurements at most. */
const MAX_SIZES = 20;
const MAX_CELLS = MAX_SIZES * 8;

/**
 * The local model's (Ollama's) shape: only what code can't read, every list capped.
 * Photos, colours and fit words come from code (Shopify, JSON-LD, the description):
 * asked for photos, a 7B model repeated one entry until it ran out of room (25 minutes).
 */
export const LOCAL_READER_SCHEMA = object({
  found: READER_SCHEMA.properties.found,
  brand: str,
  name: str,
  isTop: READER_SCHEMA.properties.isTop,
  garmentType: READER_SCHEMA.properties.garmentType,
  sleeve: READER_SCHEMA.properties.sleeve,
  neckline: READER_SCHEMA.properties.neckline,
  sizesSold: { type: 'array', items: str, maxItems: MAX_SIZES },
  chart: nullable(chartSchema(MAX_CELLS)),
});

export function readerInstructions(): string {
  return `You read one shop's product page for a clothing size app. You get the page's text, its size guide's text if one opened, and screenshots of both. Fill in the schema.

Rules:
- found: "blocked" if the page is a bot check, captcha or access-denied wall; "not-a-product" if it isn't one product's page; else "product".
- Copy every number as printed in "raw", and in "source" quote the exact snippet of page text it came from, word for word, including the size label or column name next to it, so a program can find that snippet in the page text. If the number is only in a screenshot (a size chart drawn as an image), set from: "image" and quote the words you read there.
- You must never invent a number, never convert units, never work a number out from other numbers. chart.cells holds one entry per number printed in the chart (its size, which measurement, raw, source, from); leave out a measurement a size doesn't have. If there is no size chart, chart is null.
- chart.kind: "garment" only if the numbers describe the garment itself (words like "garment measurements", "product measurements", "laid flat", "body length", "pit to pit"); a chart of the wearer's bust / chest / waist / hips to pick a size is "body". If unsure, "body".
- chart.girth: "flat" for half-widths ("pit to pit", "width", "laid flat", "chest width", "1/2 chest"); "circumference" for measurements "around" and for every body chart; "unknown" if the page doesn't say.
- chart.unit: the chart's unit as printed. If the page shows both, use the one the numbers you copied are in.
- chart.lengthFrom: "hps" (high point of shoulder / from the shoulder by the collar), "center_back" (centre back neck, or a length labelled "back" / "back length"), else "unknown". chart.sleeveFrom likewise, else "unknown".
- Put "bust" in bust and "chest" in chest. A top's length is "length".
- sizesSold: the size buttons the product is sold in, as labelled; [] if the page doesn't show them.
- garmentType, sleeve, neckline: "unknown" when the page doesn't say. A halter, cami or strapless top: sleeve "none" and that neckline.
- fitWords: the page's own words about the fit ("Relaxed fit", "oversized", "slim"), each with its snippet.
- photos: every product photo URL you can see, with what it shows: "shirt-alone" for the garment by itself (flat lay or ghost mannequin), "worn" on a model; which view; and its colour name when the page says ("" when it doesn't).
- colours: each colour name with its photo URLs.`;
}

/** The instructions for LOCAL_READER_SCHEMA: the same rules, without the photo, colour and fit-word lists. */
export function localReaderInstructions(): string {
  return readerInstructions()
    .split('\n')
    .filter((line) => !/^- (photos|colours|fitWords):/.test(line))
    .join('\n');
}

const pickEnum = <T extends string>(value: unknown, allowed: readonly T[]): T | null =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null;
const arr = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

type Cell = Sourced & { size: string; measurement: string };

/** Chart cells → one row per size, in the order sizes first appear; unknown measurements and empty numbers left out. */
function rowsFromCells(cells: Cell[]): { size: string; values: Record<string, Sourced> }[] {
  const rows = new Map<string, Record<string, Sourced>>();
  for (const { size, measurement, raw, source, from } of cells) {
    if (!(CHART_KEYS as readonly string[]).includes(measurement) || !raw?.trim()) continue;
    if (!rows.has(size)) rows.set(size, {});
    rows.get(size)![measurement] = { raw, source, from };
  }
  return [...rows].filter(([, values]) => Object.keys(values).length).map(([size, values]) => ({ size, values }));
}

/**
 * The model's JSON as a ReaderOutput: chart cells grouped into rows (a missing
 * measurement is absent, not zero), "unknown" / "" / [] as null, unknown enums as
 * null, missing arrays as empty. Numbers aren't checked here; sources.ts does that.
 */
export function normaliseRead(raw: unknown): ReaderOutput {
  const r = (raw ?? {}) as Record<string, unknown>;
  const chart = r.chart as (Omit<NonNullable<ReaderOutput['chart']>, 'rows'> & { cells: unknown }) | null | undefined;
  const sizesSold = arr<string>(r.sizesSold);
  return {
    found: pickEnum(r.found, ['product', 'not-a-product', 'blocked'] as const) ?? 'not-a-product',
    brand: typeof r.brand === 'string' ? r.brand : '',
    name: typeof r.name === 'string' ? r.name : '',
    isTop: r.isTop === true,
    garmentType: typeof r.garmentType === 'string' && isGarmentType(r.garmentType) ? r.garmentType : null,
    sleeve: pickEnum(r.sleeve, ['short', 'long', 'none'] as const),
    neckline: pickEnum<Neckline>(r.neckline, NECKLINES),
    colours: arr(r.colours),
    photos: arr<ReaderOutput['photos'][number]>(r.photos).map((p) => ({ ...p, colour: p.colour || null })),
    sizesSold: sizesSold.length ? sizesSold : null,
    fitWords: arr<Sourced>(r.fitWords),
    chart: chart
      ? {
          kind: chart.kind,
          unit: chart.unit,
          girth: chart.girth,
          lengthFrom: chart.lengthFrom,
          sleeveFrom: chart.sleeveFrom,
          rows: rowsFromCells(arr<Cell>(chart.cells)),
        }
      : null,
  };
}
