import { describe, expect, it } from 'vitest';
import type { BrandProduct } from '../../domain/links';
import { shopBody } from '../../domain/sizes';
import { alsoFits, betterFits, brandProductsFor, buildFeed, catalogueMatch, mixFeed, likedIds, outOfSizeLast, recordSwipe, similarForLess, unlike } from './feed';
import type { Swipe } from './stored';

const garments = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
const swipe = (garmentId: string, liked: boolean, at: string): Swipe => ({ garmentId, sizeShown: 'M', liked, at });

describe('recordSwipe', () => {
  it('keeps one swipe per garment, the newest', () => {
    const once = recordSwipe([], swipe('a', false, '2026-01-01'));
    const twice = recordSwipe(once, swipe('a', true, '2026-01-02'));
    expect(twice).toEqual([swipe('a', true, '2026-01-02')]);
  });
});

describe('unlike', () => {
  it('turns a like into a pass, keeping the size shown', () => {
    const liked = [{ ...swipe('a', true, '2026-01-01'), sizeShown: 'L' }];
    expect(unlike(liked, 'a', '2026-01-05')).toEqual([{ garmentId: 'a', sizeShown: 'L', liked: false, at: '2026-01-05' }]);
  });

  it('leaves passes and unknown garments alone', () => {
    const passed = [swipe('a', false, '2026-01-01')];
    expect(unlike(passed, 'a', '2026-01-05')).toBe(passed);
    expect(unlike(passed, 'zzz', '2026-01-05')).toBe(passed);
  });
});

describe('likedIds', () => {
  it('lists liked garments, newest first', () => {
    const swipes = [swipe('a', true, '2026-01-01'), swipe('b', false, '2026-01-02'), swipe('c', true, '2026-01-03')];
    expect(likedIds(swipes)).toEqual(['c', 'a']);
  });
});

