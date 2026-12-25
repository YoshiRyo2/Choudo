import { describe, expect, it } from 'vitest';
import type { BodyInput } from '../domain/body';
import type { BodyChartAnswer, BrandProduct } from '../domain/links';
import { shopBody, type ShopBody, type WornFit } from '../domain/sizes';
import { brandChartAnswer } from './brandText';
import { bodyChartWhy } from './checkText';
import {
  ALSO_FITS_YOU,
  brandSizeLine,
  forYouLine,
  MEASUREMENTS_STAY,
  needsBetterFit,
  ownSizeLine,
  photoCredit,
  shopButtonSize,
  sizeTagNote,
  tapeMarks,
  tryInFittingRoom,
} from './itemText';

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
/** FAKE: a made-up product, sized by Edikted's real chart. */
const top: BrandProduct = {
  id: 'edikted:1',
  chartKey: 'edikted',
  handle: 'lace-top',
  title: 'Lace Top',
  url: 'https://edikted.com/products/lace-top',
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: null,
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['XS', 'S', 'M', 'L', 'XL'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
};
const dress: BrandProduct = { ...top, handle: 'lace-dress', kind: 'dress' };
const bodyWith = (overrides: BodyInput['overrides'], bodyType: BodyInput['bodyType'] = 'womens') =>
  shopBody({ heightCm: 165, weightKg: 58, bodyType, overrides });

/** Where a body with everything falls on a piece's sizes. */
const placesOn = (piece: BrandProduct, body: ShopBody) => brandChartAnswer(piece, body) as BodyChartAnswer;

describe('brandSizeLine', () => {
  const bustM = bodyWith({ chestCm: 87 });

  it('the recommended size: the Check tab’s why', () => {
    expect(brandSizeLine(top, bustM, 'M')).toBe(bodyChartWhy(placesOn(top, bustM), 'womens'));
  });

  it('smaller and larger sizes say what’s wrong, by the chart', () => {
    expect(brandSizeLine(top, bustM, 'S')).toBe('By their chart, S is too small for your bust.');
    expect(brandSizeLine(top, bustM, 'L')).toBe('By their chart, L is roomy for your bust.');
  });

  it('a saved product that’s no longer listed: nothing about stock', () => {
    const unlisted: BrandProduct = { ...top, sizesInStock: [], unlisted: true };
    for (const size of top.sizes) expect(brandSizeLine(unlisted, bustM, size)).toBe(brandSizeLine(top, bustM, size));
  });

  it('measurements in different sizes', () => {
    const split = bodyWith({ chestCm: 87, waistCm: 71, hipsCm: 100 });
    expect(brandSizeLine(dress, split, 'M')).toBe('By their chart, M fits your bust and waist but is too small for your hips.');
    expect(brandSizeLine(dress, split, 'XL')).toBe('By their chart, XL is roomy for your bust, waist and hips.');
  });

  it('above the chart every size is too small; below it every other size is roomy', () => {
    const big = bodyWith({ chestCm: 115 });
    for (const size of top.sizes) expect(brandSizeLine(top, big, size)).toBe(`By their chart, ${size} is too small for your bust.`);
    expect(brandSizeLine(top, bodyWith({ chestCm: 74 }), 'S')).toBe('By their chart, S is roomy for your bust.');
  });

  it('an estimated waist never counts in another size’s sentence', () => {
    const noWaist = bodyWith({ chestCm: 87, hipsCm: 100 });
    expect(brandChartAnswer(dress, noWaist)).toMatchObject({ size: 'L' });
    for (const size of ['XS', 'S', 'M', 'XL']) expect(brandSizeLine(dress, noWaist, size)).not.toContain('waist');
  });

  it('says when the size is sold out, yours or not', () => {
    const soldOut = { ...top, sizesInStock: ['S'] };
    expect(brandSizeLine(soldOut, bustM, 'M')).toBe(`${brandSizeLine(top, bustM, 'M')} Sold out when we last checked.`);
    expect(brandSizeLine(soldOut, bustM, 'L')).toBe('By their chart, L is roomy for your bust. Sold out when we last checked.');
  });

  it('a kind we can’t size yet asks for what’s missing', () => {
    expect(brandSizeLine(dress, shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } }), 'M')).toBe('Add your waist or hips');
  });

  it('a men’s body has a chest', () => {
    expect(brandSizeLine(top, bodyWith({ chestCm: 87 }, 'mens'), 'S')).toBe('By their chart, S is too small for your chest.');
  });
});

