/**
 * Every number a reader takes off a product page is checked here, in plain code,
 * before it's used: it must parse as a number and, when it came from the page's
 * text, its quoted snippet must really be in that text and contain it. Anything
 * else is dropped and listed as dropped, never guessed. A value code read from the
 * page's data (from: 'data') has no snippet to find, but still needs a non-empty source.
 * A value the local model read (from an image, or any chart it supplied) is never used.
 */

import { GIRTH_METHOD_LIMITS } from '@choudo/core/domain/garments/verifyRules';
import { CHART_KEYS, type ChartKey, type CheckedRead, type CheckedValue, type DropReason, type ReaderOutput, type Sourced } from './types';

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const FRACTION_CHARS = Object.keys(FRACTIONS).join('');

/** One number: "19", "19.5", "19 1/2", "19½", "½". */
const NUMBER = `(?:\\d+/\\d+|\\d+(?:[.,]\\d+)?(?:\\s*(?:\\d+/\\d+|[${FRACTION_CHARS}]))?|[${FRACTION_CHARS}])`;
const SINGLE = new RegExp(`^(${NUMBER})`);
const RANGE = new RegExp(`^(${NUMBER})\\s*[-–—]\\s*(${NUMBER})`);

/** Every number printed in a text, each read as parseMeasure reads one: "25 ¾" → 25.75, "86 - 90" → 86 and 90. */
export function numbersIn(text: string): number[] {
  return (text.match(new RegExp(NUMBER, 'g')) ?? []).map(numberOf);
}

function numberOf(text: string): number {
  let total = 0;
  let rest = text.trim();
  // A decimal comma ("46,5", European charts) is a decimal point.
  const whole = /^(\d+(?:[.,]\d+)?)(?!\s*\/|\d)/.exec(rest);
  if (whole) {
    total += Number(whole[1]!.replace(',', '.'));
    rest = rest.slice(whole[0].length).trim();
  }
  const slash = /^(\d+)\/(\d+)$/.exec(rest);
  if (slash) total += Number(slash[1]) / Number(slash[2]);
  else if (rest && FRACTIONS[rest] !== undefined) total += FRACTIONS[rest]!;
  return total;
}

/**
 * A printed measurement as a number: fractions read ("19 1/2", "19½"), a range
 * ("34–35", "86 - 90") as its midpoint with the range kept. Units and other words
 * after the number are ignored; null when it doesn't start with a number.
 */
export function parseMeasure(raw: string): { value: number; range: [number, number] | null } | null {
  const text = raw.trim();
  const range = RANGE.exec(text);
  if (range) {
    const lo = numberOf(range[1]!);
    const hi = numberOf(range[2]!);
    // Rounded so 83.8–87.6 reads 85.7, not 85.69999999999999 (two printed decimals at most).
    return { value: Math.round(((lo + hi) / 2) * 100) / 100, range: [lo, hi] };
  }
  const single = SINGLE.exec(text);
  return single ? { value: numberOf(single[1]!), range: null } : null;
}

/** Lower case, every run of whitespace one space. */
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
/** squash, with "20 ½" written "20½" and "34 - 35" written "34-35", so either spelling matches. */
const numeric = (s: string) => squash(s).replace(/(\d)\s+([½¼¾⅓⅔])/g, '$1$2').replace(/\s*([-–—])\s*/g, '$1');

/**
 * The value appears in its snippet as a whole number, not as part of one: "19" is
 * not in "19 1/2", "20" not in "20½", "46" not in "46,5" (but is in "S 46, M 48").
 */
