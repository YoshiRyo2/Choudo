import { describe, expect, it } from 'vitest';
import type { BraSize } from '../body';
import type { BodyMeasure, BrandKey, PieceKind } from '../links';
import { shopBody, wornCm, type BodyRecord, type WornFit, type WornSize } from './index';

const wears = (shop: BrandKey, kind: PieceKind, size: string, fit: WornFit = 'right'): WornSize => ({ shop, kind, size, fit });
const TOP_M = wears('edikted', 'top', 'M');
const BRA_34C: BraSize = { band: 34, cup: 'C', system: 'us' };
/** 5′5″, 143 lb. */
const SIZE = { heightCm: 165.1, weightKg: 143 * 0.45359237 };
const womens = (rest: Omit<BodyRecord, 'bodyType'>): BodyRecord => ({ bodyType: 'womens', ...rest });
const parts = (rest: Omit<BodyRecord, 'bodyType'>) => shopBody(womens(rest)).parts;

/** Within 0.05 cm. */
const near = (cm: number | undefined, expected: number) => expect(Math.abs(cm! - expected), `${cm} is not ${expected}`).toBeLessThanOrEqual(0.05);

describe('wornCm', () => {
  it('is the middle of the size’s range, half a size up when tight and down when loose', () => {
    near(wornCm(TOP_M, 'bust'), 88.3);
    near(wornCm({ ...TOP_M, fit: 'tight' }, 'bust'), 90.51);
    near(wornCm({ ...TOP_M, fit: 'loose' }, 'bust'), 86.09);
  });

  it('is the printed number where the shop prints one, not the range it’s widened to', () => {
    near(wornCm(wears('princesspolly', 'top', 'US 12'), 'bust'), 106.7);
    near(wornCm(wears('princesspolly', 'bottoms', 'US 14'), 'hips'), 129.5);
  });

  it('takes the step from the one neighbour there is at the chart’s ends', () => {
    // US 0 is 78.7 cm and US 2 is 81.3: half of that one step.
    near(wornCm(wears('princesspolly', 'top', 'US 0', 'tight'), 'bust'), 80.0);
    near(wornCm(wears('princesspolly', 'top', 'US 0', 'loose'), 'bust'), 77.4);
    // US 20 is 139.7 and US 18 is 132.1.
    near(wornCm(wears('princesspolly', 'top', 'US 20', 'tight'), 'bust'), 143.5);
  });

  it('reads Oh Polly in letters', () => {
    expect(wornCm(wears('ohpolly', 'bottoms', 'M'), 'waist')).toBe(74);
  });
});