describe('ownSizeLine', () => {
  const line = (size: string, fit: WornFit = 'right', own = 'M', where: 'check' | 'item' = 'check') => ownSizeLine({ size: own, fit }, size, ALL_SIZES, where);

  it('the size she wears, in the words each screen uses', () => {
    expect(line('M')).toBe('You wear an M here.');
    expect(ownSizeLine({ size: 'US 6', fit: 'right' }, 'US 6', ['US 4', 'US 6'], 'check')).toBe('You wear a US 6 here.');
    expect(line('M', 'right', 'M', 'item')).toBe('M is the size you wear here.');
  });

  it('any other size: how far it is from hers', () => {
    expect(line('S')).toBe('S is a size smaller than you wear here.');
    expect(line('L')).toBe('L is a size bigger than you wear here.');
    expect(line('XL')).toBe('XL is 2 sizes bigger than you wear here.');
    expect(line('XS')).toBe('XS is 2 sizes smaller than you wear here.');
  });

  it('hers is tight or loose: the next size says to try it, and hers is still the one she wears', () => {
    for (const where of ['check', 'item'] as const) {
      expect(line('L', 'tight', 'M', where)).toBe('Your M is a bit tight, so try an L.');
      expect(line('S', 'loose', 'M', where)).toBe('Your M is a bit loose, so try an S.');
      expect(line('M', 'tight', 'M', where)).toBe('M is the size you wear here.');
      expect(line('M', 'loose', 'M', where)).toBe('M is the size you wear here.');
    }
    expect(line('S', 'tight')).toBe('S is a size smaller than you wear here.');
    expect(line('L', 'loose')).toBe('L is a size bigger than you wear here.');
  });

  it('loose in the smallest there is', () => {
    expect(line('XS', 'loose', 'XS')).toBe('Your XS is a bit loose, and it’s their smallest size.');
  });
});

describe('brandSizeLine at a shop where she told us her size', () => {
  const wears = (fit: WornFit) => shopBody({ bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit }] });

  it('goes by her size, not where her bust falls', () => {
    expect(top.sizes.map((size) => brandSizeLine(top, wears('right'), size))).toEqual([
      'XS is 2 sizes smaller than you wear here.',
      'S is a size smaller than you wear here.',
      'M is the size you wear here.',
      'L is a size bigger than you wear here.',
      'XL is 2 sizes bigger than you wear here.',
    ]);
    expect(brandSizeLine(top, wears('right'), 'M', 'check')).toBe('You wear an M here.');
    expect(brandSizeLine(top, wears('tight'), 'L')).toBe('Your M is a bit tight, so try an L.');
  });

  it('hers is loose and the smallest this piece comes in: says so, unless it’s the shop’s smallest', () => {
    const loose = (size: string) => shopBody({ bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size, fit: 'loose' }] });
    const fromS: BrandProduct = { ...top, sizes: ['S', 'M', 'L'], sizesInStock: ['S', 'M', 'L'] };
    for (const where of ['check', 'item'] as const) {
      expect(brandSizeLine(fromS, loose('S'), 'S', where)).toBe('Your S is a bit loose, and it’s the smallest this piece comes in.');
      expect(brandSizeLine(fromS, loose('S'), 'M', where)).toBe('M is a size bigger than you wear here.');
      expect(brandSizeLine(top, loose('XS'), 'XS', where)).toBe('Your XS is a bit loose, and it’s their smallest size.');
      expect(brandSizeLine(top, loose('S'), 'S', where)).toBe('S is the size you wear here.');
    }
    expect(needsBetterFit(brandChartAnswer(fromS, loose('S')))).toBe(false);
  });

  it('still says when it’s sold out', () => {
    expect(brandSizeLine({ ...top, sizesInStock: ['S'] }, wears('right'), 'M', 'check')).toBe('You wear an M here. Sold out when we last checked.');
  });

  it('bottoms when she told only a top keep the ordinary lines', () => {
    const bottoms: BrandProduct = { ...top, handle: 'lace-skirt', kind: 'bottoms' };
    const body = shopBody({ bodyType: 'womens', overrides: { hipsCm: 96 }, worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] });
    expect(brandSizeLine(bottoms, body, 'M')).toBe('Your hips are in their M.');
    expect(brandSizeLine(bottoms, body, 'S')).toBe('By their chart, S is too small for your hips.');
  });
});

describe('shopButtonSize', () => {
  it('names the picked size only when you can buy it', () => {
    expect(shopButtonSize('M', ['S', 'M'])).toBe('M');
    expect(shopButtonSize('XS', ['S', 'M'])).toBeUndefined();
  });
});

