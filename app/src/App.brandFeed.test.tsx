// @vitest-environment jsdom
// Brand products (Princess Polly, Edikted) in Discover and the Closet.
import './ui/test/dom';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BodyInput } from '@choudo/core/domain/body';
import type { BrandProduct } from '@choudo/core/domain/links';
import { STORAGE_KEYS, type Swipe } from '@choudo/core/ui-logic/state/stored';
import { App } from './App';

const { product, products, devTools } = vi.hoisted(() => {
  /** FAKE: a made-up product. */
  const product = {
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
  } satisfies BrandProduct;
  return { product, products: [product] as BrandProduct[], devTools: { on: true } };
});
vi.mock('./links/brandFeed', () => ({ BRAND_PRODUCTS: products }));
vi.mock('./ui/devTools', () => ({
  get DEV_TOOLS() {
    return devTools.on;
  },
  devToolsOn: () => false,
}));

const WOMENS: BodyInput = { heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 88 } };
const liked: Swipe = { garmentId: 'edikted:1', sizeShown: 'M', liked: true, at: '2026-12-01T00:00:00.000Z' };

function open(tab: 'Discover' | 'Closet', body = WOMENS, more: Record<string, unknown> = {}) {
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(body));
  for (const [key, value] of Object.entries(more)) localStorage.setItem(key, JSON.stringify(value));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: new RegExp(tab) }));
}
/** Pass every card, to see each one's heading. */
function headings(): string[] {
  const seen: string[] = [];
  for (let i = 0; i < 60; i++) {
    const heading = screen.getAllByRole('heading', { level: 2 })[0]!.textContent!;
    if (heading === 'No more garments') return seen;
    seen.push(heading);
    fireEvent.click(screen.getByRole('button', { name: 'Pass' }));
    act(() => void vi.advanceTimersByTime(300));
  }
  throw new Error('the feed never ended');
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  devTools.on = true;
  products.splice(0, products.length, product);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('a women’s body: the second card is the brand’s, with a size and no Fit details; liked, it’s in the Closet', () => {
  open('Discover');
  fireEvent.click(screen.getByRole('button', { name: 'Pass' }));
  act(() => void vi.advanceTimersByTime(300));
  expect(screen.getByRole('heading', { name: 'Lace Top' })).toBeTruthy();
  expect(screen.getByText('By Edikted’s chart, you’re an M')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Fit details' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Like' }));
  act(() => void vi.advanceTimersByTime(300));
  const swipes = JSON.parse(localStorage.getItem(STORAGE_KEYS.swipes)!) as Swipe[];
  expect(swipes.at(-1)).toMatchObject({ garmentId: 'edikted:1', sizeShown: 'M', liked: true });

  fireEvent.click(screen.getByRole('button', { name: /Closet/ }));
  expect(screen.getByText('Lace Top')).toBeTruthy();
});

it('a men’s body sees brand cards with "all" only', () => {
  const body: BodyInput = { heightCm: 176, weightKg: 80, bodyType: 'mens' };
  open('Discover', body);
  expect(headings()).not.toContain('Lace Top');
  cleanup();
  localStorage.clear();
  open('Discover', body, { [STORAGE_KEYS.catalogue]: 'all' });
  expect(headings()).toContain('Lace Top');
});

it('the public site shows no brand card, not even a liked one', () => {
  devTools.on = false;
  open('Discover');
  expect(headings()).not.toContain('Lace Top');
  cleanup();
  open('Closet', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
});

it('a liked product shows as a small card with your size and no folder button', () => {
  open('Closet', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
  expect(screen.getByRole('img', { name: 'Lace Top' })).toBeTruthy();
  expect(screen.getByText('By Edikted’s chart, you’re an M')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /folder/i })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Unlike Edikted Lace Top' }));
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
});

it('a liked product gone from the file is skipped, never deleted', () => {
  products.length = 0;
  open('Closet', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.swipes)!)).toEqual([liked]);
});

it('Fit details tapped while a garment flies off never opens over a later card', () => {
  open('Discover');
  fireEvent.click(screen.getByRole('button', { name: 'Pass' }));
  fireEvent.click(screen.getByRole('button', { name: 'Fit details' }));
  act(() => void vi.advanceTimersByTime(300));
  expect(screen.getByRole('heading', { name: 'Lace Top' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pass' }));
  act(() => void vi.advanceTimersByTime(300));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('a product sold out in your size is the last card', () => {
  products.splice(0, 1, { ...product, sizesInStock: ['S'] });
  open('Discover');
  expect(headings().at(-1)).toBe('Lace Top');
});
