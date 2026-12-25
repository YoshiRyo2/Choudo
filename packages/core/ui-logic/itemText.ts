/**
 * The item page's words for a brand product: a sentence for every size, and where your measurements
 * fall on its sizes. All from the brand's body chart (bodyChartAnswer's places): nothing is guessed.
 */

import type { BodyType } from '../domain/body';
import { BODY_CHARTS, type BodyChartAnswer, type BrandProduct, type ChartPlace } from '../domain/links';
import type { ChartAnswer, ShopBody } from '../domain/sizes';
import { brandChartAnswer, soldOutSizes } from './brandText';
import { bodyChartWhy, countsToward, listWords, measureName, needText } from './checkText';

const chartLabels = (product: Pick<BrandProduct, 'chartKey'>): string[] => BODY_CHARTS[product.chartKey].sizes.map((s) => s.label);

/** The index of the size a place counts toward: -1 below the chart, the size count above it. */
function placeIndex(place: ChartPlace, labels: readonly string[]): number {
  if (place.at === 'below') return -1;
  return place.at === 'above' ? labels.length : labels.indexOf(countsToward(place)!);
}

/** How one size fits by the brand's chart: why it's yours, or what's too small or roomy about it. Asks for what's missing when we can't say. */
export function brandSizeLine(
  product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes' | 'sizesInStock' | 'unlisted'>,
  body: ShopBody,
  size: string,
): string {
  const answer = brandChartAnswer(product, body);
  if (answer.kind === 'missing') return needText(answer.need);
  const { bodyType } = body;
  const soldOut = soldOutSizes(product).includes(size) ? ' Sold out when we last checked.' : '';
  if (answer.kind === 'size' && answer.size === size) return bodyChartWhy(answer, bodyType) + soldOut;

  const labels = chartLabels(product);
  const picked = labels.indexOf(size);
  const used = answer.places.filter((p) => !p.unused).map((p) => ({ name: measureName(p.measure, bodyType), needs: placeIndex(p.place, labels) }));
  const clause = (words: string, places: typeof used) => (places.length > 0 ? [`${words} your ${listWords(places.map((p) => p.name), 'and')}`] : []);
  const clauses = [
    ...clause('fits', used.filter((p) => p.needs === picked)),
    ...clause('is too small for', used.filter((p) => p.needs > picked)),
    ...clause('is roomy for', used.filter((p) => p.needs < picked)),
  ];
  return `By their chart, ${size} ${clauses.join(' but ')}.${soldOut}`;
}

/** Whether another piece may fit better: this one is too big, too small or asks for more than one size. Never her own size there, or a piece we can't size yet. */
export function needsBetterFit(answer: ChartAnswer): boolean {
  if (answer.kind === 'missing') return false;
  if (answer.kind === 'too-big' || answer.loose) return true;
  const used = answer.places.filter((p) => !p.unused).map(({ place }) => (place.at === 'below' || place.at === 'above' ? place.at : countsToward(place)));
  return new Set(used).size > 1;
}

/** The size the Shop button names: the picked one, when you can buy it. */
export const shopSize = (picked: string, inStock: readonly string[]): string | undefined => (inStock.includes(picked) ? picked : undefined);

/** Where each measurement falls along a tape of the piece's sizes, one equal cell each: 0 its start, 1 its end. */
export function tapeMarks(answer: BodyChartAnswer, product: Pick<BrandProduct, 'chartKey' | 'sizes'>, bodyType: BodyType): { label: string; at: number }[] {
  const labels = chartLabels(product);
  return answer.places
    .filter((p) => !p.unused)
    .map(({ measure, place }) => {
      const smaller = product.sizes.filter((s) => labels.indexOf(s) < placeIndex(place, labels)).length;
      const inside = place.at === 'in' && product.sizes.includes(place.size);
      return { label: measureName(measure, bodyType), at: (smaller + (inside ? 0.5 : 0)) / product.sizes.length };
    });
}

/** Under the Shop button. */
export const MEASUREMENTS_STAY = 'Your measurements never leave your phone.';

/** The heading over other pieces in your size. */
export const ALSO_FITS_YOU = 'Also fits you';

/** On a brand's photo: it's theirs, and it isn't altered. */
export const photoCredit = (brand: string): string => `Photo: ${brand}, shown unchanged`;

/** Under a piece in "Also fits you": "M for you". */
export const forYouLine = (size: string): string => `${size} for you`;

/** A garment's main action on its item page (and from browsing, in Fit details). */
export const tryInFittingRoom = (size: string): string => `Try ${size} in the fitting room`;

/** The hang tag's note on an item page: your size, or the one you're looking at. */
export const sizeTagNote = (size: string, yours: string): string => (size === yours ? 'your size' : 'trying on');
