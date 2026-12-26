import { describe, expect, it } from 'vitest';
import { estimateBody } from '../domain/body';
import { preferenceSpec } from '../domain/fit';
import { findGarment, GARMENTS } from '../domain/garments';
import type { BrandProduct } from '../domain/links';
import { shopBody, type BodyRecord } from '../domain/sizes';
import { brandFeedCard, garmentFeedCard, sizedForText, sizedFromText } from './feedCard';

/** FAKE: a made-up product. */
const top: BrandProduct = {
  id: 'edikted:1',
  chartKey: 'edikted',
  handle: 'lace-top',
  title: 'Lace Top',
  url: 'https://edikted.com/products/lace-top',
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: { amount: 34.5, currency: 'USD' },
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['S', 'M'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
};
const TYPED = { heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 88 } } as const;
const typed = shopBody(TYPED);
const estimated = shopBody({ ...TYPED, overrides: {} });

describe('brandFeedCard', () => {
  it('tags your size, and never says more than Fair', () => {
    expect(brandFeedCard(top, typed)).toEqual({
      brand: 'Edikted',
      name: 'Lace Top',
      price: '$34.50',
      tag: 'M',
      line: 'By Edikted’s chart, you’re an M',
      trust: 'fair',
    });
    expect(brandFeedCard(top, estimated).trust).toBe('rough');
  });

  it('no tag for a size you can’t buy: the line says so', () => {
    const soldOut = brandFeedCard({ ...top, sizesInStock: ['S'] }, typed);
    expect([soldOut.tag, soldOut.line]).toEqual([null, 'M was sold out when we last checked.']);
  });

  it('no tag when you’re bigger than the piece comes in', () => {
    const big = shopBody({ ...TYPED, overrides: { chestCm: 150 } });
    const card = brandFeedCard(top, big);
    expect(card.tag).toBeNull();
    expect(card.line).toMatch(/^Bigger than this piece’s largest size/);
  });

  it('a kind we can’t size yet: asks for what’s missing, with no tag and no confidence word', () => {
    const card = brandFeedCard({ ...top, kind: 'bottoms' }, shopBody({ bodyType: 'womens', overrides: { chestCm: 88 } }));
    expect([card.tag, card.line, card.trust]).toEqual([null, 'Add your waist or hips', null]);
  });
});

it('garmentFeedCard: the tag is the recommended size only', () => {
  const garment = findGarment(GARMENTS.find((g) => g.brand === 'Gildan')!.id)!;
  const card = garmentFeedCard(garment, estimateBody(TYPED), preferenceSpec(null, null));
  expect([card.brand, card.name, card.price]).toEqual([garment.brand, garment.name, null]);
  expect(card.line.length).toBeGreaterThan(0);
  if (card.tag === null) expect(card.line).toContain('couldn’t pick one');
});

it('garmentFeedCard: no tag when every size is a bad fit, and the line says why', () => {
  const big = estimateBody({ heightCm: 165, weightKg: 110, bodyType: 'womens', overrides: { chestCm: 130 } });
  const card = garmentFeedCard(findGarment('landsend-surplice-dress')!, big, preferenceSpec(null, null));
  expect([card.tag, card.line]).toEqual([null, 'Very likely too tight']);
});

it('garmentFeedCard: before there’s a height, the garment alone', () => {
  const garment = findGarment('gildan-5000')!;
  expect(garmentFeedCard(garment, null, preferenceSpec(null, null))).toEqual({ brand: garment.brand, name: garment.name, price: null, tag: null, line: '', trust: null });
});

it('sizedForText follows the chosen units', () => {
  const body = { heightCm: 165.1, weightKg: 58.97, bodyType: 'womens' as const, overrides: {} };
  expect(sizedForText(body, 'imperial')).toBe('Sized for 5′5″, 130 lb');
  expect(sizedForText(body, 'metric')).toBe('Sized for 165 cm, 59 kg');
});

describe('sizedFromText', () => {
  const HER = { bodyType: 'womens' } as const;
  const SIZE = { ...HER, heightCm: 165.1, weightKg: 64.86 };
  const BRA = { braSize: { band: 34, cup: 'C', system: 'us' } } as const;
  const wears = (shop: 'edikted' | 'alo' | 'whitefox', kind: 'top' | 'bottoms' = 'top') => ({ shop, kind, size: 'M', fit: 'right' }) as const;
  const cases: [string, BodyRecord, string][] = [
    ['a typed part, over everything else', { ...SIZE, overrides: { waistCm: 74 }, worn: [wears('edikted')] }, 'Sized from your measurements'],
    ['a chest typed for men’s clothes', { bodyType: 'mens', overrides: { chestCm: 98 } }, 'Sized from your measurements'],
    ['one shop, over height and weight', { ...SIZE, worn: [wears('edikted'), wears('edikted', 'bottoms')] }, 'Sized from Edikted'],
    ['two shops, in the page’s order', { ...HER, worn: [wears('alo', 'bottoms'), wears('edikted')] }, 'Sized from Edikted and Alo Yoga'],
    ['more shops', { ...HER, worn: [wears('alo'), wears('edikted'), wears('whitefox')] }, 'Sized from 3 shops you wear'],
    ['height and weight', SIZE, 'Sized for 5′5″, 143 lb'],
    ['height and weight, over a bra size', { ...SIZE, overrides: BRA }, 'Sized for 5′5″, 143 lb'],
    ['only a bra size', { ...HER, overrides: BRA }, 'Sized from your bra size'],
    ['a height alone', { ...HER, heightCm: 165.1 }, 'Add your size'],
    ['an inseam alone', { ...HER, overrides: { inseamCm: 76 } }, 'Add your size'],
    ['women’s sizes, for men’s clothes', { bodyType: 'mens', overrides: BRA, worn: [wears('edikted')] }, 'Add your size'],
  ];
  it.each(cases)('%s', (_name, record, text) => {
    expect(sizedFromText(shopBody(record), record, 'imperial')).toBe(text);
  });

  it('follows the chosen units', () => {
    expect(sizedFromText(shopBody(SIZE), SIZE, 'metric')).toBe('Sized for 165 cm, 65 kg');
  });
});
