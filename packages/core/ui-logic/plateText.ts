/**
 * The words under a piece in For you on the phone: what it is, her size and how sure we are of it, or the size we
 * still need to ask for. Pure.
 */

import type { FitTone } from '../domain/fit';
import { BODY_CHARTS, type BrandProduct } from '../domain/links';
import type { ShopBody } from '../domain/sizes';
import { brandAnswer, brandChartAnswer, priceText } from './brandText';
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

export function plateText(product: BrandProduct, body: ShopBody): Plate {
  const brand = BODY_CHARTS[product.chartKey].name;
  const piece = { brand, price: priceText(product.price), name: product.title };
  const answer = brandAnswer(product, body);
  if (answer.need) return { ...piece, size: null, trust: null, rest: '', ask: `What do you wear for ${KIND_LABEL[product.kind].toLowerCase()}?` };
  // Her feed has none of these; a piece opened by name can be one.
  if (!product.sizesInStock.includes(answer.size)) {
    return { ...piece, size: null, trust: null, rest: answer.notes.at(-1) ?? answer.headline, ask: 'Why?' };
  }
  const places = brandChartAnswer(product, body);
  const isOwn = places.kind === 'size' && places.own !== undefined;
  return {
    ...piece,
    size: answer.size,
    trust: answer.trust && TRUST_WORD[answer.trust.level],
    rest: isOwn ? 'The size you wear there.' : `By ${brand}’s chart.`,
    ask: `Why ${answer.size}?`,
  };
}
