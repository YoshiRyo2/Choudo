/**
 * Which "size guide" control to click on a product page, and whether what it opened
 * is a size guide. Shops name the control many ways, and a page can carry other
 * controls that merely mention sizes (Gap's click opened "Related items"), so the
 * best-named control is tried first and an opening that isn't a guide is closed.
 */

import { isSize } from './tableChart';

const EXACT = new Set(['size guide', 'size chart', 'sizing', 'size & fit', 'size and fit', 'click here for our size guide', 'view size guide']);
const NAMES_GUIDE = /size guide|size chart/i;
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

const MEASURE_NEAR_NUMBER = /\b(bust|chest|waist|hips?|length|pit to pit)\b[^\n\d]{0,30}\d|\d[^\n]{0,15}\b(bust|chest|waist|hips?|length|pit to pit)\b/i;

/** Text that reads like a size guide: two different size labels, or a measurement word near a number. */
export function looksLikeSizeGuide(text: string): boolean {
  if (MEASURE_NEAR_NUMBER.test(text)) return true;
  const labels = new Set(text.split(/[\s\t,|/]+/).filter((w) => w && isSize(w)).map((w) => w.toUpperCase()));
  return labels.size >= 2;
}
