/**
 * Size charts read from a page's tables, in plain code: sizes as rows or as
 * columns, one unit only (cm when both are printed, or the same table twice in
 * inches and cm), never a guessed unit. Every
 * value is copied as printed, with a source naming its table, size and header.
 */

import type { LengthDefinition, SleeveDefinition } from '@choudo/core/domain/garments/types';
import type { ChartKey, ReaderChart, Sourced } from './types';

export interface PageTable {
  /** Each row's cells as shown (a spanned cell repeated in every column it covers). */
  cells: string[][];
  /** The nearest heading or caption and the text around the table, at most 300 characters. */
  context: string;
  where: 'page' | 'size-guide';
}

export type TableSkip = { where: PageTable['where']; reason: 'not-a-size-chart' | 'unit unknown' | 'no measurements' };

const SIZE_LABEL = /^(US |UK |EU |AU )?(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL|OS|ONE SIZE|\d{1,2}(\/\d{1,2})?)$/i;
const tidy = (cell: string) => cell.replace(/\s+/g, ' ').trim();
/** A size label as a chart prints it: XS–3XL, One Size, 2–16, "0/2". */
export const isSize = (cell: string) => SIZE_LABEL.test(tidy(cell));

/** Measurement words → chart key, first match wins (a sleeve's length is a sleeve, a shoulder's width a shoulder). */
const KEY_WORDS: [RegExp, ChartKey | null][] = [
  // Parts of a garment the chart has no key for, so "hem width" never reads as the chest.
  [/hem|opening|cuff|neck|collar|armhole|bicep|inseam|rise|thigh/i, null],
  [/bust/i, 'bust'],
  [/sleeve/i, 'sleeve'],
  [/shoulder/i, 'shoulder'],
  [/waist/i, 'waist'],
  [/hip/i, 'hips'],
  [/chest|pit to pit|p2p|armpit to armpit|body width|width/i, 'chest'],
  [/length/i, 'length'],
];

/** The chart key a header or a description's label names, or null. */
export function keyOf(header: string): ChartKey | null {
  return KEY_WORDS.find(([words]) => words.test(header))?.[1] ?? null;
}

