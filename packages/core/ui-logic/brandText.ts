/**
 * What a brand product's card says: your size by the brand's body chart, in the Check tab's words
 * (checkText.ts), plus its price and shop button.
 */

import { BODY_CHARTS, mainChart, type BodyChart, type BrandKey, type BrandProduct, type PieceKind } from '../domain/links';
import { chartAnswer, pageChart, type ChartAnswer, type Need, type ShopBody } from '../domain/sizes';
import { bodyChartHeadline, bodyChartLoose, bodyChartOtherRange, bodyChartTrust, needText, twoSystemsHeadline } from './checkText';
import type { Trust } from './sizeTrust';

export interface BrandAnswer {
  /** The size to buy, or '' when the piece doesn't come in it or we can't size it yet. */
  size: string;
  headline: string;
  /** It may be loose, another range has your size, your size is sold out. */
  notes: string[];
  /** What to ask for before we can size it; the headline asks for it. */
  need: Need | null;
  /** Null without an answer to trust (`need`). */
  trust: Trust | null;
}

type SizedPiece = Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes'>;

/** Where the body falls on the brand's chart, and the size to buy of the ones the piece comes in, or what we need to know first. */
export function brandChartAnswer(product: SizedPiece, body: ShopBody): ChartAnswer {
  const chart = BODY_CHARTS[product.chartKey];
  // The piece's own sizes, not the chart's usual ones for its handle.
  return chartAnswer(chart, [{ sizes: product.sizes }, ...chart.ranges], product.handle, product.kind, body);
}

/** How far to trust a brand product's answer, and what would make it surer; null when there's no answer yet. */
export function brandTrust(product: SizedPiece, body: ShopBody) {
  const answer = brandChartAnswer(product, body);
  return answer.kind === 'missing' ? null : bodyChartTrust(BODY_CHARTS[product.chartKey], product.kind, answer, body);
}

export const soldOutNote = (size: string): string => `${size} was sold out when we last checked.`;

/** The sizes that were sold out when we last checked. None for a product that's no longer listed: nobody knows. */
export const soldOutSizes = (product: Pick<BrandProduct, 'sizes' | 'sizesInStock' | 'unlisted'>): string[] =>
  product.unlisted ? [] : product.sizes.filter((size) => !product.sizesInStock.includes(size));

/** The answer on a brand product's card. */
export function brandAnswer(product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes' | 'sizesInStock' | 'unlisted'>, body: ShopBody): BrandAnswer {
  const chart = BODY_CHARTS[product.chartKey];
  const answer = brandChartAnswer(product, body);
  if (answer.kind === 'missing') return { size: '', headline: needText(answer.need), notes: [], need: answer.need, trust: null };
  const { level, lead, rest } = bodyChartTrust(chart, product.kind, answer, body);
  const size = answer.kind === 'size' ? answer.size : '';
  const missing =
    size === ''
      ? null
      : !product.sizes.includes(size)
        ? `This piece doesn’t come in ${size}.`
        : soldOutSizes(product).includes(size)
          ? soldOutNote(size)
          : null;
  const notes = [bodyChartLoose(chart, answer), bodyChartOtherRange(answer), missing].filter((note) => note !== null);
  return { size, headline: bodyChartHeadline(chart, answer, body.bodyType), notes, need: null, trust: { level, lead, rest } };
}

/**
 * Her size at a shop that sells in letters and in numbers (Oh Polly), when nothing says which a piece comes in: both, letters
 * first. Null at any other shop, before she can be sized, past the letters too, and for a men's body (the chart's own
 * headline says those).
 */
export function bothSystems(shop: BrandKey, handle: string, kind: PieceKind, body: ShopBody): string | null {
  const [letters, numbers] = [pageChart(shop), mainChart(shop)];
  if (letters.key === numbers.key || body.bodyType !== letters.sizing) return null;
  const on = (chart: BodyChart) => chartAnswer(chart, chart.ranges, handle, kind, body);
  const [inLetters, inNumbers] = [on(letters), on(numbers)];
  if (inLetters.kind !== 'size' || inNumbers.kind === 'missing') return null;
  return twoSystemsHeadline(inLetters.size, inNumbers.kind === 'size' ? inNumbers.size : null, numbers.sizes[numbers.sizes.length - 1]!.label);
}

/** The size to look for among a product's stock (outOfSizeLast): '' when it isn't made in yours, null when we can't size it yet. */
export function sizeToFind(product: Parameters<typeof brandAnswer>[0], body: ShopBody): string | null {
  const { need, size } = brandAnswer(product, body);
  return need ? null : size;
}

/** "$52", "$34.50". */
export function priceText(price: BrandProduct['price']): string | null {
  if (!price) return null;
  const digits = Number.isInteger(price.amount) ? 0 : 2;
  return price.amount.toLocaleString('en-US', { style: 'currency', currency: price.currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Shown by Shop when its link carries Choudo's affiliate tag (earnsCommission), and only then. */
export const COMMISSION_LINE = 'Choudo may earn a commission when you buy through this link.';

/** "Dec 3", the same day in every time zone. With `now`, "Dec 3, 2025" for another year's. */
export function dayText(day: string, now?: Date): string {
  const date = new Date(day);
  const year = now && date.getUTCFullYear() !== now.getUTCFullYear() ? 'numeric' : undefined;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year, timeZone: 'UTC' });
}

/** A product's price: "$52", or "$52 when checked Dec 3" once it's no longer listed (nothing without a day). */
export function shownPrice(product: Pick<BrandProduct, 'price' | 'checkedOn' | 'unlisted'>, now = new Date()): string | null {
  const price = priceText(product.price);
  if (!product.unlisted) return price;
  return price && product.checkedOn ? `${price} when checked ${dayText(product.checkedOn, now)}` : null;
}

/** On a saved product that's no longer listed: what we can't tell. */
export const UNLISTED_NOTE = 'No longer in our list. Check the shop for sizes.';

/** "Shop at Edikted", "Shop the M at Edikted". */
export const shopAtText = (product: Pick<BrandProduct, 'chartKey'>, size?: string): string =>
  `Shop ${size ? `the ${size} ` : ''}at ${BODY_CHARTS[product.chartKey].name}`;
