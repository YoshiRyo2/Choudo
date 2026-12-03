import { describe, expect, it } from 'vitest';
import { estimateBody, type BodyInput } from '../domain/body';
import { inchesToCm, type BrandProduct } from '../domain/links';
import { brandAnswer, priceText, shopAtText } from './brandText';

/** FAKE: a made-up product, sized by Princess Polly's real chart. */
const dress: BrandProduct = {
  id: 'princesspolly:1',
  chartKey: 'princesspolly',
  handle: 'lace-mini-dress',
  title: 'Lace Mini Dress',
  url: 'https://us.princesspolly.com/products/lace-mini-dress',
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: { amount: 52, currency: 'USD' },
  sizesInStock: ['US 2', 'US 4', 'US 12'],
  kind: 'dress',
  publishedAt: '2026-11-28T18:00:00.000Z',
};
const inches = (chest: number, waist: number, hips: number, bodyType: BodyInput['bodyType'] = 'womens') =>
  estimateBody({ heightCm: 165, weightKg: 58, bodyType, overrides: { chestCm: inchesToCm(chest), waistCm: inchesToCm(waist), hipsCm: inchesToCm(hips) } });

describe('brandAnswer', () => {
  it('the size by the chart, in the Check tab’s words, with fair confidence', () => {
    expect(brandAnswer(dress, inches(34, 27, 37))).toEqual({
      size: 'US 4',
      headline: 'By Princess Polly’s chart, you’re a US 4',
      notes: [],
      trust: { level: 'fair', line: 'Fair confidence: based on Princess Polly’s body chart, not this piece’s own measurements.' },
    });
  });

  it('a rough guess when a measurement it used is estimated', () => {
    const { trust } = brandAnswer(dress, estimateBody({ heightCm: 165, weightKg: 58, bodyType: 'womens' }));
    expect(trust).toEqual({ level: 'rough', line: 'Rough guess: your bust and hips are estimated from height and weight.' });
  });

  it('says when your size was sold out', () => {
    expect(brandAnswer(dress, inches(36, 29, 39))).toMatchObject({ size: 'US 6', notes: ['US 6 is your size, but it was sold out when we last checked.'] });
  });

  it('too big: no size, the Check tab’s sentences', () => {
    const answer = brandAnswer(dress, inches(49, 42, 53.5));
    expect(answer.size).toBe('');
    expect(answer.headline).toBe('Bigger than this piece’s largest size (US 12) by their chart.');
    expect(answer.notes).toEqual(['Their Curve range goes up to US 20.']);
  });

  it('may be loose: the Check tab’s sentence', () => {
    const answer = brandAnswer({ ...dress, sizesInStock: ['US 0'] }, inches(29, 22, 32));
    expect(answer).toMatchObject({ size: 'US 0', notes: ['US 0 is their smallest size, so it may be loose.'] });
  });

  it('words a men’s body’s answer as anyone’s', () => {
    expect(brandAnswer(dress, inches(34, 27, 37, 'mens')).headline).toBe('By Princess Polly’s chart, you’re a US 4');
  });
});

describe('wording', () => {
  it('prices: no cents on a whole price, nothing without one', () => {
    expect(priceText({ amount: 52, currency: 'USD' })).toBe('$52');
    expect(priceText({ amount: 34.5, currency: 'USD' })).toBe('$34.50');
    expect(priceText(null)).toBeNull();
  });
  it('the shop button names the brand', () => {
    expect(shopAtText(dress)).toBe('Shop at Princess Polly');
  });
});
