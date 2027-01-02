import { expect, test } from 'vitest';
import type { BrandProduct } from '../domain/links';
import { shopBody, type BodyRecord } from '../domain/sizes';
import { plateText } from './plateText';

const product = (more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: 'edikted:1',
  chartKey: 'edikted',
  handle: 'lace-top',
  title: 'Lace Top',
  url: 'https://edikted.com/products/lace-top',
  photos: [],
  price: { amount: 34.5, currency: 'USD' },
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['XS', 'S', 'M', 'L', 'XL'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
  ...more,
});
const WOMENS: BodyRecord = { bodyType: 'womens' };
/** An M by Edikted's chart. */
const m = shopBody({ ...WOMENS, overrides: { chestCm: 87 } });

test('a piece in her size: what it is, how sure we are, and whose chart says so', () => {
  expect(plateText(product(), m)).toEqual({
    brand: 'Edikted',
    price: '$34.50',
    name: 'Lace Top',
    size: 'M',
    trust: { word: 'Fair.', tone: 'warn' },
    rest: 'By Edikted’s chart.',
    ask: 'Why M?',
  });
});

test('a kind we can’t size yet asks for it, and makes up no size', () => {
  expect(plateText(product({ kind: 'bottoms', handle: 'lace-pants' }), m)).toMatchObject({
    size: null,
    trust: null,
    rest: '',
    ask: 'What do you wear for bottoms?',
  });
  expect(plateText(product({ kind: 'dress', handle: 'lace-dress' }), m).ask).toBe('What do you wear for dresses?');
});

test('the size she wears at that shop isn’t the chart’s doing', () => {
  const wears = shopBody({ ...WOMENS, worn: [{ shop: 'edikted', kind: 'top', size: 'L', fit: 'right' }] });
  expect(plateText(product(), wears)).toMatchObject({ size: 'L', trust: { word: 'Fair.' }, rest: 'The size you wear there.', ask: 'Why L?' });
});

test('hers there is tight or loose: the tag’s size isn’t the one she wears', () => {
  const wears = (fit: 'tight' | 'loose', size = 'M') => shopBody({ ...WOMENS, worn: [{ shop: 'edikted', kind: 'top', size, fit }] });
  expect(plateText(product(), wears('tight'))).toMatchObject({ size: 'L', rest: 'Your M there is a bit tight.', ask: 'Why L?' });
  expect(plateText(product(), wears('loose'))).toMatchObject({ size: 'S', rest: 'Your M there is a bit loose.', ask: 'Why S?' });
  // No smaller one to go to: it is the one she wears.
  expect(plateText(product(), wears('loose', 'XS'))).toMatchObject({ size: 'XS', rest: 'Your XS there is a bit loose.' });
});

test('one that starts above her size says it may be loose', () => {
  expect(plateText(product({ sizes: ['L', 'XL'], sizesInStock: ['L', 'XL'] }), m)).toMatchObject({
    size: 'L',
    rest: 'L is the smallest size this piece comes in, so it may be loose.',
    ask: 'Why L?',
  });
});

test('one she can’t buy in her size says so, and names no size to buy', () => {
  expect(plateText(product({ sizesInStock: ['S'] }), m)).toMatchObject({ size: null, trust: null, rest: 'M was sold out when we last checked.', ask: 'Why?' });
});