const CM = /\bcm\b|centimet/i;
/** Short headers may say "in"; the text around a table only counts "inch", "(in)" or a ". */
const IN_HEADER = /\(in\.?\)|\bin\b|inch|"|″/i;
const IN_CONTEXT = /\(in\.?\)|inch|"|″/i;
const unitOfHeader = (h: string): 'cm' | 'in' | null => (CM.test(h) ? 'cm' : IN_HEADER.test(h) ? 'in' : null);
/** The text around a table: one unit, or "both" (a "CM IN" toggle names both whichever is showing). */
function unitOfContext(t: string): 'cm' | 'in' | 'both' | null {
  const cm = CM.test(t);
  const inch = IN_CONTEXT.test(t) || /\bcm\s*(\/|\|)?\s*in\b|\bin\s*(\/|\|)?\s*cm\b/i.test(t);
  return cm && inch ? 'both' : cm ? 'cm' : inch ? 'in' : null;
}
/** Printed fractions ("22 ¾", "15 1/2") are inches: a cm chart never uses them. */
const FRACTION = /\d\s*[½¼¾⅓⅔]|[½¼¾]|\d\s+\d\/\d/;
/** Every printed value ends in the same unit ("56 cm", "22"") — the table says it, cell by cell. */
function unitOfValues(values: string[]): 'cm' | 'in' | null {
  if (!values.length) return null;
  if (values.every((v) => /\d\s*cm$/i.test(v))) return 'cm';
  if (values.every((v) => /\d\s*("|″|in\.?|inch(es)?)$/i.test(v))) return 'in';
  return null;
}

const BODY = /body measurements|to fit|fits bust|your measurements|body size/i;
/** Words that say the numbers are the garment's own; they win over a "Body Size" tab label nearby. */
const GARMENT = /actual measurements|garment measurements|measurements of the (product|garment|item)|laid flat|flat measurements/i;
const FLAT_HEADER = /pit to pit|p2p|width|laid flat|flat|across|1\/2/i;
const FLAT_CONTEXT = /pit to pit|p2p|laid flat|flat|across|1\/2/i;
const AROUND = /around|circumference/i;

function lengthFrom(header: string): LengthDefinition {
  if (/back|\bcb\b/i.test(header)) return 'center_back';
  if (/hps|high point|from shoulder/i.test(header)) return 'hps';
  return 'unknown';
}

function sleeveFrom(header: string): SleeveDefinition | 'unknown' {
  if (/cent(er|re) back|\bcb\b/i.test(header)) return 'center_back_to_cuff';
  if (/shoulder/i.test(header)) return 'shoulder_to_cuff';
  return 'unknown';
}

const transpose = (cells: string[][]) => {
  const width = Math.max(0, ...cells.map((r) => r.length));
  return Array.from({ length: width }, (_, j) => cells.map((r) => r[j] ?? ''));
};

/** Sizes down the first column: the header rows above the first size, a column's header their cells joined. */
function asRows(cells: string[][]) {
  const first = cells.findIndex((r) => isSize(r[0] ?? ''));
  if (first < 1) return null;
  const sizeRows = cells.slice(first).filter((r) => isSize(r[0] ?? ''));
  if (sizeRows.length < 2) return null;
  const headerRows = cells.slice(0, first);
  const width = Math.max(...cells.map((r) => r.length));
  const headers = Array.from({ length: width }, (_, j) =>
    tidy([...new Set(headerRows.map((r) => tidy(r[j] ?? '')).filter(Boolean))].join(' ')),
  );
  return { headers, sizeRows };
}

const numbersIn = (cell: string) => (cell.match(/\d+(\.\d+)?/g) ?? []).map(Number);
const CM_PER_IN = 2.54;

/**
 * Units for tables printed twice, once in inches and once in cm (an "in / cm" toggle,
 * Edikted's chart): two tables with the same header row and size column whose every
 * number is 2.54 times the other's. The larger is cm, the smaller inches. Index → unit.
 */
export function twinUnits(tables: PageTable[]): Map<number, 'cm' | 'in'> {
  const units = new Map<number, 'cm' | 'in'>();
  const shape = (t: PageTable) => JSON.stringify([t.cells[0]?.map(tidy), t.cells.map((r) => tidy(r[0] ?? ''))]);
  for (let i = 0; i < tables.length; i++) {
    for (let j = i + 1; j < tables.length; j++) {
      const [a, b] = [tables[i]!, tables[j]!];
      if (shape(a) !== shape(b)) continue;
      const pairs: [number, number][] = [];
      let sameCount = true;
      // Measurements only: the header row and the size column are equal in both, so they'd fail the ratio.
      a.cells.forEach((row, r) =>
        row.forEach((cell, c) => {
          if (r === 0 || c === 0) return;
          const [x, y] = [numbersIn(cell), numbersIn(b.cells[r]?.[c] ?? '')];
          if (x.length !== y.length) sameCount = false;
          x.forEach((n, k) => pairs.push([n, y[k]!]));
        }),
      );
      const measured = pairs.filter(([x, y]) => x > 0 && y > 0);
      if (!sameCount || measured.length < 4) continue;
      const near = (ratio: number) => measured.every(([x, y]) => Math.abs(y / x - ratio) <= 0.1);
      if (near(CM_PER_IN)) units.set(i, 'in').set(j, 'cm');
      else if (near(1 / CM_PER_IN)) units.set(i, 'cm').set(j, 'in');
    }
  }
  return units;
}

/** One table as a size chart, or why it isn't one; `twinUnit` is the unit twinUnits found for it. */
export function chartFromTable(t: PageTable, twinUnit?: 'cm' | 'in'): { chart: ReaderChart<Sourced> } | { skip: TableSkip } {
  const skip = (reason: TableSkip['reason']) => ({ skip: { where: t.where, reason } });
  const byRows = asRows(t.cells);
  const byColumns = asRows(transpose(t.cells));
  const layout = [byRows, byColumns].filter((l) => l !== null).sort((a, b) => b.sizeRows.length - a.sizeRows.length)[0];
  if (!layout) return skip('not-a-size-chart');
  const { headers, sizeRows } = layout;

  const columns = headers
    .map((header, j) => ({ j, header, key: j === 0 ? null : keyOf(header), unit: unitOfHeader(header) }))
    .filter((c): c is typeof c & { key: ChartKey } => c.key !== null);
  if (!columns.length) return skip('no measurements');

  const values = (cols: typeof columns) => cols.flatMap((c) => sizeRows.map((r) => tidy(r[c.j] ?? ''))).filter(Boolean);
  const printed = columns.some((c) => c.unit === 'cm') ? 'cm' : columns.some((c) => c.unit === 'in') ? 'in' : null;
  const around = unitOfContext(t.context);
  const printedValues = values(columns);
  const unit =
    printed ??
    twinUnit ??
    (around === 'both'
      ? (unitOfValues(printedValues) ?? (printedValues.some((v) => FRACTION.test(v)) ? 'in' : null))
      : (around ?? unitOfValues(printedValues)));
  if (!unit) return skip('unit unknown');
  // One unit only: a column in the other unit is left out, never mixed into a row.
  const kept: typeof columns = [];
  for (const c of columns) if ((c.unit === null || c.unit === unit) && !kept.some((k) => k.key === c.key)) kept.push(c);

  const where = t.where === 'size-guide' ? 'size guide table' : 'page table';
  const rows: ReaderChart<Sourced>['rows'] = [];
  for (const r of sizeRows) {
    const size = tidy(r[0]!);
    const rowValues: Partial<Record<ChartKey, Sourced>> = {};
    for (const c of kept) {
      const raw = tidy(r[c.j] ?? '');
      if (!raw || /^[-–—]$/.test(raw)) continue;
      rowValues[c.key] = { raw, source: `${where} › ${size} › ${c.header}`, from: 'data' };
    }
    if (Object.keys(rowValues).length) rows.push({ size, values: rowValues });
  }
  if (!rows.length) return skip('no measurements');

  const keys = new Set(kept.map((c) => c.key));
  const allHeaders = headers.join(' ');
  const words = `${t.context} ${allHeaders}`;
  const kind = !GARMENT.test(words) && (BODY.test(words) || (keys.has('bust') && keys.has('hips') && !keys.has('length'))) ? 'body' : 'garment';
  const girthHeaders = kept.filter((c) => c.key === 'chest' || c.key === 'bust').map((c) => c.header).join(' ');
  const girth =
    kind === 'body' || AROUND.test(`${girthHeaders} ${t.context}`)
      ? 'circumference'
      : FLAT_HEADER.test(girthHeaders) || FLAT_CONTEXT.test(t.context)
        ? 'flat'
        : 'unknown';
  const headerOf = (key: ChartKey) => kept.find((c) => c.key === key)?.header ?? '';
  return {
    chart: { kind, unit, girth, lengthFrom: lengthFrom(headerOf('length')), sleeveFrom: sleeveFrom(headerOf('sleeve')), rows },
  };
}

/** The page's best size chart: the size guide's before the page's, a garment chart before a body chart, then the most rows. */
export function bestChart(tables: PageTable[]): { chart: ReaderChart<Sourced> | null; skipped: TableSkip[] } {
  const charts: { chart: ReaderChart<Sourced>; where: PageTable['where'] }[] = [];
  const skipped: TableSkip[] = [];
  const twins = twinUnits(tables);
  for (const [i, t] of tables.entries()) {
    const r = chartFromTable(t, twins.get(i));
    if ('chart' in r) charts.push({ chart: r.chart, where: t.where });
    else skipped.push(r.skip);
  }
  // Then cm before inches: the same chart in both is read as printed in cm.
  const rank = (c: (typeof charts)[number]) => [c.where === 'size-guide' ? 0 : 1, c.chart.kind === 'garment' ? 0 : 1, -c.chart.rows.length, c.chart.unit === 'cm' ? 0 : 1];
  charts.sort((a, b) => {
    const [ra, rb] = [rank(a), rank(b)];
    return ra[0]! - rb[0]! || ra[1]! - rb[1]! || ra[2]! - rb[2]! || ra[3]! - rb[3]!;
  });
  return { chart: charts[0]?.chart ?? null, skipped };
}
