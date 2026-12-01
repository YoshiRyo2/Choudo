import { describe, expect, it } from 'vitest';
import { looksLikeSizeGuide, rankSizeGuideControls } from './sizeGuide';

const GAP_RELATED =
  'Related items\nOrganic Cotton Poplin Big Shirt\n100% Cotton Authentic Oversized T-Shirt\nOrganic Cotton Poplin Tie-Neck Big Shirt\n100% Cotton Authentic Shrunken T-Shirt\nVintageSoft Oversized Logo Sweatshirt\nVintageSoft Relaxed Hoodie\nShow more';
const EDIKTED_GUIDE =
  'Apparel Size Guide\nMeasurement unit\nin\ncm\nSize\tBust\tWaist\tHip\nXS\t31.5–32.5\t24–25\t33–34.5\nS\t32.5–34\t25–27\t35–36.5\nM\t34–35.5\t27.5–29.5\t37–38.5';

describe('rankSizeGuideControls', () => {
  it('tries a control named exactly "Size Guide" first, and never one that names no guide', () => {
    expect(rankSizeGuideControls(['Related items', 'Size Guide', "Shop by size & measurements guide for all of our women's collections"])).toEqual([1, 2]);
  });

  it('ranks exact names, then names containing size guide or size chart, then measurements and fit guide', () => {
    const texts = ['Fit Guide', 'View the size chart for this item', ' SIZE  CHART ', 'Size & Fit', 'Measurements'];
    expect(rankSizeGuideControls(texts)).toEqual([2, 3, 1, 0, 4]);
  });

  it("still offers controls named for sizing or size and fit in longer words (Fit & Sizing, Size & Fit details)", () => {
    expect(rankSizeGuideControls(['Fit & Sizing', 'Size & Fit details', 'Sizing info', 'Related items'])).toEqual([0, 1, 2]);
  });

  it('never ranks a text over 40 characters first', () => {
    const texts = ['Click here to see our full size guide for every collection we sell', 'Fit guide'];
    expect(rankSizeGuideControls(texts)[0]).toBe(1);
  });
});

describe('looksLikeSizeGuide', () => {
  it("is false for Gap's related items (what its size-guide click opened)", () => {
    expect(looksLikeSizeGuide(GAP_RELATED)).toBe(false);
  });

  it("is true for Edikted's guide: sizes and measurements", () => {
    expect(looksLikeSizeGuide(EDIKTED_GUIDE)).toBe(true);
  });

  it('is true for a measurement with its unit, or size rows with numbers', () => {
    expect(looksLikeSizeGuide('Pit to pit: 20 in')).toBe(true);
    expect(looksLikeSizeGuide('Chest 52 cm')).toBe(true);
    expect(looksLikeSizeGuide('S 50 70\nM 52 72')).toBe(true);
    expect(looksLikeSizeGuide('Free shipping over $50')).toBe(false);
  });

  it('is false for related products, reviews and a size picker: numbers, but no chart', () => {
    expect(looksLikeSizeGuide('Related items\nOrganic Cotton Poplin Big Shirt\n$59.95\n1 of 6\nCompare at 2 colors')).toBe(false);
    expect(looksLikeSizeGuide('You may also like\nHigh-Waist 7/8 Legging\n$98')).toBe(false);
    expect(looksLikeSizeGuide('Reviews\nRated 4 out of 5\n12 reviews')).toBe(false);
    expect(looksLikeSizeGuide('Crew Tee\n$29.90\nSize\nXS\nS\nM\nL\nAdd to bag\nBody length: regular')).toBe(false);
  });
});
