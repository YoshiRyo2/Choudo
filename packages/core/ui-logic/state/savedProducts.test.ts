import { describe, expect, it } from 'vitest';
import { outboundUrl, type BrandProduct } from '../../domain/links';
import { isSavedProductList, keepSavedProducts, unlistedProducts, type SavedProduct } from './savedProducts';

/** FAKE: made-up products. */
const product = (n: number, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: `edikted:${n}`,
  chartKey: 'edikted',
  handle: `lace-top-${n}`,
  title: `Lace Top ${n}`,
  url: `https://edikted.com/products/lace-top-${n}`,
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: { amount: 52, currency: 'USD' },
  sizes: ['S', 'M'],
  sizesInStock: ['M'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
  checkedOn: '2026-12-03',
  ...more,
});
const copyOf = (p: BrandProduct): SavedProduct => keepSavedProducts([], [p.id], [p])[0]!;

describe('keepSavedProducts', () => {
  it('copies the saved products only, without their stock', () => {
    const copies = keepSavedProducts([], ['gildan-5000', 'edikted:1'], [product(1), product(2)]);
    expect(copies.map((c) => c.id)).toEqual(['edikted:1']);
    expect(copies[0]).toMatchObject({ title: 'Lace Top 1', price: { amount: 52, currency: 'USD' }, checkedOn: '2026-12-03' });
    expect(copies[0]).not.toHaveProperty('sizesInStock');
  });

  it('a newer list refreshes the copy: its price and when it was checked', () => {
    const newer = product(1, { price: { amount: 40, currency: 'USD' }, checkedOn: '2026-12-22' });
    expect(keepSavedProducts([copyOf(product(1))], ['edikted:1'], [newer])).toEqual([copyOf(newer)]);
  });

  it('keeps the copy of a saved product the list dropped, and forgets an unsaved one', () => {
    const copies = [copyOf(product(1)), copyOf(product(2))];
    expect(keepSavedProducts(copies, ['edikted:1'], [])).toEqual([copies[0]]);
  });

  it('gives back the same list when nothing changed, so nothing is written', () => {
    const copies = JSON.parse(JSON.stringify([copyOf(product(1)), copyOf(product(2))])) as SavedProduct[];
    expect(keepSavedProducts(copies, ['edikted:2', 'edikted:1'], [product(1)])).toBe(copies);
  });

  it('copying a dropped product again (unsaved, then saved) changes nothing in it', () => {
    const copy = copyOf(product(1));
    expect(keepSavedProducts([], ['edikted:1'], unlistedProducts([copy], []))).toEqual([copy]);
  });

  it('survives damaged entries', () => {
    const damaged = [null, 'x', { id: 3 }] as unknown as SavedProduct[];
    expect(keepSavedProducts(damaged, ['edikted:1'], [product(1)])).toEqual([copyOf(product(1))]);
  });
});

describe('unlistedProducts', () => {
  it('a dropped product is marked, with no stock claimed; a listed one isn’t repeated', () => {
    const copies = [copyOf(product(1)), copyOf(product(2))];
    const { sizesInStock: _, ...rest } = product(1);
    expect(unlistedProducts(copies, [product(2)])).toEqual([{ ...rest, sizesInStock: [], unlisted: true }]);
  });

  it('its link goes to the brand’s own store, whatever is stored', () => {
    const copy = { ...copyOf(product(1)), url: 'https://evil.test/' };
    expect(unlistedProducts([copy], []).map((p) => outboundUrl(p))).toEqual(['https://edikted.com/products/lace-top-1']);
  });

  it('shows photos from the brands’ image hosts only, and no product without one', () => {
    const ok = 'https://cdn.shopify.com/a.jpg';
    const mixed = { ...copyOf(product(1)), photos: ['https://evil.test/a.jpg', ok] };
    const none = { ...copyOf(product(2)), photos: ['https://evil.test/a.jpg'] };
    expect(unlistedProducts([mixed, none], []).map((p) => p.photos)).toEqual([[ok]]);
  });

  it('says no price without the day it was checked', () => {
    expect(unlistedProducts([copyOf(product(1, { checkedOn: undefined }))], [])[0]!.price).toBeNull();
  });

  it('keeps the sizes the brand’s chart still has', () => {
    const copy = { ...copyOf(product(1)), sizes: ['S', 'Old size', 'M'] };
    expect(unlistedProducts([copy], [])[0]!.sizes).toEqual(['S', 'M']);
  });

  it.each([
    ['not an object', null],
    ['no id', { id: 3 }],
    ['a chart that’s gone', { chartKey: 'gone' }],
    ['a chart key every object has', { chartKey: 'constructor' }],
    ['a kind that’s gone', { kind: 'hat' }],
    ['no handle', { handle: '' }],
    ['no title', { title: undefined }],
    ['sizes that aren’t a list', { sizes: 'S' }],
    ['no size the chart has', { sizes: ['Old size'] }],
    ['photos that aren’t text', { photos: [3] }],
    ['a price that isn’t one', { price: { amount: '52', currency: 'USD' } }],
    ['a currency that isn’t one', { price: { amount: 52, currency: 'dollars' } }],
    ['a date that isn’t one', { checkedOn: 'yesterday' }],
    ['a date that can’t be', { checkedOn: '2026-13-45' }],
  ])('skips a damaged copy, and only it: %s', (_, damage) => {
    const damaged = damage && ({ ...copyOf(product(1)), ...damage } as unknown as SavedProduct);
    expect(unlistedProducts([damaged as SavedProduct, copyOf(product(2))], []).map((p) => p.id)).toEqual(['edikted:2']);
  });
});

it('any stored list reads: each copy is checked on its own', () => {
  expect(isSavedProductList([null, { id: 3 }])).toBe(true);
  expect(isSavedProductList({})).toBe(false);
});
