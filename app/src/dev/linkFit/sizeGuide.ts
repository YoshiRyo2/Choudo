/**
 * Which "size guide" control to click on a product page, and whether what it opened
 * is a size guide. Shops name the control many ways, and a page can carry other
 * controls that merely mention sizes (Gap's click opened "Related items"), so the
 * best-named control is tried first and an opening that isn't a guide is closed.
 */

import { isSize } from './tableChart';

const EXACT = new Set(['size guide', 'size chart', 'sizing', 'size & fit', 'size and fit', 'click here for our size guide', 'view size guide']);
const NAMES_GUIDE = /size guide|size chart|sizing|size (&|and) fit/i;
const NAMES_MEASURES = /measurements|fit guide/i;
/** A control's text longer than this is a sentence, not a control's name: never tried first. */
const LONG = 40;

const squash = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();

/** Indexes of the controls to try, best first; a control naming no guide is never offered. */
export function rankSizeGuideControls(texts: string[]): number[] {
  const tier = (t: string): number | null => {
    const s = squash(t);
    if (EXACT.has(s)) return 0;
    if (NAMES_GUIDE.test(s)) return 1;
    if (NAMES_MEASURES.test(s)) return 2;
    return null;
  };
  return texts
    .map((t, i) => ({ i, tier: tier(t), long: squash(t).length > LONG }))
    .filter((c): c is { i: number; tier: number; long: boolean } => c.tier !== null)
    .sort((a, b) => Number(a.long) - Number(b.long) || a.tier - b.tier || a.i - b.i)
    .map((c) => c.i);
}

/** A measurement word with a number and its unit: "Pit to pit: 20 in", "Chest 52 cm". */
const MEASURE_WITH_UNIT = /\b(bust|chest|waist|hips?|length|pit to pit)\b[^\n\d]{0,30}\d+(?:[.,]\d+)?(?:\s*[½¼¾])?\s*(cm\b|in\b|inch|"|″)/i;
const NUMBER_FIRST = /^\s*\d/;

/**
 * Text that reads like a size guide: a measurement with its unit, or at least two
 * chart rows, a size label with numbers after it on its line or the next ("XS\t31.5",
 * Uniqlo's "XXS" then "\t25 ¾"). Related products, reviews and a size picker have
 * numbers and sizes, but no such rows.
 */
export function looksLikeSizeGuide(text: string): boolean {
  if (MEASURE_WITH_UNIT.test(text)) return true;
  const lines = text.split('\n');
  const rows = new Set<string>();
  lines.forEach((line, i) => {
    const [first, ...rest] = line.trim().split(/\s+/);
    if (!first || !isSize(first)) return;
    const after = rest.join(' ');
    if (NUMBER_FIRST.test(after) || (!after && NUMBER_FIRST.test(lines[i + 1] ?? ''))) rows.add(first.toUpperCase());
  });
  return rows.size >= 2;
}
