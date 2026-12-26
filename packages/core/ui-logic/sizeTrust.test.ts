import { describe, expect, it } from 'vitest';
import type { BrandKey, PieceKind } from '../domain/links';
import { shopBody, type BodyRecord, type WornFit, type WornSize } from '../domain/sizes';
import { ownSizeTrust, sizeTrust } from './sizeTrust';

const wears = (shop: BrandKey, kind: PieceKind, size: string, fit: WornFit = 'right'): WornSize => ({ shop, kind, size, fit });
const SIZE = { heightCm: 165.1, weightKg: 64.9 };
const BRA = { braSize: { band: 34, cup: 'C', system: 'us' } } as const;
const ED_TOP = wears('edikted', 'top', 'M');
const ED_BOTTOMS = wears('edikted', 'bottoms', 'L');
const ALO_TOP = wears('alo', 'top', 'S');

const say = (kind: PieceKind, record: Omit<BodyRecord, 'bodyType'>, where: 'page' | 'elsewhere' = 'page') => {
  const { level, lead, rest } = sizeTrust(kind, shopBody({ bodyType: 'womens', ...record }), where);
  expect(lead).toBe(level === 'fair' ? 'Fair confidence' : 'Rough guess');
  return lead + rest;
};

describe('sizeTrust, the first row that applies', () => {
  it.each<[string, PieceKind, Omit<BodyRecord, 'bodyType'>, string]>([
    ['1 height and weight', 'top', SIZE, 'Rough guess, from your height and weight.'],
    ['1 even for one part', 'dress', { ...SIZE, overrides: { chestCm: 88 } }, 'Rough guess, from your height and weight.'],
    ['1 before a bra size', 'dress', { ...SIZE, overrides: BRA }, 'Rough guess, from your height and weight.'],
    ['2 a dress size', 'top', { worn: [wears('edikted', 'dress', 'M')] }, 'Rough guess, from your dress size.'],
    ['2 before 3', 'top', { worn: [wears('edikted', 'dress', 'XS'), wears('alo', 'dress', '2XL')] }, 'Rough guess, from your dress size.'],
    ['3 shops that don’t match', 'top', { worn: [wears('edikted', 'top', 'XS'), wears('alo', 'top', '2XL')] }, 'Rough guess. Your sizes at Edikted and Alo Yoga don’t match.'],
    [
      '3 in dresses',
      'dress',
      { overrides: { chestCm: 88 }, worn: [wears('edikted', 'bottoms', 'XS'), wears('alo', 'bottoms', '2XL')] },
      'Rough guess. Your sizes at Edikted and Alo Yoga don’t match.',
    ],
    ['4 a tape measure', 'top', { overrides: { chestCm: 88 } }, 'Fair confidence, from your measurements.'],
    ['4 a typed waist alone', 'bottoms', { overrides: { waistCm: 71 } }, 'Fair confidence, from your measurements.'],
    ['4 one part typed', 'dress', { overrides: { chestCm: 88 }, worn: [ED_BOTTOMS] }, 'Fair confidence, from your measurements.'],
    ['5 a bra size', 'top', { overrides: BRA }, 'Fair confidence, from your bra size.'],
    ['5 counts as 4 in dresses', 'dress', { overrides: BRA, worn: [ED_BOTTOMS] }, 'Fair confidence, from your measurements.'],
    ['6 two shops', 'top', { worn: [ED_TOP, ALO_TOP] }, 'Fair confidence, from 2 shops you wear.'],
    ['6 dresses', 'dress', { worn: [wears('edikted', 'dress', 'M'), wears('alo', 'dress', 'S')] }, 'Fair confidence, from 2 shops you wear.'],
    ['7 one shop', 'top', { worn: [ED_TOP] }, 'Fair confidence'],
    ['8 a dress from tops and bottoms', 'dress', { worn: [ED_TOP, ED_BOTTOMS] }, 'Fair confidence, from your tops and bottoms.'],
  ])('%s', (_, kind, record, expected) => {
    expect(say(kind, record)).toBe(expected);
    // Only row 7 differs away from the page.
    if (expected !== 'Fair confidence') expect(say(kind, record, 'elsewhere')).toBe(expected);
  });

  it('7 away from the page: names the size and the shop', () => {
    expect(say('top', { worn: [ED_TOP] }, 'elsewhere')).toBe('Fair confidence, from your M at Edikted.');
    expect(say('dress', { worn: [wears('princesspolly', 'dress', 'US 4', 'tight')] }, 'elsewhere')).toBe('Fair confidence, from your US 4 at Princess Polly.');
  });

  it('counts the shops with a size of that kind, not ones where a dress size fills in', () => {
    const worn = [ED_TOP, wears('alo', 'dress', 'M')];
    expect(say('top', { worn }, 'elsewhere')).toBe('Fair confidence, from your M at Edikted.');
  });

  it('naming one shop lifts someone with a height and weight from rough to fair, for that kind only', () => {
    expect(say('top', { ...SIZE, worn: [ED_TOP] })).toBe('Fair confidence');
    expect(say('bottoms', { ...SIZE, worn: [ED_TOP] })).toBe('Rough guess, from your height and weight.');
    expect(say('bottoms', { ...SIZE, worn: [ED_BOTTOMS] })).toBe('Fair confidence');
  });

  it('an estimated waist plays no part', () => {
    // The waist is worked out from height and weight, the hips are typed.
    expect(say('bottoms', { ...SIZE, overrides: { hipsCm: 96 } })).toBe('Fair confidence, from your measurements.');
  });
});

it('ownSizeTrust: her own size there is the reason', () => {
  expect(ownSizeTrust({ size: 'M', fit: 'right' })).toEqual({ level: 'fair', lead: 'Fair confidence', rest: ': it’s the size you wear there.' });
  for (const fit of ['tight', 'loose'] as const) {
    expect(ownSizeTrust({ size: 'M', fit })).toEqual({ level: 'fair', lead: 'Fair confidence', rest: ', from your M here.' });
  }
});
