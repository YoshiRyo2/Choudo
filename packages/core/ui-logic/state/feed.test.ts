import { describe, expect, it } from 'vitest';
import { estimateBody } from '../../domain/body';
import type { BrandProduct } from '../../domain/links';
import { alsoFits, brandProductsFor, buildFeed, mixFeed, likedIds, outOfSizeLast, recordSwipe, unlike } from './feed';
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
      { id: 'passed-jeans' },
    ];
    // '' is no size at all: the piece isn't made big enough.
    const sizes: Record<string, string> = { 'edikted:1': 'M', 'edikted:2': 'M', 'princesspolly:1': '' };
    expect(ids(outOfSizeLast<{ id: string }, { id: string; sizesInStock: string[] }>(feed, (p) => sizes[p.id]!))).toEqual(['tee', 'edikted:2', 'passed-jeans', 'edikted:1', 'princesspolly:1']);
  });
});

describe('alsoFits', () => {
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
  const bustM = estimateBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 87 } });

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
