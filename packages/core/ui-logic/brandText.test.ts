import { describe, expect, it } from 'vitest';
import type { BodyInput } from '../domain/body';
import { inchesToCm, PIECE_KINDS, type BrandProduct } from '../domain/links';
import { offeredSizes, pageChart, SHOP_ORDER, shopBody, shopSize, type BodyRecord, type WornFit } from '../domain/sizes';
import { bothSystems, brandAnswer, brandChartAnswer, brandTrust, priceText, shopAtText, shownPrice, soldOutSizes } from './brandText';

/** FAKE: a made-up product, sized by Princess Polly's real chart. */
const dress: BrandProduct = {
  id: 'princesspolly:1',
  chartKey: 'princesspolly',
  handle: 'lace-mini-dress',
  title: 'Lace Mini Dress',
  url: 'https://us.princesspolly.com/products/lace-mini-dress',
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: { amount: 52, currency: 'USD' },
  sizes: ['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12'],
  sizesInStock: ['US 2', 'US 4', 'US 12'],
  kind: 'dress',
  publishedAt: '2026-11-28T18:00:00.000Z',
};
const inches = (chest: number, waist: number, hips: number, bodyType: BodyInput['bodyType'] = 'womens') =>
  shopBody({ heightCm: 165, weightKg: 58, bodyType, overrides: { chestCm: inchesToCm(chest), waistCm: inchesToCm(waist), hipsCm: inchesToCm(hips) } });

describe('brandAnswer', () => {
  it('the size by the chart, in the Check tab’s words, with fair confidence', () => {
    expect(brandAnswer(dress, inches(34, 27, 37))).toEqual({
      size: 'US 4',
      headline: 'By Princess Polly’s chart, you’re a US 4',
      notes: [],
      need: null,
      trust: { level: 'fair', lead: 'Fair confidence', rest: ', from your measurements.' },
    });
  });

  it('a rough guess when a measurement it used is estimated', () => {
    const { trust } = brandAnswer(dress, shopBody({ heightCm: 165, weightKg: 58, bodyType: 'womens' }));
    expect(trust).toEqual({ level: 'rough', lead: 'Rough guess', rest: ', from your height and weight.' });
  });

  it('reads a chart printed in cm as cm (Oh Polly alpha: 88 cm at the bust is an S)', () => {
    const top: BrandProduct = { ...dress, id: 'ohpolly:1', chartKey: 'ohpolly-alpha', handle: 'x-top', kind: 'top', sizes: ['XS', 'S', 'M'], sizesInStock: ['XS', 'S', 'M'] };
    const body = shopBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 88, waistCm: 68, hipsCm: 96 } });
    expect(brandAnswer(top, body).size).toBe('S');
  });

  it('says when your size was sold out', () => {
    expect(brandAnswer(dress, inches(36, 29, 39))).toMatchObject({ size: 'US 6', notes: ['US 6 was sold out when we last checked.'] });
  });

  it('goes by the sizes the piece is made in, not the chart’s usual ones', () => {
    const wide = { ...dress, sizes: ['US 12', 'US 14'], sizesInStock: ['US 14'] };
    expect(brandAnswer(wide, inches(46.5, 39.5, 51))).toMatchObject({ size: 'US 14', notes: [] });
    const narrow = { ...dress, sizes: ['US 2', 'US 4'], sizesInStock: ['US 2', 'US 4'] };
    expect(brandAnswer(narrow, inches(40, 33, 43))).toMatchObject({ size: '', headline: 'Bigger than this piece’s largest size (US 4) by their chart.' });
    const gap = { ...dress, sizes: ['US 2', 'US 6'], sizesInStock: ['US 2', 'US 6'] };
    expect(brandAnswer(gap, inches(34, 27, 37)).notes).toEqual(['This piece doesn’t come in US 4.']);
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

  it('a men’s body: the same size, said to be by a women’s chart and only a rough guess', () => {
    expect(brandAnswer(dress, inches(34, 27, 37, 'mens'))).toEqual({
      size: 'US 4',
      headline: 'By Princess Polly’s women’s chart, you’re a US 4',
      notes: [],
      need: null,
      trust: { level: 'rough', lead: 'Rough guess', rest: ': this is a women’s chart, and you’re sized in men’s clothes.' },
    });
  });

  it('a kind we can’t size yet: asks for what’s missing, with no size and nothing about how sure it is', () => {
    const bustOnly = shopBody({ bodyType: 'womens', overrides: { chestCm: 88 } });
    expect(brandAnswer(dress, bustOnly)).toEqual({ size: '', headline: 'Add your waist or hips', notes: [], need: 'waist-or-hips', trust: null });
    expect(brandAnswer({ ...dress, kind: 'top' }, shopBody({ bodyType: 'womens' }))).toMatchObject({ size: '', headline: 'Add your bust', need: 'bust' });
    expect(brandTrust(dress, bustOnly)).toBeNull();
  });
});

