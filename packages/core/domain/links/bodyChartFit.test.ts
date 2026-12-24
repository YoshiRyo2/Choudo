import { describe, expect, it } from 'vitest';
import { bodyChartAnswer, bodyChartName, measureRanges, pieceKindOf, pieceSizingOf, pieceType } from './bodyChartFit';
import { BODY_CHARTS, inchesToCm, type PrintedSize, type SizeRange } from './bodyCharts';

/** FAKE: a made-up chart for the matcher's rules, not any brand's numbers. Ranges, with a shared edge and a gap. */
const FAKE_RANGES = {
  sizes: [
    { label: 'A', bust: [30, 32], waist: [24, 26], hips: [34, 36] },
    { label: 'B', bust: [32, 34], waist: [27, 29], hips: [36, 38] },
    { label: 'C', bust: [34, 36], waist: [29, 31], hips: [39, 41] },
  ] satisfies PrintedSize[],
  ranges: [{ sizes: ['A', 'B', 'C'] }] as SizeRange[],
  unit: 'in' as const,
};
/** FAKE: one number per size. */
const FAKE_POINTS = {
  sizes: [
    { label: 'P1', bust: 30, waist: 24, hips: 34 },
    { label: 'P2', bust: 32, waist: 26, hips: 36 },
    { label: 'P3', bust: 36, waist: 30, hips: 40 },
  ] satisfies PrintedSize[],
  ranges: [{ sizes: ['P1', 'P2', 'P3'] }] as SizeRange[],
  unit: 'in' as const,
};
/** FAKE: a "Big" range for handles ending -big, sold in C only. */
const FAKE_TWO_RANGES = { ...FAKE_RANGES, ranges: [{ name: 'Big', handle: /-big$/, sizes: ['C'] }, { sizes: ['A', 'B'] }] as SizeRange[] };

const inches = (b: { bust?: number; waist?: number; hips?: number }) =>
  Object.fromEntries(Object.entries(b).map(([k, v]) => [k, inchesToCm(v)])) as Record<string, number>;

describe('pieceKindOf', () => {
  it.each([
    ['lucky-one-lace-mini-dress-black', 'dress'],
    ['yumiko-romper-black-curve', 'dress'],
    ['anjelena-faux-leather-midi-skirt-red', 'bottoms'],
    ['wavez-baggy-low-rise-jorts-check', 'bottoms'],
    ['mikey-mid-rise-baggy-jeans-chocolate', 'bottoms'],
    ['gigi-skort-black-petite', 'bottoms'],
    ['edikted-contrast-foldover-sweatpants', 'bottoms'],
    ['wellness-off-the-shoulder-sweatshirt-blue', 'top'],
    ['justina-bandage-top-cream', 'top'],
    ['trevonn-button-up-knit-cardigan-beige', 'top'],
    ['ace-player-funnel-neck-faux-leather-jacket-black', 'top'],
    // The last word that names a piece wins.
    ['button-up-shirt-dress-white', 'dress'],
    ['short-sleeve-tee-grey', 'top'],
    // Only a length: a dress.
    ['lucia-mini-black', 'dress'],
  ] as const)('%s → %s', (handle, kind) => {
    expect(pieceKindOf({ handle })).toBe(kind);
  });

  it('falls back to the collection’s words, then asks (null)', () => {
    expect(pieceKindOf({ handle: 's19743_burgundy', collection: 'mini-dresses' })).toBe('dress');
    expect(pieceKindOf({ handle: 's12822_black', collection: 'skirts' })).toBe('bottoms');
    expect(pieceKindOf({ handle: 's25345_pink', collection: 'tops' })).toBe('top');
    expect(pieceKindOf({ handle: 's19743_burgundy', collection: 'new-arrivals' })).toBeNull();
    expect(pieceKindOf({ handle: 's19743_burgundy' })).toBeNull();
    expect(pieceKindOf({ handle: 'amallea-faux-fur-collar-longline-coat-black' })).toBeNull();
  });

  it('reads Alo’s colon-separated product types', () => {
    expect(pieceKindOf({ handle: 'w2791r-x', collection: 'women:tops:tanks' })).toBe('top');
  });
});

