// @vitest-environment jsdom
import '../test/dom';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BodyInput } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import type { BrandProduct } from '@choudo/core/domain/links';
import { bodyModel, shopBody, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { track } from '../analytics';
import { useCloset } from '../state/useCloset';
import { ForYou } from './ForYou';

vi.mock('../analytics', async (original) => ({ ...(await original<typeof import('../analytics')>()), track: vi.fn() }));
beforeEach(() => {
  localStorage.clear();
  vi.mocked(track).mockClear();
});
afterEach(cleanup);

/** FAKE: made-up products. */
const product = (n: number, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: `edikted:${n}`,
  chartKey: 'edikted',
  handle: `lace-top-${n}`,
  title: `Lace Top ${n}`,
  url: `https://edikted.com/products/lace-top-${n}`,
  photos: ['https://cdn.shopify.com/a.jpg?v=1', 'https://cdn.shopify.com/b.jpg?v=1'],
  price: { amount: 34.5, currency: 'USD' },
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['S', 'M'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
  ...more,
});
const body: BodyInput = { heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 88 } };

function Feed({ products, record = body, shop = shopBody(record), onOpenCheck = () => {}, onOpenItem = () => {} }: { products: BrandProduct[]; record?: BodyRecord; shop?: ShopBody; onOpenCheck?: () => void; onOpenItem?: (item: unknown) => void }) {
  return (
    <ForYou
      catalogue="matching"
      onCatalogueChange={() => {}}
      model={bodyModel(record)}
      record={record}
      onRecordChange={() => {}}
      shop={shop}
      preference={preferenceSpec(null, null)}
      units="metric"
      garments={[]}
      brandProducts={products}
      savedProducts={products}
      closet={useCloset()}
      onOpenItem={onOpenItem}
      onEditBody={() => {}}
      onOpenCheck={onOpenCheck}
      onOpenCloset={() => {}}
    />
  );
}
const cards = () => within(screen.getByRole('list', { name: 'Clothes' })).getAllByRole('listitem');

it('a card shows your size on the hang tag, one fit line and the confidence word', () => {
  render(<Feed products={[product(1)]} />);
  expect(cards()[0]!.textContent).toBe('M for youEdikted $34.50Lace Top 1By Edikted’s chart, you’re an MFair.');
});

it('a kind we can’t size yet: asks for what’s missing in its usual place, with no tag or confidence word', () => {
  const soldOut = product(3, { sizesInStock: ['S'], publishedAt: '2026-11-30T18:00:00.000Z' });
  const skirt = product(2, { kind: 'bottoms', title: 'Lace Skirt 2', publishedAt: '2026-11-29T18:00:00.000Z' });
  render(<Feed products={[product(1), skirt, soldOut]} shop={shopBody({ bodyType: 'womens', overrides: { chestCm: 88 } })} />);
  expect(cards().map((c) => c.textContent)).toEqual([
    'Edikted $34.50Lace Skirt 2Add your waist or hips',
    'M for youEdikted $34.50Lace Top 1By Edikted’s chart, you’re an MFair.',
    'Edikted $34.50Lace Top 3M was sold out when we last checked.Fair.',
  ]);
});

it('her height and weight, told here: the feed is made again, with what she can’t get in her size last', () => {
  const skirt = product(2, { kind: 'bottoms', title: 'Lace Skirt 2', sizesInStock: ['XS'], publishedAt: '2026-11-29T18:00:00.000Z' });
  const bra: BodyRecord = { bodyType: 'womens', overrides: { braSize: { band: 34, cup: 'C', system: 'us' } } };
  const names = () => cards().map((c) => c.querySelector('.feed-card__name')!.textContent);
  const feed = (record: BodyRecord) => <Feed products={[skirt, product(1, { sizesInStock: ['S', 'M', 'L'] })]} record={record} shop={shopBody(record)} />;
  const { rerender } = render(feed(bra));
  expect(names()).toEqual(['Lace Skirt 2', 'Lace Top 1']);
  rerender(feed({ ...bra, heightCm: 165, weightKg: 62 }));
  expect(names()).toEqual(['Lace Top 1', 'Lace Skirt 2']);
});

it('saving keeps the card where it is, and saving again takes it back', () => {
  render(<Feed products={[product(1)]} />);
  const save = () => screen.getByRole('button', { name: 'Save Edikted Lace Top 1' });
  fireEvent.click(save());
  expect(save().getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(save());
  expect(save().getAttribute('aria-pressed')).toBe('false');
  expect(vi.mocked(track).mock.calls).toEqual([['garment-saved']]);
});

it('filters by kind, offering only the kinds there are', () => {
  render(<Feed products={[product(1), product(2, { title: 'Slip Dress', kind: 'dress' })]} />);
  expect(screen.queryByRole('radio', { name: 'Jackets' })).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: 'Dresses' }));
  expect(cards()).toHaveLength(1);
  expect(cards()[0]!.textContent).toContain('Slip Dress');
});

it('shows 24 at a time', () => {
  render(<Feed products={Array.from({ length: 30 }, (_, i) => product(i))} />);
  expect(cards()).toHaveLength(24);
  fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
  expect(cards()).toHaveLength(30);
  expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
});

it('tapping a brand product opens it', () => {
  const onOpenItem = vi.fn();
  render(<Feed products={[product(1)]} onOpenItem={onOpenItem} />);
  fireEvent.click(within(cards()[0]!).getByRole('button', { name: /Lace Top 1.*Fair/ }));
  expect(onOpenItem).toHaveBeenCalledExactlyOnceWith(product(1));
});

it('the next photo takes over when one doesn’t load', () => {
  render(<Feed products={[product(1)]} />);
  const photo = () => screen.getByRole('img') as HTMLImageElement;
  expect(photo().src).toBe('https://cdn.shopify.com/a.jpg?v=1');
  expect(photo().srcset).toContain('https://cdn.shopify.com/a.jpg?v=1&width=400 400w');
  fireEvent.error(photo());
  expect(photo().src).toBe('https://cdn.shopify.com/b.jpg?v=1');
});

it('the link field goes to Check', () => {
  const onOpenCheck = vi.fn();
  render(<Feed products={[product(1)]} onOpenCheck={onOpenCheck} />);
  fireEvent.click(screen.getByRole('button', { name: /Paste a link/ }));
  expect(onOpenCheck).toHaveBeenCalledOnce();
});
