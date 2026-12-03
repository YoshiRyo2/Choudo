import { describe, expect, it } from 'vitest';
import { BODY_CHARTS, readShopifyProduct } from '@choudo/core/domain/links';
import { buildCatalogue, catalogueProblems, fetchStore, MAX_PER_BRAND, pickProducts, reportLines } from './brand-catalogue.mjs';

const ED = BODY_CHARTS.edikted;

/** FAKE: a product in the shape of Shopify's /products.json. */
const raw = (id, { size = 'M', available = true, handle = 'lace-top', day = 1 } = {}) => ({
  id,
  title: 'Lace top',
  handle,
  published_at: `2026-11-${String(day).padStart(2, '0')}T00:00:00Z`,
  options: [{ name: 'Size' }],
  variants: [{ option1: size, available, price: '30.00' }],
  images: [{ src: 'https://cdn.shopify.com/a.jpg' }],
});
const picked = (...ids) => pickProducts(ED, ids.map((id) => raw(id)), readShopifyProduct);
const empty = { fetchedOn: null, brands: {}, products: [] };

/** A fake store: one answer per request, in order. */
function store(...answers) {
  const asked = [];
  const waits = [];
  return {
    asked,
    waits,
    get: async (url) => {
      asked.push(url);
      const a = answers.shift();
      if (a instanceof Error) throw a;
      return a;
    },
    wait: async (ms) => void waits.push(ms),
  };
}
const page = (...products) => ({ status: 200, body: JSON.stringify({ products }) });

describe('fetchStore', () => {
  it('asks page by page, a second apart, and stops at an empty page', async () => {
    const s = store(page({ id: 1 }), page({ id: 2 }), page());
    expect(await fetchStore('https://edikted.com', s)).toEqual({ products: [{ id: 1 }, { id: 2 }] });
    expect(s.asked).toEqual([1, 2, 3].map((n) => `https://edikted.com/products.json?limit=250&page=${n}`));
    expect(s.waits).toEqual([1000, 1000, 1000]);
  });

  it('never asks past page 4', async () => {
    const s = store(...[1, 2, 3, 4, 5].map((id) => page({ id })));
    expect((await fetchStore('https://edikted.com', s)).products).toHaveLength(4);
    expect(s.asked).toHaveLength(4);
  });

  it('tries a failed request once more, after the wait the store asks for', async () => {
    const s = store({ status: 429, body: 'local_rate_limited', retryAfter: 60 }, page({ id: 1 }), page());
    expect((await fetchStore('https://edikted.com', s)).products).toEqual([{ id: 1 }]);
    expect(s.waits).toContain(60_000);
  });

  it.each([
    ['a store that keeps refusing', { status: 429, body: '' }, '429'],
    ['no network', new Error('timed out'), 'timed out'],
    ['a page that isn’t the list', { status: 200, body: '<html>' }, 'not a product list'],
    ['an empty store (it would delete the brand’s products)', page(), 'no products'],
  ])('gives up after one retry: %s', async (_what, answer, why) => {
    const s = store(answer, answer, page({ id: 1 }));
    expect((await fetchStore('https://edikted.com', s)).failed).toContain(why);
    expect(s.asked).toHaveLength(2);
  });
});

describe('pickProducts', () => {
  it('counts what it drops, by reason', () => {
    const rows = [raw(1), raw(2, { available: false }), raw(3, { size: 'XS/S' }), raw(4, { handle: 'gift-card' }), { ...raw(5), options: [] }, null];
    const { products, dropped } = pickProducts(ED, rows, readShopifyProduct);
    expect(products.map((p) => p.id)).toEqual(['edikted:1']);
    expect(dropped).toEqual({ noKind: 1, noSize: 1, labelMismatch: 1, soldOut: 1, unreadable: 1 });
  });

  it('keeps the newest, each product once', () => {
    const rows = Array.from({ length: MAX_PER_BRAND + 5 }, (_, i) => raw(i + 1, { day: i < 5 ? 1 : 2 }));
    const { products } = pickProducts(ED, [...rows, rows[10]], readShopifyProduct);
    expect(products).toHaveLength(MAX_PER_BRAND);
    expect(products.some((p) => p.id === 'edikted:1')).toBe(false);
  });
});

describe('buildCatalogue', () => {
  it('sorts by brand then id, whatever order the store gave', () => {
    const file = buildCatalogue(empty, { edikted: picked(3, 1, 2) }, '2026-12-03');
    expect(file.products.map((p) => p.id)).toEqual(['edikted:1', 'edikted:2', 'edikted:3']);
    expect(file.brands.edikted.count).toBe(3);
    expect(file.fetchedOn).toBe('2026-12-03');
  });

  it('is byte-identical when the store hasn’t changed, even on another day', () => {
    const first = buildCatalogue(empty, { edikted: picked(1, 2) }, '2026-12-03');
    const again = buildCatalogue(first, { edikted: picked(2, 1) }, '2026-12-09');
    expect(JSON.stringify(again)).toBe(JSON.stringify(first));
  });

  it('a failed brand keeps its previous products', () => {
    const first = buildCatalogue(empty, { edikted: picked(1, 2) }, '2026-12-03');
    const again = buildCatalogue(first, { edikted: { failed: 'HTTP 429' } }, '2026-12-09');
    expect(again).toEqual(first);
    expect(reportLines({ edikted: { failed: 'HTTP 429' } }, again)).toEqual(['edikted: HTTP 429. Kept its previous 2 products.']);
  });
});

describe('catalogueProblems', () => {
  const good = buildCatalogue(empty, { edikted: picked(1) }, '2026-12-03');
  const withProduct = (change) => ({ ...good, products: [{ ...good.products[0], ...change }] });

  it('passes a good file and an empty one', () => {
    expect(catalogueProblems(good, BODY_CHARTS)).toEqual([]);
    expect(catalogueProblems(empty, BODY_CHARTS)).toEqual([]);
  });

  it.each([
    ['an unknown chart', { chartKey: 'nobody' }, 'nobody'],
    ['a size the chart doesn’t have', { sizesInStock: ['M', '2X'] }, '2X'],
    ['a photo that isn’t https', { photos: ['http://cdn.shopify.com/a.jpg'] }, 'http://cdn.shopify.com/a.jpg'],
  ])('flags %s', (_what, change, named) => {
    const problems = catalogueProblems(withProduct(change), BODY_CHARTS);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(named);
  });
});
