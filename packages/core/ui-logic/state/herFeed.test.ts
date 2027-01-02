import { expect, test } from 'vitest';
import type { BrandProduct } from '../../domain/links';
import { shopBody } from '../../domain/sizes';
import { herFeed, sawPiece, type HerFeedOptions } from './herFeed';

const body = shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } }); // M at Edikted, S at White Fox and Alo
const at = '2026-12-30T00:00:00.000Z';
/** `ed1`, `wf2`, `alo3`: the shop, and the day it came out. */
const piece = (id: string, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id,
  chartKey: id.startsWith('wf') ? 'whitefox' : id.startsWith('alo') ? 'alo' : 'edikted',
  handle: id,
  title: id,
  url: `https://example.com/${id}`,
  photos: [],
  price: null,
  kind: 'top',
  sizes: ['XS', 'S', 'M', 'L'],
  sizesInStock: ['XS', 'S', 'M', 'L'],
  publishedAt: `2026-12-${10 + Number(id.at(-1))}T00:00:00.000Z`,
  ...more,
});
const ids = (ps: readonly BrandProduct[], more: Partial<HerFeedOptions> = {}) =>
  herFeed(ps, { shops: ['edikted'], swipes: [], seen: [], body, ...more }).map((p) => p.id);
const ed = [1, 2, 3, 4, 5].map((n) => piece(`ed${n}`));

test('three of hers, newest first, then one from another shop', () => {
  expect(ids([...ed, piece('wf1'), piece('wf2'), piece('wf3')])).toEqual(['ed5', 'ed4', 'ed3', 'wf3', 'ed2', 'ed1', 'wf2', 'wf1']);
});

test('two shops of hers take turns', () => {
  expect(ids([piece('ed1'), piece('ed2'), piece('alo1'), piece('alo2')], { shops: ['edikted', 'alo'] })).toEqual(['ed2', 'alo2', 'ed1', 'alo1']);
});

test('no shop of hers: every shop takes turns', () => {
  expect(ids([piece('ed1'), piece('ed2'), piece('wf1')], { shops: [] })).toEqual(['ed2', 'wf1', 'ed1']);
});

test('left out: saved, sold out in her size, not made in it', () => {
  const pieces = [piece('ed1'), piece('ed2', { sizesInStock: ['L'] }), piece('ed3', { sizes: ['XS'], sizesInStock: ['XS'] }), piece('ed4')];
  expect(ids(pieces, { swipes: [{ garmentId: 'ed4', sizeShown: 'M', liked: true, at }] })).toEqual(['ed1']);
});

test('left out: one that only starts above her size, and may be loose', () => {
  expect(ids([piece('ed1'), piece('ed2', { sizes: ['L', 'XL'], sizesInStock: ['L', 'XL'] })])).toEqual(['ed1']);
});

test('seen pieces come after new ones, the longest ago first; an old pass counts as seen', () => {
  expect(ids(ed, { seen: ['ed4', 'ed5'], swipes: [{ garmentId: 'ed1', sizeShown: 'M', liked: false, at }] })).toEqual(['ed3', 'ed2', 'ed1', 'ed4', 'ed5']);
});

test('a kind we can’t size yet comes last', () => {
  expect(ids([piece('ed5', { kind: 'bottoms' }), piece('ed1')])).toEqual(['ed1', 'ed5']);
});

test('a kind we can’t size yet comes after the sized pieces she has seen, new ones first', () => {
  const pieces = [piece('ed1'), piece('ed2'), piece('ed3', { kind: 'bottoms' }), piece('ed4', { kind: 'bottoms' })];
  expect(ids(pieces, { seen: ['ed4', 'ed2'] })).toEqual(['ed1', 'ed2', 'ed3', 'ed4']);
});

test('a piece seen again moves to the end, and the list stays short', () => {
  expect(sawPiece(['a', 'b'], 'a')).toEqual(['b', 'a']);
  expect(sawPiece(Array.from({ length: 2000 }, (_, i) => `${i}`), 'x')).toHaveLength(2000);
  expect(sawPiece(Array.from({ length: 2000 }, (_, i) => `${i}`), 'x').at(-1)).toBe('x');
});
