import { describe, expect, it } from 'vitest';
import { BODY_CHARTS, BRAND_KEYS, mainChart } from '../links';
import {
  forgetSize,
  fullBody,
  namedShop,
  offeredSizes,
  pageChart,
  SHOP_ORDER,
  tellSize,
  usableWorn,
  type BodyRecord,
  type WornSize,
} from './index';

const top: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const bottoms: WornSize = { shop: 'edikted', kind: 'bottoms', size: 'L', fit: 'tight' };
/** A record as damaged storage could hold it. */
const withWorn = (...worn: unknown[]) => ({ bodyType: 'womens', worn }) as unknown as BodyRecord;

describe('the shops', () => {
  it('come in the opening’s order, every brand once', () => {
    expect(SHOP_ORDER).toEqual(['edikted', 'princesspolly', 'alo', 'whitefox', 'ohpolly', 'meshki']);
    expect([...SHOP_ORDER].sort()).toEqual([...BRAND_KEYS].sort());
  });

  it('are read by their main chart, but Oh Polly by its letters', () => {
    expect(pageChart('ohpolly').key).toBe('ohpolly-alpha');
    for (const shop of SHOP_ORDER) if (shop !== 'ohpolly') expect(pageChart(shop)).toBe(mainChart(shop));
  });

  it('offer every size any of their ranges sells, in chart order', () => {
    expect(offeredSizes(pageChart('edikted'))).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    expect(offeredSizes(pageChart('princesspolly'))).toEqual([
      'US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12', 'US 14', 'US 16', 'US 18', 'US 20',
    ]);
    expect(offeredSizes(BODY_CHARTS['ohpolly-alpha'])).toEqual(['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL']);
  });
});

describe('namedShop', () => {
  it('is any shop she gave a size for, even one that isn’t used', () => {
    expect(namedShop({ bodyType: 'womens' }, 'edikted')).toBe(false);
    expect(namedShop({ bodyType: 'womens', worn: [top] }, 'edikted')).toBe(true);
    expect(namedShop({ bodyType: 'womens', worn: [top] }, 'alo')).toBe(false);
    expect(namedShop({ bodyType: 'mens', worn: [top] }, 'edikted')).toBe(true);
    expect(namedShop(withWorn(null, 'M', { ...top, size: 'XXL' }), 'edikted')).toBe(true);
  });
});

describe('usableWorn', () => {
  it('is empty without sizes, and for a men’s record', () => {
    expect(usableWorn({ bodyType: 'womens' })).toEqual([]);
    expect(usableWorn({ bodyType: 'mens', worn: [top] })).toEqual([]);
  });

  it('drops only the entries it can’t use', () => {
    const bad = [
      { ...top, shop: 'zara' },
      { ...top, shop: 'princesspolly-letters', size: 'S/M' },
      { ...top, kind: 'shoes' },
      { ...top, fit: 'perfect' },
      { ...top, size: 'XXL' },
      { ...top, size: 6 },
      { shop: 'edikted' },
      'M',
      null,
    ];
    expect(usableWorn(withWorn(top, ...bad, bottoms))).toEqual([top, bottoms]);
  });

  it('knows Oh Polly by letters, not numbers', () => {
    const letters: WornSize = { shop: 'ohpolly', kind: 'dress', size: 'S', fit: 'loose' };
    expect(usableWorn(withWorn({ ...letters, size: '4' }, letters))).toEqual([letters]);
  });
});

describe('tellSize and forgetSize', () => {
  it('adds a size, and replaces the one for the same shop and kind', () => {
    const one = tellSize({ bodyType: 'womens', heightCm: 165 }, top);
    expect(one).toEqual({ bodyType: 'womens', heightCm: 165, worn: [top] });
    const small: WornSize = { ...top, size: 'S', fit: 'loose' };
    const next = tellSize(tellSize(one, bottoms), small);
    expect(next.worn).toHaveLength(2);
    expect(next.worn).toEqual(expect.arrayContaining([small, bottoms]));
    expect(one.worn).toEqual([top]); // never changes the record it was given
  });

  it('forgets one kind at one shop, and leaves no empty list behind', () => {
    const alo: WornSize = { ...top, shop: 'alo' };
    const record: BodyRecord = { bodyType: 'womens', worn: [top, bottoms, alo] };
    expect(forgetSize(record, 'edikted', 'top').worn).toEqual([bottoms, alo]);
    expect(forgetSize({ bodyType: 'womens', worn: [top] }, 'edikted', 'top')).toEqual({ bodyType: 'womens' });
    expect('worn' in forgetSize({ bodyType: 'womens', worn: [top] }, 'edikted', 'top')).toBe(false);
    expect(forgetSize({ bodyType: 'womens' }, 'edikted', 'top')).toEqual({ bodyType: 'womens' });
  });

  it('survive damaged entries', () => {
    expect(usableWorn(tellSize(withWorn(null, 'M', top), bottoms))).toEqual([top, bottoms]);
    expect(usableWorn(forgetSize(withWorn(null, 'M', top, bottoms), 'edikted', 'top'))).toEqual([bottoms]);
  });
});

describe('fullBody', () => {
  it('is null without a record, a height or a weight', () => {
    expect(fullBody(null)).toBeNull();
    expect(fullBody({ bodyType: 'womens', worn: [top] })).toBeNull();
    expect(fullBody({ bodyType: 'womens', heightCm: 165 })).toBeNull();
    expect(fullBody({ bodyType: 'womens', weightKg: 60 })).toBeNull();
  });

  it('gives a v2 body back with the same JSON, whatever its key order', () => {
    for (const stored of [
      '{"heightCm":165.1,"weightKg":64.86,"bodyType":"womens"}',
      '{"bodyType":"mens","weightKg":75,"overrides":{"waistCm":80,"chestCm":98},"heightCm":178}',
      '{"heightCm":165,"weightKg":60,"bodyType":"womens","overrides":{"braSize":{"band":34,"cup":"C","system":"us"}}}',
    ]) {
      expect(JSON.stringify(fullBody(JSON.parse(stored) as BodyRecord))).toBe(stored);
    }
  });

  it('leaves the sizes she wears out', () => {
    const body = { heightCm: 165, weightKg: 60, bodyType: 'womens' } as const;
    expect(JSON.stringify(fullBody({ ...body, worn: [top] }))).toBe(JSON.stringify(body));
  });
});