describe('shopBody', () => {
  it('a top sets the bust only', () => {
    const p = parts({ worn: [TOP_M] });
    near(p.bust?.cm, 88.3);
    expect(p.bust).toMatchObject({ source: 'worn', shops: ['edikted'] });
    expect(Object.keys(p)).toEqual(['bust']);
  });

  it('bottoms set the hips and the waist only', () => {
    const p = parts({ worn: [wears('edikted', 'bottoms', 'L')] });
    near(p.hips?.cm, 101.0);
    near(p.waist?.cm, 78.75);
    expect(p.bust).toBeUndefined();
    expect([p.hips?.source, p.waist?.source]).toEqual(['worn', 'worn']);
  });

  it('a dress size fills only what a top and bottoms there don’t', () => {
    const p = parts({ worn: [wears('edikted', 'dress', 'L'), TOP_M] });
    near(p.bust?.cm, 88.3);
    expect(p.bust?.source).toBe('worn');
    near(p.hips?.cm, 101.0);
    expect([p.hips?.source, p.waist?.source]).toEqual(['worn-dress', 'worn-dress']);
  });

  it('averages shops, and rests on dress sizes only when they all are', () => {
    const alo = wears('alo', 'dress', 'M'); // bust 91.4–96.5, middle 93.95
    const p = parts({ worn: [alo, TOP_M] });
    near(p.bust?.cm, (88.3 + 93.95) / 2);
    expect(p.bust).toMatchObject({ source: 'worn', shops: ['edikted', 'alo'] });
    expect(p.bust).not.toHaveProperty('apart');
    expect(p.hips).toMatchObject({ source: 'worn-dress', shops: ['alo'] });
  });

  it('names the furthest two shops when they’re more than 10 cm apart, lowest first', () => {
    const small = wears('edikted', 'top', 'XS');
    const large = wears('alo', 'top', '2XL');
    expect(parts({ worn: [small, large] }).bust?.apart).toEqual(['edikted', 'alo']);
    expect(parts({ worn: [large, small, wears('princesspolly', 'top', 'US 8')] }).bust?.apart).toEqual(['edikted', 'alo']);
    expect(parts({ worn: [wears('edikted', 'top', 'XL'), wears('alo', 'top', 'XXS')] }).bust?.apart).toEqual(['alo', 'edikted']);
    // Height and weight don't hide that they disagree; a tape measure does.
    expect(parts({ ...SIZE, worn: [small, large] }).bust?.apart).toEqual(['edikted', 'alo']);
    expect(parts({ overrides: { chestCm: 87 }, worn: [small, large] }).bust).toEqual({ cm: 87, source: 'tape', shops: [] });
  });

  it('takes a tape measure over everything', () => {
    const all = { ...SIZE, overrides: { chestCm: 87, waistCm: 70, hipsCm: 95, braSize: BRA_34C }, worn: [TOP_M, wears('edikted', 'bottoms', 'L')] };
    expect(parts(all)).toEqual({
      bust: { cm: 87, source: 'tape', shops: [] },
      waist: { cm: 70, source: 'tape', shops: [] },
      hips: { cm: 95, source: 'tape', shops: [] },
    });
  });

  it('takes a size she wears over a bra size, and a bra size over height and weight', () => {
    near(parts({ overrides: { braSize: BRA_34C }, worn: [TOP_M] }).bust?.cm, 88.3);
    expect(parts({ overrides: { braSize: BRA_34C }, worn: [TOP_M] }).bust?.source).toBe('worn');
    const bra = parts({ ...SIZE, overrides: { braSize: BRA_34C } });
    near(bra.bust?.cm, 37 * 2.54);
    expect(bra.bust?.source).toBe('bra');
    expect(bra.hips?.source).toBe('height');
  });

  it('estimates all three from height and weight', () => {
    const p = parts(SIZE);
    near(p.bust?.cm, 91.83);
    near(p.waist?.cm, 82.4);
    near(p.hips?.cm, 99.74);
    for (const m of ['bust', 'waist', 'hips'] satisfies BodyMeasure[]) expect(p[m]).toMatchObject({ source: 'height', shops: [] });
  });

  it('mixes a fifth of height and weight into bust and hips from sizes, never into the waist', () => {
    const p = parts({ ...SIZE, worn: [TOP_M, wears('edikted', 'bottoms', 'L')] });
    near(p.bust?.cm, 89.01);
    near(p.hips?.cm, 0.8 * 101 + 0.2 * 99.74);
    near(p.waist?.cm, 78.75);
    expect([p.bust?.source, p.hips?.source, p.waist?.source]).toEqual(['worn', 'worn', 'worn']);
  });

  it('needs both height and weight to estimate', () => {
    expect(parts({ heightCm: 165.1 })).toEqual({});
    expect(parts({ weightKg: 60 })).toEqual({});
    near(parts({ heightCm: 165.1, worn: [TOP_M] }).bust?.cm, 88.3);
  });

  it('gives a men’s record tape and height parts only', () => {
    const none = { bodyType: 'mens', parts: {}, worn: [] };
    expect(shopBody({ bodyType: 'mens' })).toEqual(none);
    expect(shopBody({ bodyType: 'mens', heightCm: 180 })).toEqual(none);
    expect(shopBody({ bodyType: 'mens', worn: [TOP_M], overrides: { braSize: BRA_34C } })).toEqual(none);
    const full = shopBody({ bodyType: 'mens', heightCm: 176, weightKg: 85, overrides: { waistCm: 90, braSize: BRA_34C } });
    near(full.parts.bust?.cm, 104);
    expect([full.parts.bust?.source, full.parts.waist?.source, full.parts.hips?.source]).toEqual(['height', 'tape', 'height']);
  });

  it('keeps the usable sizes and skips a damaged one', () => {
    const record = womens({ worn: [null, { ...TOP_M, size: 'XXL', shop: 'alo' }, TOP_M] as unknown as WornSize[] });
    expect(shopBody(record).worn).toEqual([TOP_M]);
    expect(shopBody(record).parts.bust?.shops).toEqual(['edikted']);
  });
});
