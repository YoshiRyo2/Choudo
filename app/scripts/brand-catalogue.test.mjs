import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BODY_CHARTS, DROP_REASONS, readBrandProduct } from '@choudo/core/domain/links';
import { BRAND_IMAGE_HOSTS } from '@choudo/core/ui-logic/state/brandFeed';
import {
  buildCatalogue,
  catalogueProblems,
  fetchStore,
  MAX_PER_BRAND,
  pickProducts,
  reportLines,
  summaryPath,
  SYNC_BRANDS,
  warningLines,
  writeSummary,
} from './brand-catalogue.mjs';

const report = (results, file) => reportLines(results, file, { charts: BODY_CHARTS, imageHosts: BRAND_IMAGE_HOSTS });
const build = (previous, results, fetchedOn) => buildCatalogue(previous, results, fetchedOn, BODY_CHARTS);

/** FAKE: a product in the shape of Shopify's /products.json. */
const raw = (id, { size = 'M', available = true, handle = 'lace-top', day = 1, option = 'Size', type = '', photo = 'https://cdn.shopify.com/a.jpg' } = {}) => ({
  id,
  title: 'Lace top',
  handle,
  product_type: type,
  published_at: `2026-11-${String(day).padStart(2, '0')}T00:00:00Z`,
  options: [{ name: option }],
  variants: [{ option1: size, available, price: '30.00' }],
  images: [{ src: photo }],
});
const picked = (...ids) => pickProducts('edikted', ids.map((id) => raw(id)), readBrandProduct);
const pickedFrom = (brand, rows) => pickProducts(brand, rows, readBrandProduct);
/** Alo's: listed for women, its handle starting with a women's style code. */
const rawAlo = (id) => raw(id, { handle: 'w2791r-lace-top', type: 'Women:Tops:Tanks' });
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
    const { products, dropped } = pickProducts('edikted', rows, readBrandProduct);
    expect(products.map((p) => p.id)).toEqual(['edikted:1']);
    expect(dropped).toEqual({ noKind: 1, skipped: 0, noSize: 1, labelMismatch: 1, soldOut: 1, unreadable: 1 });
    expect(Object.keys(dropped)).toEqual(DROP_REASONS);
  });

  it('counts skipped products too', () => {
    const { dropped } = pickedFrom('alo', [raw(1, { type: 'Men:Tops' }), rawAlo(2)]);
    expect(dropped.skipped).toBe(1);
  });

  it('reads a brand’s products with each of its charts', () => {
    const { products } = pickedFrom('princesspolly', [raw(1, { size: 'US 4' }), raw(2, { size: 'S/M' })]);
    expect(products.map((p) => [p.id, p.chartKey])).toEqual([
      ['princesspolly:1', 'princesspolly'],
      ['princesspolly:2', 'princesspolly-letters'],
    ]);
  });

  it('keeps the newest, each product once', () => {
    const rows = Array.from({ length: MAX_PER_BRAND + 5 }, (_, i) => raw(i + 1, { day: i < 5 ? 1 : 2 }));
    const { products } = pickProducts('edikted', [...rows, rows[10]], readBrandProduct);
    expect(products).toHaveLength(MAX_PER_BRAND);
    expect(products.some((p) => p.id === 'edikted:1')).toBe(false);
  });
});

