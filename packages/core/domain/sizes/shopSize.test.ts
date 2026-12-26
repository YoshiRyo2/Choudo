import { describe, expect, it } from 'vitest';
import { BODY_CHARTS, inchesToCm, PIECE_KINDS, type BrandKey, type PieceKind } from '../links';
import { chartAnswer, missingNeed, SHOP_ORDER, shopBody, shopSize, type BodyRecord, type ShopCell, type WornFit, type WornSize } from './index';

const wears = (shop: BrandKey, kind: PieceKind, size: string, fit: WornFit = 'right'): WornSize => ({ shop, kind, size, fit });
const womens = (rest: Omit<BodyRecord, 'bodyType'>) => shopBody({ bodyType: 'womens', ...rest });
const inches = (bust?: number, waist?: number, hips?: number) => ({
  ...(bust && { chestCm: inchesToCm(bust) }),
  ...(waist && { waistCm: inchesToCm(waist) }),
  ...(hips && { hipsCm: inchesToCm(hips) }),
});
/** 5′5″, 143 lb. */
const SIZE = { heightCm: 165.1, weightKg: 143 * 0.45359237 };

const say = (cell: ShopCell) => (cell.kind === 'size' ? cell.size : cell.kind === 'stops' ? `stops ${cell.largest}` : cell.need);
/** What the six shops say, in SHOP_ORDER. */
const row = (body: ReturnType<typeof womens>, kind: PieceKind) => SHOP_ORDER.map((shop) => say(shopSize(shop, kind, body))).join(', ');

describe('shopSize: six shops from what she gave', () => {
  it.each([
    [
      'an Edikted top M and bottoms L',
      { worn: [wears('edikted', 'top', 'M'), wears('edikted', 'bottoms', 'L')] },
      { top: 'M, US 4, S, S, S, M', bottoms: 'L, US 6, M, M, M, M', dress: 'L, US 6, M, M, M, M' },
    ],
    [
      'a tape measure, 34.5 / 28 / 39.5 in',
      { overrides: inches(34.5, 28, 39.5) },
      { top: 'M, US 4, S, S, S, S', bottoms: 'L, US 6, M, M, M, M', dress: 'L, US 6, M, M, M, M' },
    ],
    ['height and weight', SIZE, { top: 'L, US 6, M, M, M, M', bottoms: 'L, US 6, M, M, M, M', dress: 'L, US 6, M, M, M, M' }],
    [
      'a Princess Polly top US 12 and bottoms US 14',
      { worn: [wears('princesspolly', 'top', 'US 12'), wears('princesspolly', 'bottoms', 'US 14')] },
      {
        top: 'stops XL, US 12, XL, stops XL, XL, XXL',
        bottoms: 'stops XL, US 14, stops 2XL, stops XL, stops XXL, stops 3XL',
        dress: 'stops XL, US 14, stops 2XL, stops XL, stops XXL, stops 3XL',
      },
    ],
  ])('%s', (_, record, expected) => {
    const body = womens(record);
    for (const kind of PIECE_KINDS) expect(row(body, kind), kind).toBe(expected[kind]);
  });

  it('asks for what’s missing, never a size', () => {
    const bust = womens({ overrides: inches(34.5) });
    expect(shopSize('alo', 'top', bust)).toEqual({ kind: 'size', size: 'S', own: false });
    for (const kind of ['bottoms', 'dress'] as const) expect(shopSize('alo', kind, bust)).toEqual({ kind: 'missing', need: 'waist-or-hips' });

    const bottoms = womens({ worn: [wears('edikted', 'bottoms', 'L')] });
    for (const kind of ['top', 'dress'] as const) expect(shopSize('edikted', kind, bottoms)).toEqual({ kind: 'missing', need: 'bust' });
  });
});

describe('missingNeed', () => {
  it('asks for the bust before the waist or hips', () => {
    expect(PIECE_KINDS.map((kind) => missingNeed(kind, womens({})))).toEqual(['bust', 'bust', 'waist-or-hips']);
  });

  it('a waist is enough when it’s typed, not when it’s worked out', () => {
    expect(missingNeed('bottoms', womens({ overrides: inches(undefined, 28) }))).toBeNull();
    expect(missingNeed('dress', womens({ overrides: inches(34.5, 28) }))).toBeNull();
    const { bodyType, parts, worn } = womens(SIZE);
    const { waist } = parts;
    expect(missingNeed('bottoms', { bodyType, parts: { waist }, worn })).toBe('waist-or-hips');
  });

  it('nothing is missing with a height and weight', () => {
    for (const kind of PIECE_KINDS) expect(missingNeed(kind, womens(SIZE))).toBeNull();
  });
});

