import { expect, it } from 'vitest';
import type { BrandProduct } from '../domain/links';
import { pricesNote, savingText, withCheckedOn } from './forLessText';

/** FAKE: a made-up product. */
const product = (n: number, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: `edikted:${n}`,
  chartKey: 'edikted',
  handle: `top-${n}`,
  title: `Top ${n}`,
  url: `https://edikted.com/products/top-${n}`,
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: null,
  sizes: ['S', 'M'],
  sizesInStock: ['M'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
  ...more,
});

it('each product gets its brand’s date, else the file’s', () => {
  const file = { fetchedOn: '2026-12-03', brands: { edikted: { checkedOn: '2026-12-10' }, princesspolly: {} } };
  const letters = product(2, { chartKey: 'princesspolly-letters' });
  expect(withCheckedOn([product(1), letters], file).map((p) => p.checkedOn)).toEqual(['2026-12-10', '2026-12-03']);
});

it('what you save, to the cent', () => {
  const at = (amount: number) => product(1, { price: { amount, currency: 'USD' } });
  expect(savingText(at(75), at(58))).toBe('save $17');
  expect(savingText(at(54.6), at(43.4))).toBe('save $11.20');
});

it('the oldest date of the pieces shown, the same day in every time zone', () => {
  expect(pricesNote([product(1, { checkedOn: '2026-12-10' }), product(2, { checkedOn: '2026-12-03' })])).toBe('Prices checked Dec 3. Shipping isn’t included.');
  expect(pricesNote([product(1)])).toBe('Shipping isn’t included.');
});

it('says which day’s price the savings are from when the piece is no longer listed', () => {
  const items = [product(1, { checkedOn: '2026-12-22' })];
  const from = product(2, { checkedOn: '2026-12-03', unlisted: true });
  const now = new Date('2026-12-23T12:00:00Z');
  expect(pricesNote(items, from, now)).toBe('Savings are from this piece’s Dec 3 price. Prices checked Dec 22. Shipping isn’t included.');
  expect(pricesNote(items, { ...from, unlisted: undefined }, now)).toBe('Prices checked Dec 22. Shipping isn’t included.');
});
