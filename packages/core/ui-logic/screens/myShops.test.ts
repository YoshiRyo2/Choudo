import { expect, test } from 'vitest';
import type { BrandKey, PieceKind } from '../../domain/links';
import { shopBody, type BodyRecord } from '../../domain/sizes';
import { askedShop, firstNamed, knownShops, listShops, openingStage, railHeadline, railSays, railTag, restsOn, starterShops, toggleShop } from './myShops';

const NEW: BodyRecord = { bodyType: 'womens' };
const ED: BodyRecord = {
  ...NEW,
  worn: [
    { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' },
    { shop: 'edikted', kind: 'bottoms', size: 'S', fit: 'right' },
  ],
};
const bust = (inches: number): BodyRecord => ({ ...NEW, overrides: { chestCm: inches * 2.54 } });
const tags = (shops: BrandKey[], kind: PieceKind, r: BodyRecord) => shops.map((s) => railTag(s, kind, shopBody(r)));
const head = (shops: BrandKey[], kind: PieceKind, r: BodyRecord) => railHeadline(tags(shops, kind, r), kind, shopBody(r));

test('where the page opens', () => {
  expect(openingStage(NEW, null)).toBe('shops');
  expect(openingStage(NEW, ['alo'])).toBe('size');
  expect(openingStage(NEW, [])).toBe('size');
  expect(openingStage(ED, null)).toBe('shops');
  expect(openingStage(ED, [])).toBe('rail');
});

test('stored shops this version doesn’t know, and repeats, are skipped', () => {
  expect(knownShops(['alo', 'gone', 'alo', 'meshki'])).toEqual(['alo', 'meshki']);
  expect(knownShops(null)).toBeNull();
});

test('a picked shop goes last; picked again it goes', () => {
  expect(toggleShop(['alo'], 'edikted')).toEqual(['alo', 'edikted']);
  expect(toggleShop(['alo', 'edikted'], 'alo')).toEqual(['edikted']);
});

test('shops to start with sell her size', () => {
  expect(starterShops(shopBody(bust(34)))).toEqual(['edikted', 'princesspolly', 'alo']);
  // Edikted and White Fox stop at XL.
  expect(starterShops(shopBody(bust(42)))).toEqual(['princesspolly', 'alo', 'ohpolly']);
  expect(starterShops(shopBody(bust(34)), 1)).toEqual(['edikted']);
});

test('no shop sells her size: the first ones, so the page can say so', () => {
  expect(starterShops(shopBody(bust(58)))).toEqual(['edikted', 'princesspolly', 'alo']);
});

test('the size question is about the first shop she picked', () => {
  expect(askedShop(['alo', 'edikted'])).toBe('alo');
  expect(askedShop([])).toBe('edikted');
});

test('a tag', () => {
  expect(tags(['edikted', 'alo'], 'top', ED)).toEqual([
    { shop: 'edikted', name: 'Edikted', size: 'M', note: 'you wear', says: 'Edikted, M, you wear' },
    { shop: 'alo', name: 'Alo Yoga', size: 'S', note: 'for you', says: 'Alo Yoga, S, for you' },
  ]);
  expect(tags(['edikted'], 'top', bust(42))[0]).toMatchObject({ size: null, note: 'stops at XL', says: 'Edikted, stops at XL' });
  expect(tags(['edikted'], 'bottoms', bust(34))[0]).toMatchObject({ size: null, note: null, says: 'Edikted, no size yet' });
});

test('a size she doesn’t wear is never said to be hers: her tight M gives an L "for you"', () => {
  const tight: BodyRecord = { ...NEW, worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'tight' }] };
  expect(tags(['edikted'], 'top', tight)[0]).toMatchObject({ size: 'L', note: 'for you' });
});

test('the headline', () => {
  expect(head(['edikted', 'alo', 'princesspolly'], 'top', ED)).toBe('One you. Three labels.');
  expect(head(['alo', 'whitefox', 'ohpolly'], 'top', ED)).toBe('S at all 3. Rare.');
  expect(head(['alo', 'whitefox'], 'top', ED)).toBe('S at both. Rare.');
  expect(head(['edikted'], 'top', ED)).toBe('You’re an M at Edikted.');
  expect(head(['princesspolly'], 'top', ED)).toBe('You’re a US 4 at Princess Polly.');
  expect(head(['edikted', 'princesspolly'], 'top', bust(42))).toBe('1 of your 2 shops goes up to your size.');
  expect(head(['edikted', 'princesspolly', 'alo'], 'top', bust(42))).toBe('2 of your 3 shops go up to your size.');
  expect(head(['edikted', 'whitefox'], 'top', bust(42))).toBe('Your shops stop before your size.');
  expect(head(['edikted'], 'top', bust(42))).toBe('Edikted stops before your size.');
  expect(head([], 'top', ED)).toBe('Add a shop to see your size there.');
  expect(head(['edikted'], 'bottoms', bust(34))).toBe('What do you wear for bottoms?');
  expect(head(['edikted'], 'dress', bust(34))).toBe('Dresses need your bottoms size too.');
});

test('the headline with no sizes left at all', () => {
  expect(head(['edikted'], 'top', NEW)).toBe('What do you wear for tops?');
  expect(head(['edikted'], 'dress', NEW)).toBe('What do you wear for dresses?');
});

test('what a screen reader hears, and what the sizes rest on', () => {
  expect(railSays(tags(['edikted', 'alo'], 'top', ED), 'top')).toBe('Tops: Edikted M, Alo Yoga S.');
  expect(railSays(tags(['edikted', 'alo'], 'top', bust(42)), 'top')).toMatch(/^Tops: Edikted stops at XL, Alo Yoga /);
  expect(railSays([], 'top')).toBe('');
  expect(restsOn(shopBody(ED))).toBe('From the M tops and S bottoms you wear at Edikted.');
  expect(restsOn(shopBody(bust(34)))).toBeNull();
});

test('sizes worn at two shops', () => {
  const two: BodyRecord = {
    ...NEW,
    worn: [
      { shop: 'alo', kind: 'top', size: 'S', fit: 'right' },
      { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' },
    ],
  };
  expect(restsOn(shopBody(two))).toBe('From the M tops you wear at Edikted, and the S tops you wear at Alo Yoga.');
  // Change opens the first of them.
  expect(firstNamed(shopBody(two))).toEqual({ shop: 'edikted', kind: 'top' });
  expect(firstNamed(shopBody(NEW))).toBeNull();
});

test('every shop, A to Z, found by part of its name', () => {
  expect(listShops('', 'top', shopBody(ED)).map((s) => s.name)).toEqual(['Alo Yoga', 'Edikted', 'Meshki', 'Oh Polly', 'Princess Polly', 'White Fox']);
  expect(listShops(' POLLY', 'top', shopBody(ED))).toEqual([
    { shop: 'ohpolly', name: 'Oh Polly', size: 'S' },
    { shop: 'princesspolly', name: 'Princess Polly', size: 'US 4' },
  ]);
  expect(listShops('zara', 'top', shopBody(ED))).toEqual([]);
});