describe('pieceSizingOf', () => {
  // Handles from Alo's store, 23 Dec 2026.
  it.each([
    // Its style code: m for men's sizes, w for women's.
    ['m1204r-the-triumph-crew-neck-tee-black', 'mens'],
    ['w2791r-ribbed-delicate-lounge-tank-taupe', 'womens'],
    // The men's piece listed again for women: the same item, in men's sizes.
    ['m3222r-cable-knit-crew-neck-sweater-bone-womens', 'mens'],
    // A word of its own, when the code is unisex, an accessory's, or an old w- one on a unisex piece.
    ['u3041rg-accolade-full-zip-hoodie-gravel-mens', 'mens'],
    ['w3550rg-accolade-hoodie-black-mens', 'mens'],
    ['a0660w-women-s-lettuce-edge-sock-dark-ruby', 'womens'],
    // Sold to men, to women, and to men: these don't say.
    ['u4061p-alpine-hooded-jacket-espresso-heather', null],
    ['u3031rg-accolade-crew-neck-pullover-vintage-pink', null],
    ['triumph-crew-neck-tee-black', null],
    // The code is a letter and digits, at the start: not an m further in, nor a word that begins with one (made up).
    ['jsm0007-black-onyx-mala-8mm', null],
    ['mesh-crew-neck-tee-black', null],
    ['warm-up-crew-neck-tee-black', null],
  ] as const)('Alo: %s → %s', (handle, sizing) => {
    expect(pieceSizingOf({ chart: 'alo', handle })).toBe(sizing);
  });

  it('a handle that doesn’t say: the collection it was opened from may', () => {
    const jacket = { chart: 'alo', handle: 'u4061p-alpine-hooded-jacket-black' } as const;
    expect(pieceSizingOf({ ...jacket, collection: 'mens-jackets' })).toBe('mens');
    expect(pieceSizingOf({ ...jacket, collection: 'men-sale-shirts-1' })).toBe('mens');
    expect(pieceSizingOf({ ...jacket, collection: 'womens-jackets' })).toBe('womens');
    // A women's collection, but nothing in the link says so: only whole words count.
    expect(pieceSizingOf({ ...jacket, collection: 'borrowed-from-the-boys' })).toBeNull();
    // Both words (a made-up name) say neither.
    expect(pieceSizingOf({ ...jacket, collection: 'mens-and-womens-jackets' })).toBeNull();
  });

  it('a handle that does say beats the collection it was opened from', () => {
    // Alo shows some men's pieces among its women's: they're still in men's sizes.
    expect(pieceSizingOf({ chart: 'alo', handle: 'm3222r-cable-knit-crew-neck-sweater-bone-womens', collection: 'womens-shop-all' })).toBe('mens');
    expect(pieceSizingOf({ chart: 'alo', handle: 'w2791r-ribbed-delicate-lounge-tank-taupe', collection: 'mens-shop-all' })).toBe('womens');
    expect(pieceSizingOf({ chart: 'whitefox', handle: 'longline-tee-black-mens', collection: 'womens-tees' })).toBe('mens');
  });

  it.each(['princesspolly', 'edikted', 'ohpolly', 'whitefox', 'meshki'] as const)('%s sells women’s pieces only: women’s unless the link says men’s', (chart) => {
    expect(pieceSizingOf({ chart, handle: 'm12-longline-tee-black' })).toBe('womens');
    expect(pieceSizingOf({ chart, handle: 'longline-tee-black-mens' })).toBe('mens');
    expect(pieceSizingOf({ chart, handle: 'longline-tee-black', collection: 'mens-tees' })).toBe('mens');
  });
});

describe('bodyChartName', () => {
  it('title-cases a handle of words, and gives none for a style code', () => {
    expect(bodyChartName('lucky-one-lace-mini-dress-black')).toBe('Lucky One Lace Mini Dress Black');
    expect(bodyChartName('s19743_burgundy')).toBeNull();
    expect(bodyChartName('acc3629_gold')).toBeNull();
    expect(bodyChartName('w2791r-ribbed-delicate-lounge-tank-taupe')).toBe('Ribbed Delicate Lounge Tank Taupe');
  });
});

