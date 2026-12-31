import { describe, expect, it } from 'vitest';
import edikted from './__fixtures__/shopify-edikted.json';
import princessPolly from './__fixtures__/shopify-princesspolly.json';
import { pieceSizingOf } from './bodyChartFit';
import { BODY_CHARTS, type BodyChartKey } from './bodyCharts';
import generated from './brandProducts.generated.json';
import { DROP_REASONS, fromShopifyProduct, outboundUrl, productReading, readBrandProduct, readShopifyProduct } from './brandProducts';

const PP = BODY_CHARTS.princesspolly;
const ED = BODY_CHARTS.edikted;

interface Variant {
  size: string;
  available?: boolean;
  price?: string;
}

/** FAKE: a made-up product in the shape of Shopify's /products.json. */
function raw(handle: string, variants: Variant[], more: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 123,
    title: 'LUCKY ONE mini dress',
    handle,
    product_type: '',
    published_at: '2026-11-28T10:00:00-08:00',
    options: [{ name: 'Size', position: 1, values: variants.map((v) => v.size) }],
    variants: variants.map((v) => ({ option1: v.size, option2: null, option3: null, available: v.available ?? true, price: v.price ?? '52.00' })),
    images: [{ src: 'https://cdn.shopify.com/s/files/1/a.jpg' }],
    ...more,
  };
}

const DRESS = 'lucky-one-mini-dress-black';
const sizes = (...labels: string[]): Variant[] => labels.map((size) => ({ size }));

describe('real products (each store’s /products.json, 3 Dec 2026, without descriptions and tags)', () => {
  const outcome = (chart: typeof PP, products: readonly unknown[]) =>
    products.map((p) => {
      const read = readShopifyProduct(chart, p);
      return 'product' in read ? `${read.product.title}: ${read.product.kind}` : read.dropped;
    });

  it('Edikted: style-code handles, the size second; jewellery and a belt dropped', () => {
    expect(outcome(ED, edikted.products)).toEqual(['Darin Button Up Top: top', 'Double Belt Pleated Denim Micro Skort: bottoms', 'noKind', 'noKind', 'noKind']);
    expect(fromShopifyProduct(ED, edikted.products[0])).toMatchObject({ sizes: ['XS', 'S', 'M', 'L', 'XL'], sizesInStock: ['S'], price: { amount: 20 } });
  });

  it('Princess Polly: every piece kept, in US 0–12', () => {
    expect(outcome(PP, princessPolly.products)).toEqual([
      'Valleria Satin Racerback Top Cream: top',
      'Oscuro Longline Halter Mesh Corset Top Plum: top',
      'Allee Long Sleeve Fur Top Black: top',
      'Adelilah Strapless Satin Top Cream: top',
      'Bungala Cuffed Oversized Relaxed Pants Olive: bottoms',
    ]);
  });

  it('maps to these products', () => {
    expect([...edikted.products.map((p) => fromShopifyProduct(ED, p)), ...princessPolly.products.map((p) => fromShopifyProduct(PP, p))]).toMatchSnapshot();
  });
});

