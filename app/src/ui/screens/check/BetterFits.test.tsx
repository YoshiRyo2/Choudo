// @vitest-environment jsdom
import '../../test/dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { estimateBody } from '@choudo/core/domain/body';
import type { BrandProduct } from '@choudo/core/domain/links';
import { BetterFits } from './BetterFits';

afterEach(cleanup);

/** FAKE: a made-up top, sized by Edikted's real chart. */
const top: BrandProduct = {
  id: 'edikted:1',
  chartKey: 'edikted',
  handle: 'lace-top',
  title: 'Lace Top',
  url: 'https://edikted.com/products/lace-top',
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: null,
  sizes: ['S', 'M', 'L'],
  sizesInStock: ['S', 'M', 'L'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
};
const bustM = estimateBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 87 } });

it('each piece with its brand, name and your size; a tap opens it', () => {
  const onOpenItem = vi.fn();
  render(<BetterFits items={[top]} kind="top" model={bustM} onOpenItem={onOpenItem} />);
  expect(screen.getByRole('heading', { level: 2, name: 'These fit you better' })).toBeTruthy();
  const tile = screen.getByRole('button');
  expect(tile.textContent).toBe('Edikted Lace Top M for you');
  fireEvent.click(tile);
  expect(onOpenItem).toHaveBeenCalledExactlyOnceWith(top);
});

it.each([
  ['top', 'tops'],
  ['dress', 'dresses'],
  ['bottoms', 'bottoms'],
] as const)('%s: similar %s', (kind, plural) => {
  render(<BetterFits items={[top]} kind={kind} model={bustM} onOpenItem={vi.fn()} />);
  expect(screen.getByText(`Similar ${plural} where your measurements land in one size`)).toBeTruthy();
});