describe('bodyChartAnswer (FAKE charts)', () => {
  it('finds the size a measurement is inside', () => {
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'top', inches({ bust: 31 }))).toEqual({
      kind: 'size',
      size: 'A',
      deciding: 'bust',
      places: [{ measure: 'bust', cm: inchesToCm(31), place: { at: 'in', size: 'A' } }],
      loose: false,
    });
  });

  it('on a shared edge or in a gap: between, and the larger', () => {
    const edge = bodyChartAnswer(FAKE_RANGES, 'x', 'top', inches({ bust: 32 }));
    expect(edge).toMatchObject({ size: 'B', places: [{ place: { at: 'between', lower: 'A', upper: 'B' } }] });
    const gap = bodyChartAnswer(FAKE_RANGES, 'x', 'bottoms', inches({ waist: 26.5, hips: 35 }));
    expect(gap).toMatchObject({ size: 'B', deciding: 'waist' });
    expect(gap!.places[0]!.place).toEqual({ at: 'between', lower: 'A', upper: 'B' });
  });

  it('counts a typed value a hair off the chart’s rounded edge as on it', () => {
    // 32 in typed = 81.28 cm; the chart's 32 in = 81.3 cm.
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'top', { bust: 32 * 2.54 })).toMatchObject({ size: 'B', places: [{ place: { at: 'between' } }] });
  });

  it('mixed sizes: the largest wins and names the measurement that decides', () => {
    const a = bodyChartAnswer(FAKE_RANGES, 'x', 'dress', inches({ bust: 31, waist: 28, hips: 40 }));
    expect(a).toMatchObject({ kind: 'size', size: 'C', deciding: 'hips', loose: false });
    expect(a!.places.map((p) => p.measure)).toEqual(['bust', 'waist', 'hips']);
  });

  it('uses only the measurements a kind needs', () => {
    // Bust in C, but bottoms go by waist and hips.
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'bottoms', inches({ bust: 35, waist: 25, hips: 35 }))).toMatchObject({ size: 'A' });
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'top', {})).toBeNull();
  });

  it('an estimated waist never decides: it stays in places, marked unused', () => {
    // Waist in C, bust and hips in A: the estimated waist is left out, so A.
    const dress = bodyChartAnswer(FAKE_RANGES, 'x', 'dress', inches({ bust: 31, waist: 30, hips: 35 }), ['bust', 'waist', 'hips']);
    expect(dress).toMatchObject({ kind: 'size', size: 'A', deciding: 'bust' });
    expect(dress!.places).toEqual([
      { measure: 'bust', cm: inchesToCm(31), place: { at: 'in', size: 'A' } },
      { measure: 'waist', cm: inchesToCm(30), place: { at: 'in', size: 'C' }, unused: true },
      { measure: 'hips', cm: inchesToCm(35), place: { at: 'in', size: 'A' } },
    ]);
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'bottoms', inches({ waist: 30, hips: 35 }), ['waist', 'hips'])).toMatchObject({ size: 'A', deciding: 'hips' });
    // An estimated waist above the chart doesn't make it too big.
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'bottoms', inches({ waist: 40, hips: 35 }), ['waist'])).toMatchObject({ kind: 'size', size: 'A' });
  });

  it('a typed waist still decides; an estimated one alone keeps today’s answer', () => {
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'dress', inches({ bust: 31, waist: 30, hips: 35 }), ['bust', 'hips'])).toMatchObject({
      size: 'C',
      deciding: 'waist',
    });
    const alone = bodyChartAnswer(FAKE_RANGES, 'x', 'bottoms', inches({ waist: 30 }), ['waist']);
    expect(alone).toMatchObject({ size: 'C', deciding: 'waist' });
    expect(alone!.places[0]).not.toHaveProperty('unused');
  });

  it('below the smallest size: the smallest, which may be loose', () => {
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'top', inches({ bust: 28 }))).toMatchObject({
      kind: 'size',
      size: 'A',
      loose: true,
      places: [{ place: { at: 'below', smallest: 'A' } }],
    });
  });

  it('above the largest size: no size', () => {
    expect(bodyChartAnswer(FAKE_RANGES, 'x', 'dress', inches({ bust: 31, waist: 25, hips: 42 }))).toEqual({
      kind: 'too-big',
      largest: 'C',
      places: [
        { measure: 'bust', cm: inchesToCm(31), place: { at: 'in', size: 'A' } },
        { measure: 'waist', cm: inchesToCm(25), place: { at: 'in', size: 'A' } },
        { measure: 'hips', cm: inchesToCm(42), place: { at: 'above', largest: 'C' } },
      ],
    });
  });

  it('turns points into ranges halfway to the next size', () => {
    const toIn = (r: readonly [number, number]) => r.map((v) => Math.round((v / 2.54) * 10) / 10);
    expect(measureRanges(FAKE_POINTS, 'bust').map(toIn)).toEqual([
      [29, 31],
      [31, 34],
      [34, 38],
    ]);
    const size = (bust: number) => bodyChartAnswer(FAKE_POINTS, 'x', 'top', inches({ bust }));
    expect(size(30.5)).toMatchObject({ size: 'P1', loose: false });
    expect(size(31)).toMatchObject({ size: 'P2', places: [{ place: { at: 'between', lower: 'P1', upper: 'P2' } }] });
    expect(size(33.5)).toMatchObject({ size: 'P2' });
    expect(size(37)).toMatchObject({ size: 'P3' });
    expect(size(28.5)).toMatchObject({ size: 'P1', loose: true });
    expect(size(38.5)).toMatchObject({ kind: 'too-big', largest: 'P3' });
  });

  it('only recommends a size the piece is sold in, and names the range that has it', () => {
    expect(bodyChartAnswer(FAKE_TWO_RANGES, 'tee', 'top', inches({ bust: 35 }))).toMatchObject({
      kind: 'too-big',
      largest: 'B',
      otherRange: { name: 'Big', largest: 'C' },
    });
    expect(bodyChartAnswer(FAKE_TWO_RANGES, 'tee-big', 'top', inches({ bust: 31 }))).toMatchObject({ kind: 'size', size: 'C', loose: true });
    expect(bodyChartAnswer(FAKE_TWO_RANGES, 'tee', 'top', inches({ bust: 37 }))).not.toHaveProperty('otherRange');
  });
});

