/**
 * What a brand product's card says: your size by the brand's body chart, in the Check tab's words
 * (checkText.ts), plus its price and shop button.
 */

import type { BodyModel } from '../domain/body';
import { BODY_CHARTS, bodyChartAnswer, type BodyChartAnswer, type BrandProduct } from '../domain/links';
import { bodyChartBody, bodyChartHeadline, bodyChartLoose, bodyChartOtherRange, bodyChartTrust } from './checkText';

export interface BrandAnswer {
  /** The size to buy, or '' when the piece doesn't come in it. */
  size: string;
  headline: string;
  /** It may be loose, another range has your size, your size is sold out. */
  notes: string[];
  trust: { level: 'fair' | 'rough'; line: string };
}

/** Where the body falls on the brand's chart, and the size to buy of the ones the piece comes in. */
export function brandChartAnswer(product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes'>, model: BodyModel): BodyChartAnswer {
  const chart = BODY_CHARTS[product.chartKey];
  const body = bodyChartBody(model);
  // The piece's own sizes, not the chart's usual ones for its handle.
  const sold = { sizes: chart.sizes, unit: chart.unit, ranges: [{ sizes: product.sizes }, ...chart.ranges] };
  // Never null: the body model has every measurement a chart uses.
  return bodyChartAnswer(sold, product.handle, product.kind, body.cm, body.estimated)!;
}

/** How far to trust a brand product's answer, and what would make it surer. */
export const brandTrust = (product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes'>, model: BodyModel) =>
  bodyChartTrust(BODY_CHARTS[product.chartKey], brandChartAnswer(product, model), bodyChartBody(model).estimated, model.measurements.bodyType);

export const soldOutNote = (size: string): string => `${size} was sold out when we last checked.`;

/** The sizes that were sold out when we last checked. None for a product that's no longer listed: nobody knows. */
export const soldOutSizes = (product: Pick<BrandProduct, 'sizes' | 'sizesInStock' | 'unlisted'>): string[] =>
  product.unlisted ? [] : product.sizes.filter((size) => !product.sizesInStock.includes(size));

/** The answer on a brand product's card. */
export function brandAnswer(product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes' | 'sizesInStock' | 'unlisted'>, model: BodyModel): BrandAnswer {
  const chart = BODY_CHARTS[product.chartKey];
  const answer = brandChartAnswer(product, model);
  const { level, line } = brandTrust(product, model);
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
  return { size, headline: bodyChartHeadline(chart, answer, model.measurements.bodyType), notes, trust: { level, line } };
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
