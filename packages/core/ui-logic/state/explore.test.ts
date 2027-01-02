import { expect, test } from 'vitest';
import type { BrandProduct } from '../../domain/links';
import { shopBody } from '../../domain/sizes';
import { hasWord, wallPieces, wordsFor, type ExploreWord } from './explore';

const named = (title: string, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: title, chartKey: 'edikted', handle: 'h', title, url: 'https://example.com', photos: [], price: { amount: 60, currency: 'USD' },
  kind: 'top', sizes: ['S', 'M'], sizesInStock: ['S', 'M'], publishedAt: '2026-12-01T00:00:00.000Z', ...more,
});
const finds = (word: ExploreWord, title: string, more?: Partial<BrandProduct>) => hasWord(named(title, more), word);

// Real names from the catalogue.
test.each(['Haizley Floral Lace Corset', 'Embellished Mini Dress In Gold', 'Wynni Satin Low Back Maxi Dress Black', 'Main Event Sequin Mini Dress Leopard', 'Open Arms Strapless Bustier Zebra'])('going out: %s', (t) => expect(finds('out', t)).toBe(true));
test.each(['Metallic Break Line Trench - Silver Metallic', 'Embellished Bralette In Soft Pink Ombre', 'Alliana Satin Effect Pants', 'Semi-Sheer Golden Hour Button Down Long Sleeve - Navy', 'Airlift Mesh Cropped Tempo Tank - Black'])('not going out: %s', (t) => expect(finds('out', t)).toBe(false));
test('Alo’s pieces are never going out', () => expect(finds('out', 'Satin Corset', { chartKey: 'alo' })).toBe(false));
test.each(['Modal Lace-Trim Midaxi Dress In Butter', 'Laely Lacey Satin Effect Strapless Top', 'Just A Girl Satin Top Black'])('lace and satin: %s', (t) => expect(finds('lace', t)).toBe(true));
test.each(['Pinstripe Side Lace Up Corset', 'Halterneck Lace-Up Bubble Hem Corset Micro Mini Dress In Butter Yellow', 'Side Lace-Ups Top'])('laces aren’t lace: %s', (t) => expect(finds('lace', t)).toBe(false));
test.each(['Annette Oversized Hoodie', 'Offstage Sweatpants Shadow', 'Harlee Mini Sweat Shorts', 'Supernatural Sweater Cardigan - Navy', 'Accolade Sweat Short', 'Harlee Sweat-Shorts', 'Harlee Sweatshorts', 'Offstage Sweatsuit'])('cozy: %s', (t) => expect(finds('cozy', t)).toBe(true));
test.each(['Kolumbia Low Rise Jort Cream', 'Bev Stretchy Denim Micro Skirt', 'Totti Jean Washed Lemon'])('denim: %s', (t) => expect(finds('denim', t)).toBe(true));
test('a bikini printed like denim isn’t', () => expect(finds('denim', 'Denim Printed Triangle Bikini Top')).toBe(false));
test.each(['Satin Leggings', 'Satin Bikinis', 'Satin Bras', 'Satin Bralettes', 'Satin Bikes', 'Satin Bikers'])('activewear in the plural is neither going out nor lace and satin: %s', (t) => {
  expect(finds('out', t)).toBe(false);
  expect(finds('lace', t)).toBe(false);
});
test('denim leggings aren’t denim', () => expect(finds('denim', 'Denim Leggings')).toBe(false));
test('under $50: in dollars, and under, not at', () => {
  expect(finds('under50', 'a', { price: { amount: 49.99, currency: 'USD' } })).toBe(true);
  expect(finds('under50', 'a', { price: { amount: 50, currency: 'USD' } })).toBe(false);
  expect(finds('under50', 'a', { price: { amount: 30, currency: 'GBP' } })).toBe(false);
  expect(finds('under50', 'a', { price: null })).toBe(false);
});
test('a kind is its own word, and everything has all', () => {
  expect(finds('dress', 'a', { kind: 'dress' })).toBe(true);
  expect(finds('top', 'a', { kind: 'dress' })).toBe(false);
  expect(finds('all', 'a')).toBe(true);
});
test('a word needs six pieces; Everything is always there', () => {
  const tops = Array.from({ length: 6 }, (_, i) => named(`Top ${i}`));
  expect(wordsFor(tops).map((w) => w.value)).toEqual(['all', 'top']);
  expect(wordsFor(tops.slice(1)).map((w) => w.value)).toEqual(['all']);
  expect(wordsFor([]).map((w) => w.value)).toEqual(['all']);
});
test('the wall is every shop in turn, without saved ones, what we can’t size last', () => {
  const body = shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } }); // M at Edikted, S at White Fox
  const wall = wallPieces(
    [named('e1'), named('e2'), named('pants', { kind: 'bottoms' }), named('w1', { chartKey: 'whitefox' }), named('saved'), named('gone', { sizesInStock: ['S'] })],
    { swipes: [{ garmentId: 'saved', sizeShown: 'M', liked: true, at: '2026-12-30T00:00:00.000Z' }], body },
  );
  expect(wall.map((p) => p.id)).toEqual(['e1', 'w1', 'e2', 'pants']);
});