function snippetHasValue(source: string, raw: string): boolean {
  const value = numeric(raw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<!\\d|\\d[.,/])${value}(?![\\d½¼¾⅓⅔]|[.,/]\\d|\\s\\d+/\\d)`).test(numeric(source));
}

type Values<V> = Partial<Record<ChartKey, V>>;

/** One row's values that pass, the rest pushed onto `dropped`. */
function checkValues(
  size: string,
  values: Values<Sourced>,
  page: string,
  byModel: boolean,
  dropped: CheckedRead['dropped'],
): Values<CheckedValue> {
  const kept: Values<CheckedValue> = {};
  for (const key of CHART_KEYS) {
    const v = values[key];
    if (!v) continue;
    const drop = (reason: DropReason) => dropped.push({ size, key, raw: v.raw, reason });
    // Only the local model reads images, and its numbers are never used: listed as dropped, not checked.
    if (byModel || v.from === 'image') {
      drop('read-by-model');
      continue;
    }
    if (!v.source || !v.source.trim()) {
      drop('no-source');
      continue;
    }
    const parsed = parseMeasure(v.raw);
    if (!parsed) {
      drop('not-a-number');
      continue;
    }
    if (v.from === 'text' && (!page.includes(squash(v.source)) || !snippetHasValue(v.source, v.raw))) {
      drop('not-in-page');
      continue;
    }
    kept[key] = { value: parsed.value, range: parsed.range, source: v.source, from: v.from };
  }
  return kept;
}

/** The read with only the values that pass, and the rest listed in `dropped`. */
export function checkSources(read: ReaderOutput, pageText: string): CheckedRead {
  const dropped: CheckedRead['dropped'] = [];
  const page = squash(pageText);
  // Fit words set an estimate's ease, so they're held to the same rule: their snippet must be in the page.
  // Data and image words have no page snippet to find; they still need a source.
  const fitWords = read.fitWords.filter((w) => w.source.trim() !== '' && (w.from !== 'text' || page.includes(squash(w.source))));
  let garmentSample: CheckedRead['garmentSample'] = null;
  if (read.garmentSample) {
    const values = checkValues(read.garmentSample.size, read.garmentSample.values, page, false, dropped);
    if (Object.keys(values).length) garmentSample = { ...read.garmentSample, values };
  }
  const base = { ...read, fitWords, garmentSample };
  if (!read.chart) return { ...base, chart: null, dropped };
  const byModel = read.chart.readBy === 'local-model';
  const rows: { size: string; values: Values<CheckedValue> }[] = [];
  for (const row of read.chart.rows) {
    const values = checkValues(row.size, row.values, page, byModel, dropped);
    if (Object.keys(values).length) rows.push({ size: row.size, values });
  }
  if (!rows.length) return { ...base, chart: null, dropped };
  return { ...base, chart: inferFlatChest({ ...read.chart, rows }), dropped };
}

/** Core's limit: a chest printed as "around" below this many cm is really a flat width. */
const FLAT_BELOW_CM = GIRTH_METHOD_LIMITS.chest.circumferenceMin;

/**
 * A garment chart whose chest doesn't say flat or around ("Chest 18"): when the
 * smallest size's chest (or bust) is under core's smallest circumference, no size of
 * it goes round a body, so it's read as flat and the chart says code decided (a big
 * size can be over: Uniqlo's 3XL chest is 71.5 cm flat). A body chart always measures
 * round the body. Anything else stays as the page said.
 */
function inferFlatChest(chart: NonNullable<CheckedRead['chart']>): NonNullable<CheckedRead['chart']> {
  if (chart.kind === 'body') {
    return chart.girth === 'circumference' ? chart : { ...chart, girth: 'circumference', girthInferred: 'a body chart measures round the body' };
  }
  if (chart.girth !== 'unknown') return chart;
  const toCm = chart.unit === 'in' ? 2.54 : 1;
  const chests = chart.rows.map((row) => row.values.chest ?? row.values.bust).filter((v) => v !== undefined);
  if (!chests.length || Math.min(...chests.map((v) => v.value)) * toCm >= FLAT_BELOW_CM) return chart;
  return { ...chart, girth: 'flat', girthInferred: `the page doesn't say; the smallest size's chest is under ${FLAT_BELOW_CM} cm, too small to go round anyone` };
}
