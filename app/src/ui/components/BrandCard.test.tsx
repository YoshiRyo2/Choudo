// @vitest-environment jsdom
import '../test/dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { estimateBody } from '@choudo/core/domain/body';
import type { BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { track } from '../analytics';
import { BrandCard } from './BrandCard';
import { ShopLink } from './ShopLink';

vi.mock('../analytics', async (original) => ({ ...(await original<typeof import('../analytics')>()), track: vi.fn() }));
afterEach(cleanup);

/** FAKE: a made-up product. */
const top: BrandProduct = {
  id: 'edikted:1',
  chartKey: 'edikted',
  handle: 'lace-top',
  title: 'Lace Top',
  url: 'https://edikted.com/products/lace-top',
  photos: ['https://cdn.shopify.com/a.jpg', 'https://cdn.shopify.com/b.jpg'],
  price: { amount: 34.5, currency: 'USD' },
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['S', 'M'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
};
const model = estimateBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 88 } });

it('shows the brand’s first photo, name, price and your size; no Try it on', () => {
  render(<BrandCard product={top} answer={brandAnswer(top, model)} leaving={null} interactive onDecide={() => {}} />);
  const photo = screen.getByRole('img', { name: 'Lace Top' }) as HTMLImageElement;
  expect(photo.src).toBe(top.photos[0]);
  expect(screen.getByText('Edikted')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Lace Top' })).toBeTruthy();
  expect(screen.getByText('$34.50')).toBeTruthy();
  expect(screen.getByText('By Edikted’s chart, you’re an M')).toBeTruthy();
  expect(screen.getByText(/^Fair confidence/)).toBeTruthy();
  expect(screen.queryByText(/Try it on/)).toBeNull();
});

it('the next photo takes over when one doesn’t load', () => {
  render(<BrandCard product={top} answer={brandAnswer(top, model)} leaving={null} interactive onDecide={() => {}} />);
  fireEvent.error(screen.getByRole('img'));
  expect((screen.getByRole('img') as HTMLImageElement).src).toBe(top.photos[1]);
  fireEvent.error(screen.getByRole('img'));
  expect(screen.queryByRole('img')).toBeNull();
});

it('Shop opens the product in a new tab and counts only that a shop was opened', () => {
  render(<ShopLink product={top} className="button" />);
  const link = screen.getByRole('link', { name: 'Shop at Edikted' }) as HTMLAnchorElement;
  expect([link.href, link.target, link.rel]).toEqual([top.url, '_blank', 'noopener noreferrer']);
  fireEvent.click(link);
  expect(vi.mocked(track).mock.calls).toEqual([['brand-shop-opened']]);
});
