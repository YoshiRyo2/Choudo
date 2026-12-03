/**
 * What a brand product's card says: your size by the brand's body chart, in the Check tab's words
 * (checkText.ts), plus its price and shop button.
 */

import type { BodyModel } from '../domain/body';
import { BODY_CHARTS, bodyChartAnswer, type BrandProduct } from '../domain/links';
import { bodyChartBody, bodyChartHeadline, bodyChartLoose, bodyChartOtherRange, bodyChartTrust } from './checkText';

export interface BrandAnswer {
  /** The size to buy, or '' when the piece doesn't come in it. */
  size: string;
  headline: string;
  /** It may be loose, another range has your size, your size is sold out. */
  notes: string[];
  trust: { level: 'fair' | 'rough'; line: string };
}

/** The answer on a brand product's card. */
export function brandAnswer(product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizesInStock'>, model: BodyModel): BrandAnswer {
  const chart = BODY_CHARTS[product.chartKey];
  const body = bodyChartBody(model);
  // Never null: the body model has every measurement a chart uses.
  const answer = bodyChartAnswer(chart, product.handle, product.kind, body.cm, body.estimated)!;
  const { level, line } = bodyChartTrust(chart, answer, body.estimated, model.measurements.bodyType);
  const size = answer.kind === 'size' ? answer.size : '';
  const soldOut = size !== '' && !product.sizesInStock.includes(size);
  const notes = [
    bodyChartLoose(chart, answer),
    bodyChartOtherRange(answer),
    soldOut ? `${size} is your size, but it was sold out when we last checked.` : null,
  ].filter((note) => note !== null);
  return { size, headline: bodyChartHeadline(chart, answer), notes, trust: { level, line } };
}

/** "$52", "$34.50". */
export function priceText(price: BrandProduct['price']): string | null {
  if (!price) return null;
  const digits = Number.isInteger(price.amount) ? 0 : 2;
  return price.amount.toLocaleString('en-US', { style: 'currency', currency: price.currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const shopAtText = (product: Pick<BrandProduct, 'chartKey'>): string => `Shop at ${BODY_CHARTS[product.chartKey].name}`;
