/**
 * The shapes of a product page's read (what the readers return) and of the same read
 * after every number has been checked against its source (sources.ts).
 */

import type { GarmentType, GirthMethod, LengthDefinition, Neckline, Sleeve, SleeveDefinition } from '@choudo/core/domain/garments/types';

/** A value as the page prints it, with the snippet it was copied from. */
export interface Sourced {
  /** The value as printed, e.g. "19 1/2" or "34–35". */
  raw: string;
  /** The exact snippet of page text (or the image's words) the value was read from; for data, where it came from. */
  source: string;
  /**
   * Read from the page's text, from a screenshot (a size chart drawn as an image), or
   * by code from the page's data (a table, JSON-LD, Shopify's JSON, a brand's JSON).
   */
  from: SourceKind;
}

export type SourceKind = 'text' | 'image' | 'data';

/** Who read a page: code (tables, JSON), Choudo's own brand readers, the local model, or Claude before the free reader. */
export type ReadBy = 'code' | 'uniqlo' | 'zara' | 'local-model' | 'claude-saved';
export const READ_BY: readonly ReadBy[] = ['code', 'uniqlo', 'zara', 'local-model', 'claude-saved'];

export type ChartKey = 'chest' | 'waist' | 'hips' | 'length' | 'sleeve' | 'shoulder' | 'bust';
export const CHART_KEYS: readonly ChartKey[] = ['chest', 'bust', 'waist', 'hips', 'length', 'sleeve', 'shoulder'];

export interface ReaderChart<V> {
  /** garment: the numbers describe the garment; body: the body each size is cut for. */
  kind: 'garment' | 'body';
  unit: 'cm' | 'in';
  girth: GirthMethod;
  lengthFrom: LengthDefinition;
  sleeveFrom: SleeveDefinition | 'unknown';
  rows: { size: string; values: Partial<Record<ChartKey, V>> }[];
  /** Who supplied this chart, when the read was merged from several readers. */
  readBy?: ReadBy;
}

/**
 * One size's garment measurements, printed on a page whose chart (if any) is a body
 * chart: "Measurements taken from size Small: Chest 26", Length 17.5"".
 * lengthFrom 'hps': the page says length starts at the highest point of the shoulder.
 */
export interface GarmentSample<V> {
  size: string;
  unit: 'cm' | 'in';
  lengthFrom?: 'hps';
  values: Partial<Record<ChartKey, V>>;
}

export interface ReaderOutput {
  found: 'product' | 'not-a-product' | 'blocked';
  brand: string;
  name: string;
  isTop: boolean;
  garmentType: GarmentType | null;
  /** none: sleeveless (a halter, cami or strapless top). */
  sleeve: Sleeve | null;
  neckline: Neckline | null;
  colours: { name: string; photoUrls: string[] }[];
  photos: { url: string; shows: 'shirt-alone' | 'worn' | 'other'; view: 'front' | 'back' | 'other'; colour: string | null }[];
  sizesSold: string[] | null;
  fitWords: Sourced[];
  chart: null | ReaderChart<Sourced>;
  /** One size's garment measurements, kept beside a chart (or made the chart when there's none). */
  garmentSample?: GarmentSample<Sourced> | null;
  /** Who read the page (the chart may say otherwise). */
  readBy?: ReadBy;
}

export interface CheckedValue {
  value: number;
  /** Set when the page printed a range ("34–35"): value is its midpoint. */
  range: [number, number] | null;
  source: string;
  from: SourceKind;
}

/** read-by-model: the local model read it (an image, or its own chart); its numbers are never used. */
export type DropReason = 'no-source' | 'not-in-page' | 'not-a-number' | 'read-by-model';

export interface CheckedRead extends Omit<ReaderOutput, 'chart' | 'garmentSample'> {
  /** The sample's values checked like the chart's; null when none passed. */
  garmentSample?: GarmentSample<CheckedValue> | null;
  /** girthInferred: set when the page didn't say flat or around and code read it as flat (why, in words). */
  chart: null | (ReaderChart<CheckedValue> & { girthInferred?: string });
  /** Every value left out, and why. Never guessed back in. */
  dropped: { size: string; key: ChartKey; raw: string; reason: DropReason }[];
}
