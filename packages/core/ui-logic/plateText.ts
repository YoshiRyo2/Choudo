/**
 * The words under a piece in For you on the phone: what it is, her size and how sure we are of it, or the size we
 * still need to ask for. Pure.
 */

import type { FitTone } from '../domain/fit';
import { BODY_CHARTS, type BrandProduct } from '../domain/links';
import type { ChartAnswer, ShopBody } from '../domain/sizes';
import { brandAnswer, brandChartAnswer, priceText } from './brandText';
import { bodyChartLoose } from './checkText';
import { TRUST_WORD } from './feedCard';
import { KIND_LABEL } from './screens/yourSize';

export interface Plate {
  brand: string;
  price: string | null;
  name: string;
  /** Her size, when she can buy it: the tag's and Shop's. */
  size: string | null;
  trust: { word: string; tone: FitTone } | null;
  /** After the trust word: whose size it is, or why there's none to buy. */
  rest: string;
  /** What she can press: why this size, or the size we need. */
  ask: string;
}

/** Whose size it is: hers there, as she told us it fits, or the chart's. One that only starts above her size says so. */
function whoseSize(chartKey: BrandProduct['chartKey'], answer: ChartAnswer): string {
  const chart = BODY_CHARTS[chartKey];
  const own = answer.kind === 'size' ? answer.own : undefined;
  if (own) return own.fit === 'right' ? 'The size you wear there.' : `Your ${own.size} there is a bit ${own.fit}.`;
  return (answer.kind !== 'missing' && bodyChartLoose(chart, answer)) || `By ${chart.name}’s chart.`;
}

export function plateText(product: BrandProduct, body: ShopBody): Plate {
  const brand = BODY_CHARTS[product.chartKey].name;
  const piece = { brand, price: priceText(product.price), name: product.title };
  const answer = brandAnswer(product, body);
  if (answer.need) return { ...piece, size: null, trust: null, rest: '', ask: `What do you wear for ${KIND_LABEL[product.kind].toLowerCase()}?` };
  // Her feed has none of these; a piece opened by name can be one.
  if (!product.sizesInStock.includes(answer.size)) {
    return { ...piece, size: null, trust: null, rest: answer.notes.at(-1) ?? answer.headline, ask: 'Why?' };
  }
  return {
    ...piece,
    size: answer.size,
    trust: answer.trust && TRUST_WORD[answer.trust.level],
    rest: whoseSize(product.chartKey, brandChartAnswer(product, body)),
    ask: `Why ${answer.size}?`,
  };
}
