import { describe, expect, it } from 'vitest';
import { bodyChartName, measureRanges, pieceKindOf, pieceSizingOf, pieceType } from './bodyChartFit';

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

describe('measureRanges', () => {
  it('turns points into ranges halfway to the next size', () => {
    /** FAKE: one number per size. */
    const FAKE_POINTS = {
      sizes: [
        { label: 'P1', bust: 30, waist: 24, hips: 34 },
        { label: 'P2', bust: 32, waist: 26, hips: 36 },
        { label: 'P3', bust: 36, waist: 30, hips: 40 },
      ],
      unit: 'in' as const,
    };
    const toIn = (r: readonly [number, number]) => r.map((v) => Math.round((v / 2.54) * 10) / 10);
    expect(measureRanges(FAKE_POINTS, 'bust').map(toIn)).toEqual([
      [29, 31],
      [31, 34],
      [34, 38],
    ]);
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