describe('bodyChartAnswer, the new charts', () => {
  it('Oh Polly alpha: 88 cm at the bust is an S (cm, as printed)', () => {
    expect(bodyChartAnswer(BODY_CHARTS['ohpolly-alpha'], 'x-dress', 'top', { bust: 88 })).toMatchObject({ kind: 'size', size: 'S' });
  });

  it('Princess Polly letters: 33.5 in is XS/S; 34 in, the edge XS/S and S/M share, is S/M', () => {
    const letters = (bust: number) => bodyChartAnswer(BODY_CHARTS['princesspolly-letters'], 'justina-bandage-top-cream', 'top', inches({ bust }));
    expect(letters(33.5)).toMatchObject({ kind: 'size', size: 'XS/S' });
    expect(letters(34)).toMatchObject({ kind: 'size', size: 'S/M', places: [{ place: { at: 'between', lower: 'XS/S', upper: 'S/M' } }] });
  });
});

describe('bodyChartAnswer, the real charts', () => {
  const edikted = (kind: 'top' | 'dress' | 'bottoms', body: { bust?: number; waist?: number; hips?: number }) =>
    bodyChartAnswer(BODY_CHARTS.edikted, 's19743_burgundy', kind, inches(body));

  it('Edikted: a shared edge is between the two sizes, the larger recommended', () => {
    for (const [bust, lower, upper] of [
      [32.5, 'XS', 'S'],
      [34, 'S', 'M'],
      [35.5, 'M', 'L'],
      [38, 'L', 'XL'],
    ] as const) {
      expect(edikted('top', { bust }), `${bust}`).toMatchObject({ size: upper, places: [{ place: { at: 'between', lower, upper } }] });
    }
    expect(edikted('bottoms', { waist: 25, hips: 33.5 })!.places[0]!.place).toEqual({ at: 'between', lower: 'XS', upper: 'S' });
    expect(edikted('bottoms', { waist: 32, hips: 39.5 })).toMatchObject({ size: 'XL', deciding: 'waist' });
  });

  it('Edikted: a gap is between too', () => {
    expect(edikted('bottoms', { waist: 27.2, hips: 35.5 })).toMatchObject({ size: 'M', deciding: 'waist' });
    expect(edikted('bottoms', { waist: 29.7, hips: 37.5 })).toMatchObject({ size: 'L', deciding: 'waist' });
    expect(edikted('bottoms', { waist: 24.5, hips: 34.7 })).toMatchObject({ size: 'S', deciding: 'hips' });
    expect(edikted('bottoms', { waist: 24.5, hips: 38.7 })).toMatchObject({ size: 'L', deciding: 'hips' });
  });

  it('Edikted: XXL on the chart is past what its pieces are sold in (XL)', () => {
    expect(edikted('top', { bust: 39.7 })).toMatchObject({ kind: 'too-big', largest: 'XL' });
    expect(edikted('top', { bust: 39.7 })!.places[0]!.place).toEqual({ at: 'between', lower: 'XL', upper: 'XXL' });
  });

  it('Princess Polly: US 4, a regular piece above US 12 points to Curve, a Curve piece below US 14 may be loose', () => {
    const pp = (handle: string, bust: number) => bodyChartAnswer(BODY_CHARTS.princesspolly, handle, 'top', inches({ bust }));
    expect(pp('justina-bandage-top-cream', 34)).toMatchObject({ kind: 'size', size: 'US 4', loose: false });
    expect(pp('justina-bandage-top-cream', 35)).toMatchObject({ size: 'US 6', places: [{ place: { at: 'between', lower: 'US 4', upper: 'US 6' } }] });
    expect(pp('justina-bandage-top-cream', 45)).toEqual(expect.objectContaining({ kind: 'too-big', largest: 'US 12', otherRange: { name: 'Curve', largest: 'US 20' } }));
    expect(pp('elaia-3-4-sleeve-top-black-curve', 34)).toMatchObject({ kind: 'size', size: 'US 14', loose: true });
    expect(pp('elaia-3-4-sleeve-top-black-curve', 49)).toMatchObject({ kind: 'size', size: 'US 16', loose: false });
  });
});