describe('fromShopifyProduct', () => {
  it('maps a product: store link, readable name, price, kind, published date in UTC', () => {
    expect(fromShopifyProduct(PP, raw(DRESS, sizes('US 2', 'US 4')))).toEqual({
      id: 'princesspolly:123',
      chartKey: 'princesspolly',
      handle: DRESS,
      title: 'Lucky One Mini Dress',
      url: `https://us.princesspolly.com/products/${DRESS}`,
      photos: ['https://cdn.shopify.com/s/files/1/a.jpg'],
      price: { amount: 52, currency: 'USD' },
      sizes: ['US 2', 'US 4'],
      sizesInStock: ['US 2', 'US 4'],
      kind: 'dress',
      publishedAt: '2026-11-28T18:00:00.000Z',
    });
  });

  it('keeps sizes in stock only, in the chart’s order', () => {
    const product = raw(DRESS, [{ size: 'L' }, { size: 'S', available: false }, { size: 'XS' }]);
    expect(fromShopifyProduct(ED, product)?.sizesInStock).toEqual(['XS', 'L']);
    expect(fromShopifyProduct(ED, product)?.sizes).toEqual(['XS', 'S', 'L']);
  });

  it('finds the size option wherever it sits, whatever its case', () => {
    const product = raw(DRESS, [], {
      options: [{ name: 'Color' }, { name: 'SIZE' }],
      variants: [{ option1: 'Black', option2: 'M', available: true, price: '30.00' }],
    });
    expect(fromShopifyProduct(ED, product)?.sizesInStock).toEqual(['M']);
  });

  it('takes the first three https photos, in order', () => {
    const images = ['https://a.test/1.jpg', 'http://a.test/2.jpg', 'https://a.test/3.jpg', 'https://a.test/4.jpg', 'https://a.test/5.jpg'].map((src) => ({ src }));
    expect(fromShopifyProduct(ED, raw(DRESS, sizes('M'), { images }))?.photos).toEqual(['https://a.test/1.jpg', 'https://a.test/3.jpg', 'https://a.test/4.jpg']);
  });

  it('gives no price rather than a wrong one', () => {
    expect(fromShopifyProduct(ED, raw(DRESS, [{ size: 'M', price: 'soon' }]))?.price).toBeNull();
  });
});

describe('a handle that’s only a style code (Edikted)', () => {
  const code = (title: string, product_type = '') => raw('s19743_burgundy', sizes('S', 'M'), { title, product_type });

  it.each([
    ['Lace mini dress', '', 'dress'],
    ['Washed jeans', 'Denim', 'bottoms'],
    // The type before the title: "short" here isn't shorts.
    ['Arlo short sleeve', 'Tops', 'top'],
  ])('"%s" (%s) → %s', (title, type, kind) => {
    expect(fromShopifyProduct(ED, code(title, type))?.kind).toBe(kind);
  });

  it('an accessory by its title is dropped', () => {
    expect(readShopifyProduct(ED, code('Mini shoulder bag'))).toEqual({ dropped: 'noKind' });
  });
});

describe('what never reaches the feed', () => {
  it('no size option at all (one size)', () => {
    const product = raw(DRESS, [], { options: [{ name: 'Title' }], variants: [{ option1: 'Default Title', available: true, price: '10.00' }] });
    expect(readShopifyProduct(ED, product)).toEqual({ dropped: 'noSize' });
    expect(fromShopifyProduct(ED, product)).toBeNull();
  });

  it('only sold-out sizes', () => {
    expect(readShopifyProduct(ED, raw(DRESS, [{ size: 'S', available: false }, { size: 'M', available: false }]))).toEqual({ dropped: 'soldOut' });
  });

  it.each([
    ['a bare number for "US 2"', PP, ['2', '4']],
    ['two sizes in one', ED, ['XS/S', 'M/L']],
    ['one label that isn’t the chart’s among ones that are', ED, ['S', 'M', '2X']],
  ] as const)('size labels that don’t match the chart: %s', (_what, chart, labels) => {
    expect(readShopifyProduct(chart, raw(DRESS, sizes(...labels)))).toEqual({ dropped: 'labelMismatch' });
  });

  it.each(['gift-card', 'everyday-sneakers-white', 'gold-hoop-earrings'])('not clothes: %s', (handle) => {
    expect(readShopifyProduct(ED, raw(handle, sizes('S', 'M')))).toEqual({ dropped: 'noKind' });
  });

  // pieceKindOf finds a piece's word in these ("mini", "jean", "top", "knit"), but they aren't one.
  it.each([
    ['mini-shoulder-bag-black', ''],
    ['shoulder-bag-mini', ''],
    ['jean-belt-brown', ''],
    ['top-handle-bag', ''],
    ['knit-beanie-cream', ''],
    ['knit-headband-cream', ''],
    ['knit-mittens', ''],
    ['mini-tote', ''],
    ['mini-hair-clip', ''],
    ['frosty-pet-sweater', 'Pet Clothes'],
    ['mini-bow-cream', 'Accessories'],
    ['knit-ballet-pink', 'Shoes'],
  ])('an accessory named like clothes: %s %s', (handle, product_type) => {
    expect(readShopifyProduct(ED, raw(handle, sizes('S', 'M'), { product_type }))).toEqual({ dropped: 'noKind' });
  });

  it.each([
    ['boot-cut-jeans-blue', 'bottoms'],
    ['cap-sleeve-top-white', 'top'],
  ])('clothes named with an accessory’s word stay: %s', (handle, kind) => {
    expect(fromShopifyProduct(ED, raw(handle, sizes('S', 'M')))?.kind).toBe(kind);
  });

  it.each([null, undefined, 3, 'text', [], {}, { id: 1, handle: DRESS }, { ...raw(DRESS, sizes('M')), variants: 'none' }])('odd input never throws: %j', (input) => {
    expect(fromShopifyProduct(ED, input)).toBeNull();
  });
});