describe('buildCatalogue', () => {
  it('sorts by brand then id, whatever order the store gave', () => {
    const file = build(empty, { edikted: picked(3, 1, 2) }, '2026-12-03');
    expect(file.products.map((p) => p.id)).toEqual(['edikted:1', 'edikted:2', 'edikted:3']);
    expect(file.brands.edikted.count).toBe(3);
    expect(file.fetchedOn).toBe('2026-12-03');
  });

  it('is byte-identical when the store hasn’t changed, even on another day', () => {
    const first = build(empty, { edikted: picked(1, 2) }, '2026-12-03');
    const again = build(first, { edikted: picked(2, 1) }, '2026-12-09');
    expect(JSON.stringify(again)).toBe(JSON.stringify(first));
  });

  it('a failed brand keeps its previous products', () => {
    const first = build(empty, { edikted: picked(1, 2) }, '2026-12-03');
    const again = build(first, { edikted: { failed: 'HTTP 429' } }, '2026-12-09');
    expect(again).toEqual(first);
    expect(report({ edikted: { failed: 'HTTP 429' } }, again)).toEqual(['edikted: HTTP 429. Kept its previous 2 products.']);
  });

  it('dates each brand by when it was read; a brand that refused keeps its date', () => {
    const first = build(empty, { edikted: picked(1), princesspolly: pickedFrom('princesspolly', [raw(1, { size: 'US 4' })]) }, '2026-12-03');
    const next = build(first, { edikted: picked(1, 2), princesspolly: { failed: 'HTTP 429' } }, '2026-12-10');
    expect(next.brands.edikted.checkedOn).toBe('2026-12-10');
    expect(next.brands.princesspolly.checkedOn).toBe('2026-12-03');
  });

  it('a brand read again without a change gets the new date when the file changes for another', () => {
    const polly = pickedFrom('princesspolly', [raw(1, { size: 'US 4' })]);
    const first = build(empty, { edikted: picked(1), princesspolly: polly }, '2026-12-03');
    const next = build(first, { edikted: picked(1, 2), princesspolly: polly }, '2026-12-10');
    expect(next.brands.princesspolly.checkedOn).toBe('2026-12-10');
  });

  it('a brand from before brands had dates keeps the old file’s date', () => {
    const { checkedOn: _, ...undated } = build(empty, { princesspolly: pickedFrom('princesspolly', [raw(1, { size: 'US 4' })]) }, '2026-12-03').brands.princesspolly;
    const old = { ...empty, fetchedOn: '2026-12-03', brands: { princesspolly: undated } };
    const next = build(old, { edikted: picked(1), princesspolly: { failed: 'HTTP 429' } }, '2026-12-10');
    expect(next.brands.princesspolly.checkedOn).toBe('2026-12-03');
  });

  it('replaces a brand’s products by brand: its letter and numeric products together; counts them by chart', () => {
    const first = build(empty, { princesspolly: pickedFrom('princesspolly', [raw(1, { size: 'US 4' }), raw(9, { size: 'S/M' })]) }, '2026-12-03');
    const again = build(first, { princesspolly: pickedFrom('princesspolly', [raw(1, { size: 'US 4' }), raw(2, { size: 'S/M' })]) }, '2026-12-10');
    expect(again.products.map((p) => p.id)).toEqual(['princesspolly:1', 'princesspolly:2']);
    expect(again.brands.princesspolly.byChart).toEqual({ princesspolly: 1, 'princesspolly-letters': 1 });
  });

  it('a brand that fails keeps its previous products while another is replaced', () => {
    const alo = pickedFrom('alo', [rawAlo(1)]);
    const oh = (id) => pickedFrom('ohpolly', [raw(id, { handle: 'x-mini-dress', option: 'US Size', size: '4' })]);
    const first = build(empty, { alo, ohpolly: oh(1) }, '2026-12-03');
    const again = build(first, { alo: { failed: 'HTTP 429' }, ohpolly: oh(2) }, '2026-12-10');
    expect(again.products.map((p) => p.id)).toEqual(['alo:1', 'ohpolly:2']);
    expect(again.brands.alo).toEqual(first.brands.alo);
  });

  it('two syncs with the same answers give a byte-identical file, five brands', () => {
    const results = () => ({
      princesspolly: pickedFrom('princesspolly', [raw(1, { size: 'US 4' }), raw(2, { size: 'S/M' })]),
      edikted: picked(3),
      alo: pickedFrom('alo', [rawAlo(4)]),
      ohpolly: pickedFrom('ohpolly', [raw(5, { handle: 'x-mini-dress', size: 'S' })]),
      whitefox: pickedFrom('whitefox', [raw(6, { size: '3XS' })]),
    });
    const first = build(empty, results(), '2026-12-03');
    expect(first.products).toHaveLength(6);
    expect(JSON.stringify(build(first, results(), '2026-12-10'))).toBe(JSON.stringify(first));
  });
});

describe('reportLines', () => {
  it('names each brand’s kept products by chart, its drops, and how many have a photo cards may show', () => {
    const pp = pickedFrom('princesspolly', [raw(1, { size: 'US 4' }), raw(2, { size: 'S/M', photo: 'https://images.example.com/b.jpg' }), raw(3, { handle: 'gift-card' })]);
    const file = build(empty, { princesspolly: pp }, '2026-12-03');
    expect(report({ princesspolly: pp }, file)).toEqual([
      'princesspolly: kept 2 (princesspolly 1, princesspolly-letters 1); 1 of 2 with a photo on cdn.shopify.com. Dropped: noKind 1, skipped 0, noSize 0, labelMismatch 0, soldOut 0, unreadable 0.',
    ]);
  });

  it('syncs the six brands', () => {
    expect(SYNC_BRANDS).toEqual(['princesspolly', 'edikted', 'alo', 'ohpolly', 'whitefox', 'meshki']);
  });
});

describe('catalogueProblems', () => {
  const good = build(empty, { edikted: picked(1) }, '2026-12-03');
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

describe('--summary', () => {
  it('reads the file after --summary, or none', () => {
    expect(summaryPath(['node', 'brand-catalogue.mjs', '--summary', '/tmp/s.md'])).toBe('/tmp/s.md');
    expect(summaryPath(['node', 'brand-catalogue.mjs'])).toBeNull();
  });

  it('adds the report lines to the file as Markdown', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'catalogue-')), 'summary.md');
    writeFileSync(file, 'before\n');
    writeSummary(file, ['edikted: kept 2.', 'alo: HTTP 429. Kept its previous 0 products.'], '2026-12-06');
    expect(readFileSync(file, 'utf8')).toBe(
      'before\n## Catalogue sync, 2026-12-06\n\n- edikted: kept 2.\n- alo: HTTP 429. Kept its previous 0 products.\n',
    );
  });

  it('a GitHub warning per brand that couldn’t be read, never an error', () => {
    expect(warningLines({ edikted: { products: [], dropped: {} }, alo: { failed: 'HTTP 429' } })).toEqual(['::warning::alo couldn’t be read (HTTP 429): kept its previous products.']);
  });
});
