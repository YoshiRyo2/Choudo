import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import type { BrandProduct } from '@choudo/core/domain/links';
import { shopBody } from '@choudo/core/domain/sizes';

/** FAKE: made-up products, sized by Edikted's real chart (as the website's tests). */
export const fakeProduct = (n: number, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: `edikted:${n}`,
  chartKey: 'edikted',
  handle: `lace-top-${n}`,
  title: `Lace Top ${n}`,
  url: `https://edikted.com/products/lace-top-${n}`,
  photos: [`https://cdn.shopify.com/s/files/lace-top-${n}.jpg`],
  price: { amount: 34.5, currency: 'USD' },
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['XS', 'S', 'M', 'L', 'XL'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
  ...more,
});

/** A women's body with a typed bust (cm), so the brand's chart answers with a size. */
export const bustBody = (chestCm: number, overrides: BodyInput['overrides'] = {}): BodyInput => ({
  heightCm: 165,
  weightKg: 58,
  bodyType: 'womens',
  overrides: { chestCm, ...overrides },
});

/** An M by Edikted's chart. */
export const bustM = estimateBody(bustBody(87));
/** The same body, as a brand's chart reads it. */
export const bustMShop = shopBody(bustBody(87));
