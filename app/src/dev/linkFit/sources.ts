/**
 * Every number Claude reads off a product page is checked here, in plain code,
 * before it's used: it must parse as a number and, when it came from the page's
 * text, its quoted snippet must really be in that text and contain it. Anything
 * else is dropped and listed as dropped, never guessed.
 */

import { CHART_KEYS, type ChartKey, type CheckedRead, type CheckedValue, type ReaderOutput } from './types';

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const FRACTION_CHARS = Object.keys(FRACTIONS).join('');

/** One number: "19", "19.5", "19 1/2", "19½", "½". */
const NUMBER = `(?:\\d+/\\d+|\\d+(?:\\.\\d+)?(?:\\s*(?:\\d+/\\d+|[${FRACTION_CHARS}]))?|[${FRACTION_CHARS}])`;
const SINGLE = new RegExp(`^(${NUMBER})`);
const RANGE = new RegExp(`^(${NUMBER})\\s*[-–—]\\s*(${NUMBER})`);

function numberOf(text: string): number {
  let total = 0;
  let rest = text.trim();
  const whole = /^(\d+(?:\.\d+)?)(?!\s*\/|\d)/.exec(rest);
  if (whole) {
    total += Number(whole[1]);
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
    return { value: (lo + hi) / 2, range: [lo, hi] };
  }
  const single = SINGLE.exec(text);
  return single ? { value: numberOf(single[1]!), range: null } : null;
}

/** Lower case, every run of whitespace one space. */
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
/** Lower case, no whitespace at all ("20 ½" and "20½" match). */
const tight = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** The read with only the values that pass, and the rest listed in `dropped`. */
export function checkSources(read: ReaderOutput, pageText: string): CheckedRead {
  const dropped: CheckedRead['dropped'] = [];
  if (!read.chart) return { ...read, chart: null, dropped };
  const page = squash(pageText);
  const rows: { size: string; values: Partial<Record<ChartKey, CheckedValue>> }[] = [];
  for (const row of read.chart.rows) {
    const values: Partial<Record<ChartKey, CheckedValue>> = {};
    for (const key of CHART_KEYS) {
      const v = row.values[key];
      if (!v) continue;
      const drop = (reason: CheckedRead['dropped'][number]['reason']) => dropped.push({ size: row.size, key, raw: v.raw, reason });
      if (!v.source || !v.source.trim()) {
        drop('no-source');
        continue;
      }
      const parsed = parseMeasure(v.raw);
      if (!parsed) {
        drop('not-a-number');
        continue;
      }
      if (v.from === 'text' && (!page.includes(squash(v.source)) || !tight(v.source).includes(tight(v.raw)))) {
        drop('not-in-page');
        continue;
      }
      values[key] = { value: parsed.value, range: parsed.range, source: v.source, from: v.from };
    }
    if (Object.keys(values).length) rows.push({ size: row.size, values });
  }
  return { ...read, chart: { ...read.chart, rows }, dropped };
}