describe('her own size', () => {
  const at = (shop: BrandKey, size: string, fit: WornFit = 'right', rest: Omit<BodyRecord, 'bodyType'> = {}) =>
    shopSize(shop, 'top', womens({ ...rest, worn: [wears(shop, 'top', size, fit)] }));

  it('one up when it’s tight, one down when it’s loose, within what the shop has', () => {
    expect(at('edikted', 'M')).toEqual({ kind: 'size', size: 'M', own: true });
    expect(at('edikted', 'M', 'tight')).toEqual({ kind: 'size', size: 'L', own: true });
    expect(at('edikted', 'M', 'loose')).toEqual({ kind: 'size', size: 'S', own: true });
    expect(at('edikted', 'XS', 'loose')).toEqual({ kind: 'size', size: 'XS', own: true });
    // The chart has an XXL; nothing is sold in it.
    expect(at('edikted', 'XL', 'tight')).toEqual({ kind: 'stops', largest: 'XL' });
  });

  it('wins over a tape measure that says otherwise', () => {
    expect(at('edikted', 'M', 'right', { overrides: inches(39) })).toEqual({ kind: 'size', size: 'M', own: true });
    const bottoms = womens({ overrides: inches(39, 34, 42), worn: [wears('edikted', 'bottoms', 'M')] });
    expect(shopSize('edikted', 'bottoms', bottoms)).toEqual({ kind: 'size', size: 'M', own: true });
  });

  it('isn’t used for men’s clothes', () => {
    const mens = shopBody({ bodyType: 'mens', ...SIZE, worn: [wears('edikted', 'top', 'XS')] });
    expect(shopSize('edikted', 'top', mens)).toMatchObject({ kind: 'size', own: false });
  });

  it('counts for the way she gave it: Oh Polly in letters, not in numbers', () => {
    const body = womens({ worn: [wears('ohpolly', 'top', 'S', 'tight')] });
    const letters = BODY_CHARTS['ohpolly-alpha'];
    const numbers = BODY_CHARTS.ohpolly;
    expect(chartAnswer(letters, letters.ranges, 'x-top', 'top', body)).toMatchObject({ size: 'M', own: { size: 'S', fit: 'tight' } });
    // Half a size over an S (88 cm) is 91 cm, in the 6.
    const byCm = chartAnswer(numbers, numbers.ranges, 'x-top', 'top', body);
    expect(byCm).toMatchObject({ kind: 'size', size: '6', places: [{ cm: 91, place: { at: 'in', size: '6' } }] });
    expect(byCm).not.toHaveProperty('own');
  });

  it('places everything it covers in the size to buy, not by cm', () => {
    const ED = BODY_CHARTS.edikted;
    const body = womens({ overrides: inches(39, 34, 42), worn: [wears('edikted', 'dress', 'M', 'loose')] });
    const answer = chartAnswer(ED, ED.ranges, 'x-dress', 'dress', body);
    expect(answer).toMatchObject({ kind: 'size', size: 'S', loose: false, own: { size: 'M', fit: 'loose' } });
    expect(answer.kind === 'size' && answer.places.map((p) => [p.measure, p.place, p.unused])).toEqual([
      ['bust', { at: 'in', size: 'S' }, undefined],
      ['waist', { at: 'in', size: 'S' }, undefined],
      ['hips', { at: 'in', size: 'S' }, undefined],
    ]);
  });
});

describe('her own size when the piece isn’t sold in it', () => {
  const PP = BODY_CHARTS.princesspolly;
  const pp = (size: string, fit: WornFit, handle: string) =>
    chartAnswer(PP, PP.ranges, handle, 'top', womens({ worn: [wears('princesspolly', 'top', size, fit)] }));

  it('too big: no size of hers, and the range that has it', () => {
    const answer = pp('US 12', 'tight', 'justina-top');
    expect(answer).toMatchObject({
      kind: 'too-big',
      largest: 'US 12',
      otherRange: { name: 'Curve', largest: 'US 20' },
      places: [{ measure: 'bust', place: { at: 'in', size: 'US 14' } }],
    });
    expect(answer).not.toHaveProperty('own');
  });

  it('past the end of the chart', () => {
    const alo = BODY_CHARTS.alo;
    const body = womens({ worn: [wears('alo', 'top', '2XL', 'tight')] });
    expect(chartAnswer(alo, alo.ranges, 'x-top', 'top', body)).toMatchObject({
      kind: 'too-big',
      largest: '2XL',
      places: [{ measure: 'bust', place: { at: 'above', largest: '2XL' } }],
    });
  });

  it('smaller than it comes in: the smallest, which may be loose', () => {
    const answer = pp('US 12', 'right', 'justina-top-curve');
    expect(answer).toMatchObject({ kind: 'size', size: 'US 14', loose: true, places: [{ place: { at: 'in', size: 'US 12' } }] });
    expect(answer).not.toHaveProperty('own');
  });

  it('hers is loose, and it’s the smallest this piece comes in: still her own, never called loose', () => {
    const ed = BODY_CHARTS.edikted;
    const body = womens({ worn: [wears('edikted', 'top', 'S', 'loose')] });
    expect(chartAnswer(ed, [{ sizes: ['S', 'M', 'L'] }], 'x-top', 'top', body)).toMatchObject({
      kind: 'size',
      size: 'S',
      loose: false,
      own: { size: 'S', fit: 'loose' },
    });
    // Her US 14 starts the Curve range.
    expect(pp('US 14', 'loose', 'justina-top-curve')).toMatchObject({ size: 'US 14', loose: false, own: { size: 'US 14', fit: 'loose' } });
  });

  it('hers is loose and the piece starts above it, or skips the next size down: not her own', () => {
    expect(pp('US 12', 'loose', 'justina-top-curve')).toMatchObject({ size: 'US 14', loose: true });
    expect(pp('US 12', 'loose', 'justina-top-curve')).not.toHaveProperty('own');
    const gap = chartAnswer(PP, [{ sizes: ['US 0', 'US 6'] }], 'x-top', 'top', womens({ worn: [wears('princesspolly', 'top', 'US 6', 'loose')] }));
    expect(gap).toMatchObject({ kind: 'size', size: 'US 4' });
    expect(gap).not.toHaveProperty('own');
  });

  it('a gap in the sizes it comes in: her size, which isn’t one of them', () => {
    const answer = chartAnswer(PP, [{ sizes: ['US 2', 'US 6'] }], 'x-top', 'top', womens({ worn: [wears('princesspolly', 'top', 'US 4')] }));
    expect(answer).toMatchObject({ kind: 'size', size: 'US 4', loose: false });
    expect(answer).not.toHaveProperty('own');
  });
});