describe('buildFeed', () => {
  it('shows everything in catalogue order before any swipes', () => {
    expect(buildFeed(garments, []).map((g) => g.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('puts unseen first, then passed oldest-first, and leaves liked out', () => {
    const swipes = [swipe('a', false, '2026-01-03'), swipe('b', true, '2026-01-01'), swipe('c', false, '2026-01-02')];
    expect(buildFeed(garments, swipes).map((g) => g.id)).toEqual(['d', 'c', 'a']);
  });

  it('is empty once everything is liked', () => {
    const swipes = garments.map((g) => swipe(g.id, true, '2026-01-01'));
    expect(buildFeed(garments, swipes)).toEqual([]);
  });

  it('ignores swipes on garments no longer in the catalogue', () => {
    expect(buildFeed(garments, [swipe('gone', false, '2026-01-01')]).map((g) => g.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('brand products in the feed', () => {
  const products = [
    { id: 'edikted:1', chartKey: 'edikted', publishedAt: '2026-11-01T00:00:00.000Z' },
    { id: 'edikted:2', chartKey: 'edikted', publishedAt: '2026-11-05T00:00:00.000Z' },
    { id: 'princesspolly:1', chartKey: 'princesspolly', publishedAt: '2026-10-01T00:00:00.000Z' },
  ] as const;
  const garments = [{ id: 'tee' }, { id: 'jeans' }, { id: 'hoodie' }];
  const ids = (list: readonly { id: string }[]) => list.map((i) => i.id);

  it('a men’s body sees them only with "all": the charts are women’s', () => {
    expect(brandProductsFor(products, 'mens', 'matching')).toEqual([]);
    expect(brandProductsFor(products, 'mens', 'all')).toHaveLength(3);
    expect(brandProductsFor(products, 'womens', 'matching')).toHaveLength(3);
  });

  it('takes turns: a garment, then one of each brand, newest first', () => {
    expect(ids(mixFeed(garments, products))).toEqual(['tee', 'edikted:2', 'princesspolly:1', 'jeans', 'edikted:1', 'hoodie']);
  });

  it('takes turns by brand: a brand’s two charts share one turn', () => {
    const pp = [
      { id: 'princesspolly:7', chartKey: 'princesspolly-letters', publishedAt: '2026-11-06T00:00:00.000Z' },
      ...products,
    ] as const;
    expect(ids(mixFeed(garments, pp))).toEqual(['tee', 'princesspolly:7', 'edikted:2', 'jeans', 'princesspolly:1', 'edikted:1', 'hoodie']);
  });

  it('without brand products the catalogue stays as it is', () => {
    expect(mixFeed(garments, [])).toEqual(garments);
  });

  it('swipes work on them as on garments', () => {
    const swipes = [
      { garmentId: 'edikted:2', sizeShown: 'M', liked: true, at: '2026-12-01T00:00:00.000Z' },
      { garmentId: 'tee', sizeShown: 'M', liked: false, at: '2026-12-01T00:00:00.000Z' },
    ];
    expect(ids(buildFeed<{ id: string }>(mixFeed(garments, products), swipes))).toEqual(['princesspolly:1', 'jeans', 'edikted:1', 'hoodie', 'tee']);
  });

  it('products you can’t get in your size come after every other card, passed ones too', () => {
    const feed = [
      { id: 'edikted:1', sizesInStock: ['S'] },
      { id: 'tee' },
      { id: 'edikted:2', sizesInStock: ['S', 'M'] },
      { id: 'princesspolly:1', sizesInStock: ['US 2'] },
      { id: 'alo:1', sizesInStock: ['S'] },
      { id: 'passed-jeans' },
    ];
    // '' is no size at all: the piece isn't made big enough. null: we can't size it yet, so it keeps its place.
    const sizes: Record<string, string | null> = { 'edikted:1': 'M', 'edikted:2': 'M', 'princesspolly:1': '', 'alo:1': null };
    expect(ids(outOfSizeLast<{ id: string }, { id: string; sizesInStock: string[] }>(feed, (p) => sizes[p.id]!))).toEqual([
      'tee',
      'edikted:2',
      'alo:1',
      'passed-jeans',
      'edikted:1',
      'princesspolly:1',
    ]);
  });
});

/** FAKE: made-up tops, sized by Edikted's real chart. */
const product = (n: number, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: `edikted:${n}`,
  chartKey: 'edikted',
  handle: `top-${n}`,
  title: `Top ${n}`,
  url: `https://edikted.com/products/top-${n}`,
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: null,
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['M'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
  ...more,
});

describe('alsoFits', () => {
  const bustM = shopBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 87 } });

  it('other pieces of the same kind you can buy in your size, in order, three at most', () => {
    const candidates = [
      product(9),
      product(1),
      product(2, { kind: 'dress' }),
      product(3, { sizesInStock: ['L'] }),
      // Bigger than it comes in: no size.
      product(4, { sizes: ['XS', 'S'], sizesInStock: ['XS', 'S'] }),
      product(8),
      product(7),
      product(6),
    ];
    expect(alsoFits(product(1), candidates, bustM).map((p) => p.id)).toEqual(['edikted:9', 'edikted:8', 'edikted:7']);
  });

  it('leaves out pieces that may be loose', () => {
    expect(alsoFits(product(1), [product(2, { sizes: ['L', 'XL'], sizesInStock: ['L', 'XL'] }), product(3)], bustM).map((p) => p.id)).toEqual(['edikted:3']);
  });
});

describe('betterFits', () => {
  const dress = (n: number, more: Partial<BrandProduct> = {}) => product(n, { kind: 'dress', sizesInStock: ['S', 'M', 'L'], ...more });
  const body = (chestCm: number, waistCm: number, hipsCm: number) =>
    shopBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm, waistCm, hipsCm } });
  const allM = body(87, 71, 96);
  const pasted = { chartKey: 'edikted', handle: 'top-1', kind: 'dress' } as const;
  const ids = (candidates: BrandProduct[], model = allM) => betterFits(pasted, candidates, model).map((p) => p.id);

  it('others of the same kind that fit in one size, in order, four at most', () => {
    const candidates = [
      dress(9),
      // The pasted piece itself.
      dress(1),
      product(2),
      dress(3, { sizesInStock: ['S', 'L'] }),
      // May be loose, then too small.
      dress(4, { sizes: ['L', 'XL'], sizesInStock: ['L', 'XL'] }),
      dress(5, { sizes: ['XS', 'S'], sizesInStock: ['XS', 'S'] }),
      dress(8),
      dress(7),
      dress(6),
      dress(10),
    ];
    expect(ids(candidates)).toEqual(['edikted:9', 'edikted:8', 'edikted:7', 'edikted:6']);
  });

  it('the same handle at another brand isn’t the pasted piece', () => {
    expect(ids([dress(1, { id: 'princesspolly:1', chartKey: 'princesspolly', sizes: ['US 4'], sizesInStock: ['US 4'] })], body(86.4, 68.6, 94))).toEqual(['princesspolly:1']);
  });

  it('nothing when every candidate splits your measurements too', () => {
    expect(ids([dress(2), dress(3)], body(87, 71, 100))).toEqual([]);
    expect(ids([])).toEqual([]);
  });
});

describe('catalogueMatch', () => {
  it('the same brand’s product with that handle, or none', () => {
    const candidates = [product(1, { chartKey: 'princesspolly' }), product(2), product(1)];
    expect(catalogueMatch({ chartKey: 'edikted', handle: 'top-1' }, candidates)).toBe(candidates[2]);
    expect(catalogueMatch({ chartKey: 'edikted', handle: 'top-9' }, candidates)).toBeNull();
  });

  it('matches by brand: a pasted Princess Polly link finds its letter-sized product; another brand’s same handle doesn’t', () => {
    const letters = product(1, { id: 'princesspolly:1', chartKey: 'princesspolly-letters', handle: 'h' });
    expect(catalogueMatch({ chartKey: 'princesspolly', handle: 'h' }, [letters])).toBe(letters);
    expect(catalogueMatch({ chartKey: 'princesspolly', handle: 'h' }, [product(1, { handle: 'h' })])).toBeNull();
  });
});

describe('similarForLess', () => {
  const bustM = shopBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 87 } });
  const usd = (amount: number) => ({ price: { amount, currency: 'USD' } });
  const item = product(1, usd(100));
  const ids = (candidates: BrandProduct[], from = item, model = bustM) => similarForLess(from, candidates, model).map((p) => p.id);

  it('at least 20% cheaper, closest in price first, three at most', () => {
    const candidates = [product(2, usd(30)), product(3, usd(80)), product(4, usd(80.01)), product(5, usd(55)), product(6, usd(70)), item];
    expect(ids(candidates)).toEqual(['edikted:3', 'edikted:6', 'edikted:5']);
  });

  it('same kind and same type only', () => {
    expect(ids([product(2, { ...usd(50), kind: 'dress' }), product(3, { ...usd(50), title: 'Lace Corset' }), product(4, usd(50))])).toEqual(['edikted:4']);
  });

  it('only pieces you can buy in your size', () => {
    expect(
      ids([
        product(2, { ...usd(50), sizesInStock: ['L'] }),
        product(3, { ...usd(50), sizes: ['L', 'XL'], sizesInStock: ['L', 'XL'] }),
        product(4, { ...usd(50), sizes: ['XS', 'S'], sizesInStock: ['XS', 'S'] }),
      ]),
    ).toEqual([]);
  });

  it('nothing without two prices in the same currency', () => {
    expect(ids([product(2, usd(50))], product(1))).toEqual([]);
    expect(ids([product(2), product(3, { price: { amount: 50, currency: 'GBP' } })])).toEqual([]);
  });

  it('a dress or bottoms whose name doesn’t say what it is has nothing similar; a plain top does', () => {
    const overalls = product(1, { ...usd(85), kind: 'dress', title: 'Chasing Sun Denim Overalls Washed Brown', handle: 'overalls' });
    expect(ids([product(2, { ...usd(61.6), kind: 'dress', title: 'Kat Leopard Print Satin Effect Dress', handle: 'kat' })], overalls)).toEqual([]);
    expect(ids([product(2, usd(50))])).toEqual(['edikted:2']);
  });

  it('nothing for a body no piece comes in', () => {
    const bigger = shopBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 140 } });
    expect(ids([product(2, usd(50))], item, bigger)).toEqual([]);
  });
});

