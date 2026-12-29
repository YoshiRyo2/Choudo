import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as core from '@choudo/core/domain/links';
import {
  annotationLines,
  checkStore,
  checkUniqlo,
  checkUniqloService,
  checkZara,
  exitCode,
  FETCH_SERVICE,
  HEALTH_BRANDS,
  reportLines,
  runChecks,
  summaryPath,
  UNIQLO_TEST_CODE,
  ZARA_TEST_SEO_ID,
} from './health-check.mjs';
import { SYNC_BRANDS } from './brand-catalogue.mjs';

/** A real recorded answer from core's fixtures. */
const fixture = (file) => readFileSync(new URL(`../../packages/core/domain/links/__fixtures__/${file}`, import.meta.url), 'utf8');
const reply = (body, status = 200) => ({ status, body });
const noAnswer = { status: 0, body: '', error: 'timeout' };

const uniqlo = core.uniqloUrls(UNIQLO_TEST_CODE);
const service = { sizeChart: `${FETCH_SERVICE}/uniqlo/${UNIQLO_TEST_CODE}/size-chart`, details: `${FETCH_SERVICE}/uniqlo/${UNIQLO_TEST_CODE}/details` };
const zaraSearch = core.zaraUrls.search(ZARA_TEST_SEO_ID);
const zaraGuide = core.zaraUrls.sizeGuide(
  core.zaraSizeGuideId(fixture('zara-search-04174639.json'), { brand: 'zara', region: 'us', seoId: ZARA_TEST_SEO_ID, url: '' }),
);

/** FAKE: a store's list in Shopify's /products.json shape, for brands with no recorded fixture. */
const fakeStore = () =>
  JSON.stringify({
    products: ['w2791r-lace-top', 'w2792r-ribbed-tank-top', 'w2793r-satin-mini-dress'].map((handle, i) => ({
      id: i + 1,
      title: 'Piece',
      handle,
      // Alo keeps only its women's types (core's BRAND_SKIPS) and style codes (pieceSizingOf).
      product_type: 'Women: Tops',
      published_at: '2026-11-01T00:00:00Z',
      options: [{ name: 'Size' }],
      variants: ['S', 'M', 'L'].map((size) => ({ option1: size, available: true, price: '30.00' })),
      images: [{ src: 'https://cdn.shopify.com/a.jpg' }],
    })),
  });
const storeBody = { princesspolly: () => fixture('shopify-princesspolly.json'), edikted: () => fixture('shopify-edikted.json') };

/** Every address answering as on the day the fixtures were recorded. */
const healthy = () => ({
  [uniqlo.sizeChart]: reply(fixture('uniqlo-size-charts-E424873-000.json')),
  [uniqlo.details]: reply(fixture('uniqlo-details-E424873-000.json')),
  [service.sizeChart]: reply(fixture('uniqlo-size-charts-E424873-000.json')),
  [service.details]: reply(fixture('uniqlo-details-E424873-000.json')),
  [zaraSearch]: reply(fixture('zara-search-04174639.json')),
  [zaraGuide]: reply(fixture('zara-guide-616513993.json')),
  ...Object.fromEntries(
    HEALTH_BRANDS.map((brand) => [
      `${core.mainChart(brand).store}/products.json?limit=250&page=1`,
      reply((storeBody[brand] ?? fakeStore)()),
    ]),
  ),
});

/** A fake io over a table of answers; an address not in it doesn't answer. */
const io = (answers) => ({
  core,
  today: '2026-12-09',
  wait: async () => {},
  get: async (url) => answers[url] ?? noAnswer,
});