describe('needsBetterFit', () => {
  const needs = (piece: BrandProduct, overrides: BodyInput['overrides']) => needsBetterFit(brandChartAnswer(piece, bodyWith(overrides)));

  it('measurements in one size, or in different ones', () => {
    expect(needs(dress, { chestCm: 87, waistCm: 71, hipsCm: 96 })).toBe(false);
    expect(needs(dress, { chestCm: 87, waistCm: 71, hipsCm: 100 })).toBe(true);
  });

  it('on a boundary counts as the larger size', () => {
    // 86.4 cm is Edikted's S / M boundary.
    expect(needs(dress, { chestCm: 86.4, waistCm: 71, hipsCm: 96 })).toBe(false);
  });

  it('smaller than its smallest size, even with another measurement in it, or bigger than its largest', () => {
    expect(needs(top, { chestCm: 74 })).toBe(true);
    expect(needs(dress, { chestCm: 74, waistCm: 62, hipsCm: 86 })).toBe(true);
    expect(needs(top, { chestCm: 115 })).toBe(true);
  });

  it('an estimated waist in another size doesn’t count', () => {
    const model = bodyWith({ chestCm: 87, hipsCm: 96 });
    const answer = placesOn(dress, model);
    expect(answer.places.find((p) => p.measure === 'waist')).toMatchObject({ unused: true, place: { size: 'L' } });
    expect(needsBetterFit(answer)).toBe(false);
  });

  it('never for her own size there, or for a kind we can’t size yet', () => {
    // Her cm would split over an S and an L; her own size is an M.
    const overrides = { chestCm: 84, waistCm: 78, hipsCm: 101 };
    const body = shopBody({ bodyType: 'womens', overrides, worn: [{ shop: 'edikted', kind: 'dress', size: 'M', fit: 'right' }] });
    expect(needsBetterFit(brandChartAnswer(dress, shopBody({ bodyType: 'womens', overrides })))).toBe(true);
    expect(needsBetterFit(brandChartAnswer(dress, body))).toBe(false);
    expect(needsBetterFit(brandChartAnswer(dress, shopBody({ bodyType: 'womens', overrides: { chestCm: 84 } })))).toBe(false);
  });
});

describe('tapeMarks', () => {
  const marks = (chestCm: number, sizes = ALL_SIZES) => {
    const piece = { ...top, sizes };
    return tapeMarks(placesOn(piece, bodyWith({ chestCm })), piece, 'womens');
  };

  it('in the middle of a size, on a boundary, and off either end', () => {
    expect(marks(87)).toEqual([{ label: 'bust', at: 2.5 / 6 }]);
    expect(marks(86.4)).toEqual([{ label: 'bust', at: 2 / 6 }]);
    expect(marks(74)).toEqual([{ label: 'bust', at: 0 }]);
    expect(marks(115)).toEqual([{ label: 'bust', at: 1 }]);
  });

  it('a size the piece doesn’t come in: the end nearest it', () => {
    expect(marks(104, ['XS', 'S', 'M'])).toEqual([{ label: 'bust', at: 1 }]);
    expect(marks(81, ['M', 'L'])).toEqual([{ label: 'bust', at: 0 }]);
  });

  it('leaves out an estimated waist', () => {
    const model = bodyWith({ chestCm: 87, hipsCm: 100 });
    expect(tapeMarks(placesOn(dress, model), dress, 'womens').map((m) => m.label)).toEqual(['bust', 'hips']);
  });

  it('a men’s body has a chest', () => {
    expect(tapeMarks(placesOn(top, bodyWith({ chestCm: 87 }, 'mens')), top, 'mens')[0]!.label).toBe('chest');
  });
});

describe('the item page’s fixed words, one copy for the website and the phone', () => {
  it('says them as the website always has', () => {
    expect(MEASUREMENTS_STAY).toBe('Your measurements never leave your device.');
    expect(ALSO_FITS_YOU).toBe('Also fits you');
    expect(photoCredit('Edikted')).toBe('Photo: Edikted, shown unchanged');
    expect(forYouLine('M')).toBe('M for you');
    expect(tryInFittingRoom('3XL')).toBe('Try 3XL in the fitting room');
  });

  it('the hang tag says your size, or the one you’re trying on', () => {
    expect(sizeTagNote('M', 'M')).toBe('your size');
    expect(sizeTagNote('S', 'M')).toBe('trying on');
  });
});