describe('a kind we can’t size yet', () => {
  /** A bust and nothing else: no dress or bottoms can be sized. */
  const bustOnly = shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } });
  const priced = (n: number, amount: number, more: Partial<BrandProduct>) => product(n, { price: { amount, currency: 'USD' }, sizesInStock: ['XS', 'S', 'M', 'L', 'XL'], ...more });

  it.each([
    ['dress', { kind: 'dress', title: 'Lace Mini Dress' }],
    ['bottoms', { kind: 'bottoms', title: 'Lace Skirt' }],
  ] as const)('%s: never suggested as a fit', (_, more) => {
    const [item, cheaper] = [priced(1, 100, more), priced(2, 50, more)];
    expect(alsoFits(item, [cheaper], bustOnly)).toEqual([]);
    expect(betterFits(item, [cheaper], bustOnly)).toEqual([]);
    expect(similarForLess(item, [cheaper], bustOnly)).toEqual([]);
    // The same pieces, once the hips are known.
    const sized = shopBody({ bodyType: 'womens', overrides: { chestCm: 87, hipsCm: 96 } });
    for (const pick of [alsoFits, betterFits, similarForLess]) expect(pick(item, [cheaper], sized)).toEqual([cheaper]);
  });
});

describe('a size she called loose', () => {
  const loose = (size: string) => shopBody({ bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size, fit: 'loose' }] });
  const all = ['XS', 'S', 'M', 'L', 'XL'];
  const priced = (n: number, amount: number, sizes = all) => product(n, { price: { amount, currency: 'USD' }, sizes, sizesInStock: sizes });

  it.each([
    ['the piece starts at it', loose('M'), ['M', 'L', 'XL']],
    ['it’s the shop’s smallest', loose('XS'), all],
  ])('%s: never suggested as a fit', (_, body, sizes) => {
    const [item, cheaper] = [priced(1, 100, sizes), priced(2, 50, sizes)];
    for (const pick of [alsoFits, betterFits, similarForLess]) expect(pick(item, [cheaper], body)).toEqual([]);
  });

  it('a piece that comes a size down still is', () => {
    const [item, cheaper] = [priced(1, 100), priced(2, 50)];
    for (const pick of [alsoFits, betterFits, similarForLess]) expect(pick(item, [cheaper], loose('M'))).toEqual([cheaper]);
  });
});