describe('health check', () => {
  it('checks every store the catalogue sync reads', async () => {
    const names = (await runChecks(io(healthy()))).map((r) => r.name);
    expect(names.slice(3)).toEqual(SYNC_BRANDS.map((brand) => `${brand} store (brand feed)`));
  });

  it('reads Uniqlo directly and through the fetch service', async () => {
    expect((await checkUniqlo(io(healthy()))).status).toBe('ok');
    expect((await checkUniqloService(io(healthy()))).status).toBe('ok');
  });

  it('calls Uniqlo turning the runner away blocked, but the fetch service doing so broken', async () => {
    const answers = { ...healthy(), [uniqlo.sizeChart]: reply('', 403), [service.sizeChart]: reply('', 403) };
    expect((await checkUniqlo(io(answers))).status).toBe('blocked');
    expect((await checkUniqloService(io(answers))).status).toBe('broken');
    expect((await checkUniqlo(io({ ...healthy(), [uniqlo.details]: noAnswer }))).status).toBe('blocked');
  });

  it('calls an answer the reader can no longer read broken', async () => {
    const answers = { ...healthy(), [uniqlo.sizeChart]: reply('{"status":"ok","result":{"sizeCharts":[]}}') };
    const result = await checkUniqlo(io(answers));
    expect(result.status).toBe('broken');
    expect(result.detail).toMatch(/reader says/);
  });

  it('asks for a new test product when Uniqlo no longer has it', async () => {
    const answers = { ...healthy(), [uniqlo.details]: reply(fixture('uniqlo-details-missing.json'), 404) };
    const result = await checkUniqlo(io(answers));
    expect(result.status).toBe('broken');
    expect(result.detail).toMatch(/UNIQLO_TEST_CODE/);
  });

  it('reads Zara, and calls Zara turning the runner away blocked', async () => {
    expect((await checkZara(io(healthy()))).status).toBe('ok');
    expect((await checkZara(io({ ...healthy(), [zaraSearch]: reply('Access denied', 403) }))).status).toBe('blocked');
    expect((await checkZara(io({ ...healthy(), [zaraGuide]: reply('', 429) }))).status).toBe('blocked');
  });

  it('asks for a new Zara test product when the search no longer finds it or it has no guide', async () => {
    const gone = await checkZara(io({ ...healthy(), [zaraSearch]: reply(fixture('zara-search-no-match.json')) }));
    expect([gone.status, gone.detail]).toEqual(['broken', expect.stringMatching(/ZARA_TEST_SEO_ID/)]);
    const noGuide = await checkZara(io({ ...healthy(), [zaraGuide]: reply(fixture('zara-guide-missing.json'), 404) }));
    expect([noGuide.status, noGuide.detail]).toEqual(['broken', expect.stringMatching(/ZARA_TEST_SEO_ID/)]);
  });

  it('reads a store, and calls a changed or empty answer broken', async () => {
    const url = `${core.mainChart('edikted').store}/products.json?limit=250&page=1`;
    expect((await checkStore('edikted', io(healthy()))).status).toBe('ok');
    expect((await checkStore('edikted', io({ [url]: reply('<html>') }))).status).toBe('broken');
    expect((await checkStore('edikted', io({ [url]: reply('{"products":[]}') }))).status).toBe('broken');
    const reshaped = { products: Array.from({ length: 20 }, (_, i) => ({ id: i, title: 'Top' })) };
    const result = await checkStore('edikted', io({ [url]: reply(JSON.stringify(reshaped)) }));
    expect([result.status, result.detail]).toEqual(['broken', expect.stringMatching(/^only 0 of 20 products understood/)]);
    expect((await checkStore('edikted', io({ [url]: reply('', 429) }))).status).toBe('blocked');
  });

  describe('a store’s page that is mostly sold out (Edikted, 26 Dec 2026: 14 of 250 to offer)', () => {
    const url = `${core.mainChart('edikted').store}/products.json?limit=250&page=1`;
    const [top, skort, ...accessories] = JSON.parse(fixture('shopify-edikted.json')).products;
    const soldOut = (piece) => ({ ...piece, variants: piece.variants.map((v) => ({ ...v, available: false })) });
    // Recorded pieces repeated: 14 on sale, 198 sold out, 38 accessories (13 of them arm cuffs, a word the reader doesn't know).
    const page = [
      ...Array(14).fill(top),
      ...Array(198).fill(soldOut(skort)),
      ...Array.from({ length: 38 }, (_, i) => accessories[i % accessories.length]),
    ];
    const check = (products) => checkStore('edikted', io({ [url]: reply(JSON.stringify({ products })) }));
    const eachVariant = (change) => page.map((p) => ({ ...p, variants: p.variants.map(change) }));

    it('is ok, and says why so few are on sale', async () => {
      const result = await check(page);
      expect([result.status, result.detail]).toEqual(['ok', '14 of 250 products read, 198 sold out, 25 not clothes, 13 left out for another reason']);
    });

    it('is ok with nothing but sold-out pieces and accessories', async () => {
      expect((await check(page.slice(14))).status).toBe('ok');
      expect((await check(Array(38).fill(accessories[1]))).status).toBe('ok');
    });

    it.each([
      ['stock no longer said', eachVariant(({ available: _, ...v }) => v)],
      ['stock said another way', eachVariant((v) => ({ ...v, available: v.available ? 'in_stock' : 'sold_out' }))],
      ['the size option renamed', page.map((p) => ({ ...p, options: p.options.map((o) => ({ ...o, name: `${o.name} (US)` })) }))],
      ['other size labels', eachVariant((v) => ({ ...v, option2: `EU ${v.option2}` }))],
      ['variants moved', page.map(({ variants, ...p }) => ({ ...p, items: variants }))],
      ['names moved', page.map(({ title, product_type, ...p }) => ({ ...p, title: 'Piece', name: title, category: product_type }))],
      ['photos moved', page.map(({ images, ...p }) => ({ ...p, media: images }))],
    ])('is still broken when its shape changes: %s', async (_what, products) => {
      const result = await check(products);
      expect([result.status, result.detail]).toEqual(['broken', expect.stringMatching(/^only 0 of \d+ products understood.*may have changed shape$/)]);
    });
  });

  it('fails the run only when something is broken', async () => {
    const all = await runChecks(io(healthy()));
    expect(all.map((r) => r.status)).toEqual(Array(3 + HEALTH_BRANDS.length).fill('ok'));
    expect(exitCode(all)).toBe(0);
    expect(annotationLines(all)).toEqual([]);

    const mixed = await runChecks(io({ ...healthy(), [zaraSearch]: reply('', 403), [service.details]: reply('', 502) }));
    expect(exitCode(mixed)).toBe(1);
    expect(annotationLines(mixed)).toEqual([
      expect.stringMatching(/^::error title=Uniqlo through the fetch service \(website\)::the details route answered 502$/),
      expect.stringMatching(/^::warning title=Zara \(phone\)::Zara's search answered 403$/),
    ]);
    expect(reportLines(mixed)[2]).toMatch(/^⚠️ Zara \(phone\)/);
    expect(exitCode(await runChecks(io({ ...healthy(), [zaraSearch]: reply('', 403) })))).toBe(0);
  });

  it('reads --summary', () => {
    expect(summaryPath(['node', 'x', '--summary', '/tmp/s.md'])).toBe('/tmp/s.md');
    expect(summaryPath(['node', 'x'])).toBeNull();
  });
});
