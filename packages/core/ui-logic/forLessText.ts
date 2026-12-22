/**
 * "Similar for less": its words, and how old its prices are. Never "the same fit": sizes come from the
 * brands' body charts, which say nothing about how a piece is cut.
 */

import { BODY_CHARTS, type BrandProduct } from '../domain/links';
import { priceText } from './brandText';

export const FOR_LESS_TITLE = 'Similar for less';

/** The part of brandProducts.generated.json that says when each brand was read. */
interface CatalogueDates {
  fetchedOn: string | null;
  brands: Readonly<Record<string, { count?: number; checkedOn?: string }>>;
}

/** Each product with the day its brand's prices were read (the file's own day for a brand without one). */
export function withCheckedOn(products: readonly BrandProduct[], file: CatalogueDates): BrandProduct[] {
  return products.map((p) => ({ ...p, checkedOn: file.brands[BODY_CHARTS[p.chartKey].brand]?.checkedOn ?? file.fetchedOn ?? undefined }));
}

const cents = (product: BrandProduct) => Math.round((product.price?.amount ?? 0) * 100);

/** "save $17": both have a price in the same currency (similarForLess). */
export const savingText = (from: BrandProduct, to: BrandProduct): string =>
  `save ${priceText(from.price && { ...from.price, amount: (cents(from) - cents(to)) / 100 })}`;

/** Under the pieces: the oldest of their prices, and what a price leaves out. */
export function pricesNote(items: readonly BrandProduct[]): string {
  const oldest = items.flatMap((p) => p.checkedOn ?? []).sort()[0];
  const shipping = 'Shipping isn’t included.';
  if (!oldest) return shipping;
  const day = new Date(oldest).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `Prices checked ${day}. ${shipping}`;
}