it('the page and a piece sold in every size agree: every shop, kind, size and fit', () => {
  const others: Omit<BodyRecord, 'bodyType'>[] = [
    {},
    { heightCm: 165.1, weightKg: 64.9 },
    { overrides: { chestCm: 88, waistCm: 71, hipsCm: 100 } },
  ];
  const seen = new Set<string>();
  for (const shop of SHOP_ORDER) {
    const chart = pageChart(shop);
    const sizes = offeredSizes(chart);
    for (const told of PIECE_KINDS) {
      for (const size of sizes) {
        for (const fit of ['right', 'tight', 'loose'] satisfies WornFit[]) {
          for (const other of others) {
            const body = shopBody({ bodyType: 'womens', ...other, worn: [{ shop, kind: told, size, fit }] });
            for (const kind of PIECE_KINDS) {
              const cell = shopSize(shop, kind, body);
              const answer = brandChartAnswer({ chartKey: chart.key, handle: 'x', kind, sizes }, body);
              const same =
                answer.kind === 'missing'
                  ? answer
                  : answer.kind === 'too-big'
                    ? { kind: 'stops', largest: answer.largest }
                    : { kind: 'size', size: answer.size, own: answer.own !== undefined };
              expect(cell, `${shop} ${told} ${size} ${fit}, ${kind}`).toEqual(same);
              seen.add(cell.kind);
            }
          }
        }
      }
    }
  }
  expect([...seen].sort()).toEqual(['missing', 'size', 'stops']);
});

describe('bothSystems', () => {
  const taped = (chestCm: number, hipsCm: number) => shopBody({ bodyType: 'womens', overrides: { chestCm, hipsCm } });

  it('Oh Polly: her size in letters, then in numbers', () => {
    expect(bothSystems('ohpolly', 'lace-top', 'top', taped(88.3, 101))).toBe('You’re an S, or a 4 if it’s sold in numbers.');
    expect(bothSystems('ohpolly', 'lace-skirt', 'bottoms', taped(88.3, 101))).toBe('You’re an M, or a 6 if it’s sold in numbers.');
  });

  it('past the numbers: where they stop', () => {
    expect(bothSystems('ohpolly', 'lace-top', 'top', taped(116, 123))).toBe('You’re an XXL. Their number sizes stop at 14.');
    expect(bothSystems('ohpolly', 'lace-skirt', 'bottoms', taped(116, 123))).toBe('You’re an XXL. Their number sizes stop at 14.');
  });

  it('her own size counts in the letters she gave it in; the numbers go by cm', () => {
    const body = shopBody({ bodyType: 'womens', overrides: { chestCm: 88.3 }, worn: [{ shop: 'ohpolly', kind: 'top', size: 'M', fit: 'right' }] });
    expect(bothSystems('ohpolly', 'lace-top', 'top', body)).toBe('You’re an M, or a 4 if it’s sold in numbers.');
  });

  it('a men’s body: nothing, so the headline that says it’s the women’s chart shows', () => {
    expect(bothSystems('ohpolly', 'lace-top', 'top', shopBody({ bodyType: 'mens', overrides: { chestCm: 100 } }))).toBeNull();
  });

  it('nothing past both, before she can be sized, or at a shop with one system', () => {
    expect(bothSystems('ohpolly', 'lace-top', 'top', taped(130, 101))).toBeNull();
    expect(bothSystems('ohpolly', 'lace-dress', 'dress', shopBody({ bodyType: 'womens', overrides: { chestCm: 88 } }))).toBeNull();
    expect(bothSystems('edikted', 'lace-top', 'top', taped(88.3, 101))).toBeNull();
    expect(bothSystems('princesspolly', 'lace-top', 'top', taped(88.3, 101))).toBeNull();
  });
});

describe('a saved product that’s no longer listed', () => {
  const unlisted: BrandProduct = { ...dress, sizesInStock: [], unlisted: true, checkedOn: '2026-12-03' };
  const dec = new Date('2026-12-22T12:00:00Z');

  it('nobody knows its stock: your size isn’t called sold out', () => {
    expect(brandAnswer(unlisted, inches(36, 29, 39))).toMatchObject({ size: 'US 6', notes: [] });
    expect(soldOutSizes(unlisted)).toEqual([]);
    expect(soldOutSizes(dress)).toEqual(['US 0', 'US 6', 'US 8', 'US 10']);
  });

  it('its price says when it was checked, with the year once that’s another one', () => {
    expect(shownPrice(unlisted, dec)).toBe('$52 when checked Dec 3');
    expect(shownPrice(unlisted, new Date('2027-01-05T12:00:00Z'))).toBe('$52 when checked Dec 3, 2026');
    expect(shownPrice({ ...unlisted, price: null }, dec)).toBeNull();
    expect(shownPrice({ ...unlisted, checkedOn: undefined }, dec)).toBeNull();
  });

  it('a listed product’s price is just the price', () => {
    expect(shownPrice({ ...dress, checkedOn: '2026-12-03' }, dec)).toBe('$52');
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
    expect(shopAtText(dress, 'US 4')).toBe('Shop the US 4 at Princess Polly');
  });
});
