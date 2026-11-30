/**
 * The shapes of a product page's read (what Claude returns) and of the same read
 * after every number has been checked against its source (sources.ts).
 */

import type { GarmentType, GirthMethod, LengthDefinition, Neckline, SleeveDefinition } from '@choudo/core/domain/garments/types';

/** A value as the page prints it, with the snippet it was copied from. */
export interface Sourced {
  /** The value as printed, e.g. "19 1/2" or "34–35". */
  raw: string;
  /** The exact snippet of page text (or the image's words) the value was read from. */
  source: string;
  /** Read from the page's text, or from a screenshot (a size chart drawn as an image). */
  from: 'text' | 'image';
}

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
}

export interface ReaderOutput {
  found: 'product' | 'not-a-product' | 'blocked';
  brand: string;
  name: string;
  isTop: boolean;
  garmentType: GarmentType | null;
  sleeve: 'short' | 'long' | null;
  neckline: Neckline | null;
  colours: { name: string; photoUrls: string[] }[];
  photos: { url: string; shows: 'shirt-alone' | 'worn' | 'other'; view: 'front' | 'back' | 'other'; colour: string | null }[];
  sizesSold: string[] | null;
  fitWords: Sourced[];
  chart: null | ReaderChart<Sourced>;
}

export interface CheckedValue {
  value: number;
  /** Set when the page printed a range ("34–35"): value is its midpoint. */
  range: [number, number] | null;
  source: string;
  from: 'text' | 'image';
}

export type DropReason = 'no-source' | 'not-in-page' | 'not-a-number';

export interface CheckedRead extends Omit<ReaderOutput, 'chart'> {
  /** girthInferred: set when the page didn't say flat or around and code read it as flat (why, in words). */
  chart: null | (ReaderChart<CheckedValue> & { girthInferred?: string });
  /** Every value left out, and why. Never guessed back in. */
  dropped: { size: string; key: ChartKey; raw: string; reason: DropReason }[];
}