describe('outboundUrl', () => {
  it('is the plain product link while no brand has an affiliate program (affiliate.test.ts covers tagged links)', () => {
    expect(outboundUrl({ url: 'https://edikted.com/products/x', chartKey: 'edikted' })).toBe('https://edikted.com/products/x');
  });
});

describe('readBrandProduct: each brand’s products, read with the chart their sizes use', () => {
  interface Row {
    labels: string[];
    option?: string;
    type?: string;
    tags?: string[] | string;
    available?: boolean;
    more?: Record<string, unknown>;
  }
  /** FAKE: a made-up product in the shape each store's /products.json records (option names, labels, product types, tags). */
  const row = (handle: string, { labels, option = 'Size', type = '', tags = [], available = true, more = {} }: Row) => ({
    ...raw(handle, labels.map((size) => ({ size, available }))),
    id: 4242,
    product_type: type,
    tags,
    options: [{ name: option, position: 1, values: labels }],
    ...more,
  });
  const read = (brand: Parameters<typeof readBrandProduct>[0], r: unknown) => {
    const out = readBrandProduct(brand, r);
    return 'product' in out ? out.product : out.dropped;
  };

  it('Princess Polly: letters read with the letter chart, US sizes with the US chart; the id stays princesspolly:<id>', () => {
    expect(read('princesspolly', row(DRESS, { labels: ['L/XL', 'XS/S', 'S/M', 'M/L'] }))).toMatchObject({
      id: 'princesspolly:4242',
      chartKey: 'princesspolly-letters',
      sizes: ['XS/S', 'S/M', 'M/L', 'L/XL'],
      price: { amount: 52, currency: 'USD' },
    });
    expect(read('princesspolly', row(DRESS, { labels: ['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12'] }))).toMatchObject({
      id: 'princesspolly:4242',
      chartKey: 'princesspolly',
    });
    expect(read('princesspolly', row('chain-belt-gold', { labels: ['S/M', 'M/L', 'L/XL'] }))).toBe('noKind');
    expect(read('princesspolly', row(DRESS, { labels: ['XS', 'S', 'M', 'L'] }))).toBe('labelMismatch');
  });

  it('a sold-out letter-sized piece is soldOut, not labelMismatch (the furthest any chart got)', () => {
    expect(read('princesspolly', row(DRESS, { labels: ['XS/S', 'S/M'], available: false }))).toBe('soldOut');
  });

  it('Oh Polly: "US Size" 0–14 with the numeric chart, "Size" XXS–XXL with the alpha chart', () => {
    expect(read('ohpolly', row('x-mini-dress', { labels: ['0', '2', '4', '6', '8', '10', '12', '14'], option: 'US Size' }))).toMatchObject({
      id: 'ohpolly:4242',
      chartKey: 'ohpolly',
      url: 'https://us.ohpolly.com/products/x-mini-dress',
    });
    expect(read('ohpolly', row('x-mini-dress', { labels: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'] }))).toMatchObject({ chartKey: 'ohpolly-alpha' });
    expect(read('ohpolly', row('x-mini-dress', { labels: ['XS/S', 'M/L'] }))).toBe('labelMismatch');
  });

  it('Oh Polly: cup-sized pieces and swim are skipped, never sized; skirts are not', () => {
    const cup = row('x-corset-top', {
      labels: ['XS', 'S'],
      more: { options: [{ name: 'Size', position: 1, values: ['XS', 'S'] }, { name: 'Cup Size', position: 2, values: ['B', 'C'] }] },
    });
    expect(read('ohpolly', cup)).toBe('skipped');
    expect(read('ohpolly', row('x-bikini-top', { labels: ['XS', 'S'], type: 'Swim' }))).toBe('skipped');
    expect(read('ohpolly', row('x-midi-skirt', { labels: ['XS', 'S'], type: 'Skirts' }))).toMatchObject({ chartKey: 'ohpolly-alpha', kind: 'bottoms' });
  });

  it('Alo: women’s pieces by the chart; men’s skipped', () => {
    const tank = read('alo', row('w2791r-ribbed-delicate-lounge-tank-taupe', { labels: ['XXS', 'XS', 'S', 'M', 'L'], type: 'Women:Tops:Tanks' }));
    expect(tank).toMatchObject({ id: 'alo:4242', chartKey: 'alo', kind: 'top', url: 'https://www.aloyoga.com/products/w2791r-ribbed-delicate-lounge-tank-taupe' });
    expect(read('alo', row('m1234-conquer-tee', { labels: ['S', 'M'], type: 'Men:Tops' }))).toBe('skipped');
  });

  // Handles, types and tags from Alo's list, 24 Dec 2026: all listed for women, in sizes its women's chart has.
  it.each([
    ['a men’s piece listed again for women', 'm3245r-double-take-hoodie-dune-grass-womens'],
    ['a unisex piece', 'u3041rg-accolade-full-zip-hoodie-gravel'],
  ])('Alo: %s is skipped by its style code, without a tag', (_what, handle) => {
    expect(read('alo', row(handle, { labels: ['S', 'M', 'L', 'XL', '2XL'], type: 'Women:Outerwear:Coverups:Hoodies' }))).toBe('skipped');
  });

  it('Alo: an accessory, whose code says neither, is still not clothes', () => {
    const scrunchie = row('a0290u-fresh-mini-scrunchie-3-pack-navy', { labels: ['S'], type: 'Women:Accessories:Hair Management:Hair Ties' });
    expect(read('alo', scrunchie)).toBe('noKind');
  });

  it('Alo: a unisex piece under an old women’s code is skipped by its tag', () => {
    const hoodie = (tags: Row['tags']) =>
      read('alo', row('w3550rg-accolade-hoodie-black', { labels: ['XS', 'S', 'M', 'L', 'XL'], type: 'Women:Outerwear:Coverups:Hoodies', tags }));
    expect(hoodie(['BR:unisex', 'Hoodies'])).toBe('skipped');
    expect(hoodie(['BR:Unisex'])).toBe('skipped');
    expect(hoodie('Hoodies, Unisex:DuplicateSKU')).toBe('skipped');
    expect(hoodie(['Hoodies'])).toMatchObject({ chartKey: 'alo', kind: 'top' });
  });

  it('White Fox: single sizes by the chart; dual sizes and intimates left out', () => {
    expect(read('whitefox', row('x-maxi-dress', { labels: ['XXS', 'XS', 'S', 'M', 'L', 'XL'] }))).toMatchObject({ chartKey: 'whitefox', kind: 'dress' });
    expect(read('whitefox', row('x-oversized-hoodie', { labels: ['XS/S', 'S/M'] }))).toBe('labelMismatch');
    expect(read('whitefox', row('x-lace-bodysuit', { labels: ['XS', 'S'], type: 'Intimates' }))).toBe('skipped');
  });

  it('White Fox: a handle that says men’s is skipped; one it only tags mens, in its women’s sizes, stays', () => {
    expect(read('whitefox', row('longline-tee-black-mens', { labels: ['S', 'M'] }))).toBe('skipped');
    const sweatpants = row('offstage-sweatpants-amazon', { labels: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'], type: 'Pants', tags: ['mens'] });
    expect(read('whitefox', sweatpants)).toMatchObject({ chartKey: 'whitefox', kind: 'bottoms' });
  });

  it('Meshki: XXS–3XL by its chart (option "SIZE" in capitals too); swim, intimates and shoes left out', () => {
    expect(read('meshki', row('x-satin-maxi-dress', { labels: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'], option: 'SIZE' }))).toMatchObject({ chartKey: 'meshki', kind: 'dress' });
    expect(read('meshki', row('x-bikini-top', { labels: ['XS', 'S'], type: 'Swimwear' }))).toBe('skipped');
    expect(read('meshki', row('x-lace-bodysuit', { labels: ['XS', 'S'], type: 'Intimates' }))).toBe('skipped');
    expect(read('meshki', row('x-wrap-mini-skirt', { labels: ['ONE SIZE'] }))).toBe('labelMismatch');
  });

  it('Edikted reads as before, under its own key', () => {
    expect(read('edikted', edikted.products[0])).toMatchObject({ chartKey: 'edikted', sizes: ['XS', 'S', 'M', 'L', 'XL'] });
    expect(DROP_REASONS).toEqual(['noKind', 'skipped', 'noSize', 'labelMismatch', 'soldOut', 'unreadable']);
  });
});

describe('productReading: whether the reader understood a product, for the health check', () => {
  const [top] = edikted.products;
  const reading = (more: Record<string, unknown>) => productReading('edikted', { ...top, ...more });
  const soldOut = top!.variants.map((v) => ({ ...v, available: false }));

  it('a product the feed can offer is read', () => {
    expect(reading({})).toBe('read');
  });

  it('a piece whose every variant says it’s unavailable is sold out', () => {
    expect(reading({ variants: soldOut })).toBe('soldOut');
  });

  it.each([
    ['gone', undefined],
    ['text', 'true'],
  ])('a piece whose stock is %s is unclear, though the feed drops it as sold out', (_what, available) => {
    const variants = top!.variants.map((v) => ({ ...v, available }));
    expect(readBrandProduct('edikted', { ...top, variants })).toEqual({ dropped: 'soldOut' });
    expect(reading({ variants })).toBe('unclear');
  });

  it('an accessory’s word, in its type, handle or title, says it isn’t clothes', () => {
    const [, , armCuff, bracelet, belt] = edikted.products;
    expect([bracelet, belt].map((p) => productReading('edikted', p))).toEqual(['notClothes', 'notClothes']);
    // Not on our list of words: dropped all the same, but not recognised.
    expect(productReading('edikted', armCuff)).toBe('unclear');
    expect(reading({ product_type: 'Unpublished', title: 'Rhinestone Linked Rings' })).toBe('notClothes');
  });

  it('a name no word of ours is in is unclear, not "not clothes"', () => {
    expect(reading({ product_type: '', title: 'Piece 7' })).toBe('unclear');
  });

  it('a renamed size option, unknown sizes or a missing field is unclear', () => {
    expect(reading({ options: [{ name: 'Color' }, { name: 'Fit' }] })).toBe('unclear');
    expect(reading({ variants: soldOut.map((v) => ({ ...v, option2: '38' })) })).toBe('unclear');
    expect(reading({ images: undefined })).toBe('unclear');
    expect(productReading('edikted', null)).toBe('unclear');
  });

  it('a skipped piece is unclear: a changed type would skip everything too', () => {
    expect(productReading('alo', { ...top, product_type: 'Tops' })).toBe('unclear');
  });
});

describe('the committed catalogue (brandProducts.generated.json)', () => {
  it('holds only pieces in the sizes its brand’s chart measures', () => {
    const others = generated.products.filter((p) => {
      const { brand, sizing } = BODY_CHARTS[p.chartKey as BodyChartKey];
      return pieceSizingOf({ chart: brand, handle: p.handle }) !== sizing;
    });
    expect(others.map((p) => p.handle)).toEqual([]);
  });
});