describe('a dress where she told us her top or bottoms, not her dress size', () => {
  const ED = BODY_CHARTS.edikted;
  const dress = (record: Omit<BodyRecord, 'bodyType'>) => chartAnswer(ED, ED.ranges, 'x-dress', 'dress', womens(record));

  it('the larger of the two, each moved for its fit, and not her own size', () => {
    const answer = dress({ worn: [wears('edikted', 'top', 'L', 'tight'), wears('edikted', 'bottoms', 'M')] });
    expect(answer).toMatchObject({
      kind: 'size',
      size: 'XL',
      deciding: 'bust',
      places: [
        { measure: 'bust', place: { at: 'in', size: 'XL' } },
        { measure: 'waist', place: { at: 'in', size: 'M' } },
        { measure: 'hips', place: { at: 'in', size: 'M' } },
      ],
    });
    expect(answer).not.toHaveProperty('own');
  });

  it('her bottoms size counts for the hips, and for the waist only when she typed one', () => {
    const waist = (record: Omit<BodyRecord, 'bodyType'>) => {
      const answer = dress(record);
      return answer.kind === 'missing' ? answer : answer.places.find((p) => p.measure === 'waist');
    };
    const worn = [wears('edikted', 'top', 'S'), wears('edikted', 'bottoms', 'M')];
    expect(dress({ worn })).toMatchObject({ kind: 'size', size: 'M', deciding: 'hips' });
    expect(waist({ worn })).toMatchObject({ place: { at: 'in', size: 'M' }, unused: true });
    expect(waist({ worn, ...SIZE })).toMatchObject({ unused: true });
    expect(waist({ worn, overrides: inches(undefined, 28) })).not.toHaveProperty('unused');
    // Her dress size there covers it.
    expect(waist({ worn: [...worn, wears('edikted', 'dress', 'M')] })).not.toHaveProperty('unused');
  });

  it('a told bottoms size replaces a typed waist too; the bust still goes by cm', () => {
    // 34 in at the waist is an XL.
    const overrides = inches(34.5, 34);
    expect(dress({ overrides })).toMatchObject({ kind: 'size', size: 'XL' });
    expect(dress({ overrides, worn: [wears('edikted', 'bottoms', 'S')] })).toMatchObject({ kind: 'size', size: 'M', deciding: 'bust' });
  });

  it('a told top leaves the typed waist and hips as they are', () => {
    expect(dress({ overrides: inches(39, 28, 39.5), worn: [wears('edikted', 'top', 'S')] })).toMatchObject({ kind: 'size', size: 'L', deciding: 'hips' });
  });

  it('a dress size isn’t her own size for tops or bottoms there', () => {
    const body = womens({ worn: [wears('edikted', 'dress', 'M', 'tight')] });
    expect(shopSize('edikted', 'dress', body)).toEqual({ kind: 'size', size: 'L', own: true });
    // 90.5 cm at the bust.
    expect(shopSize('edikted', 'top', body)).toEqual({ kind: 'size', size: 'L', own: false });
  });
});

it('an estimated waist is shown, never counted', () => {
  // Edikted's bottoms L: 78.75 cm at the waist, which is Alo's L; the hips are its M.
  const alo = BODY_CHARTS.alo;
  const answer = chartAnswer(alo, alo.ranges, 'x-pant', 'bottoms', womens({ worn: [wears('edikted', 'bottoms', 'L')] }));
  expect(answer).toMatchObject({ kind: 'size', size: 'M', deciding: 'hips', places: [{ measure: 'waist', unused: true }, { measure: 'hips' }] });
});