describe('pieceType', () => {
  it.each([
    ['dress', 'Zaylee Sequin Mini Dress', 'mini'],
    ['dress', 'Raygan Faux Suede Midi Dress Camel', 'midi'],
    ['dress', 'Esmira Halter Maxi Dress Navy Check', 'maxi'],
    ['dress', 'Soft Haze Keyhole Detail Playsuit Brown Check', 'romper'],
    ['top', 'Korinna Knit Zip Up Hoodie', 'sweatshirt'],
    ['top', 'Sashah Knit Henley Top', 'knit'],
    ['top', 'Nyllah Halter Lace Trim Corset Top Red', 'corset'],
    ['top', 'Lorraine Striped Long Sleeve T Shirt', 'tee'],
    ['top', 'Amirrah Asymmetrical Collared Shirt White', 'shirt'],
    ['bottoms', 'Bunni Low Rise Bootcut Jeans', 'jeans'],
    ['bottoms', 'Double Belt Pleated Denim Micro Skort', 'skirt'],
    ['bottoms', 'Lydee Lace Up Mini Shorts Washed Black', 'shorts'],
  ] as const)('%s: %s is %s', (kind, title, type) => {
    expect(pieceType({ kind, title, handle: 's1_black' })).toBe(type);
  });

  it('reads the link when the name says nothing, else gives the kind', () => {
    expect(pieceType({ kind: 'dress', title: 'Lucky One', handle: 'lucky-one-lace-mini-dress-black' })).toBe('mini');
    expect(pieceType({ kind: 'top', title: 'Shiry Long Sleeve V Neck Top', handle: 's2_white' })).toBe('top');
  });

  it('only reads words for its own kind: a short-sleeve top isn’t shorts', () => {
    expect(pieceType({ kind: 'top', title: 'Short Sleeve Top', handle: 's3' })).toBe('top');
  });
});
