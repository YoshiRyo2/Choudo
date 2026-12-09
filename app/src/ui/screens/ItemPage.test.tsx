// @vitest-environment jsdom
import '../test/dom';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { brandSizeLine } from '@choudo/core/ui-logic/itemText';
import { track } from '../analytics';
import { ItemPage } from './ItemPage';

vi.mock('../analytics', async (original) => ({ ...(await original<typeof import('../analytics')>()), track: vi.fn() }));
beforeEach(() => vi.mocked(track).mockClear());

/** FAKE: made-up products, sized by Edikted's real chart. */
const product = (n: number, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: `edikted:${n}`,
  chartKey: 'edikted',
  handle: `lace-top-${n}`,
  title: `Lace Top ${n}`,
  url: `https://edikted.com/products/lace-top-${n}`,
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: { amount: 34.5, currency: 'USD' },
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['XS', 'S', 'M', 'L', 'XL'],
  kind: 'top',
  publishedAt: '2026-11-28T18:00:00.000Z',
  ...more,
});
const bust = (chestCm: number, overrides: BodyInput['overrides'] = {}) =>
  estimateBody({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm, ...overrides } });
const bustM = bust(87);

type Props = Parameters<typeof ItemPage>[0];
const show = (more: Partial<Props> = {}) => {
  const props: Props = {
    item: product(1),
    model: bustM,
    preference: preferenceSpec(null, null),
    units: 'metric',
    candidates: [],
    saved: false,
    onToggleSave: vi.fn(),
    onBack: vi.fn(),
    onOpen: vi.fn(),
    onTryOn: vi.fn(),
    onEditBody: vi.fn(),
    showOdds: false,
    showTape: false,
    fitFeedback: undefined,
    onShop: vi.fn(),
    onAnswerFit: vi.fn(),
    onChangeFit: vi.fn(),
    ...more,
  };
  const view = render(<ItemPage {...props} />);
  return Object.assign(props, { rerender: (next: Partial<Props>) => view.rerender(<ItemPage {...props} {...next} />) });
};
const tag = () => document.querySelector('.hang-tag')?.textContent;
const pressed = () => within(screen.getByRole('group', { name: 'Sizes' })).getByRole('button', { pressed: true }).textContent;
const pick = (size: string) => fireEvent.click(screen.getByRole('button', { name: size }));

describe('a brand product: how did it fit?', () => {
  const shopped = { productId: 'edikted:1', size: 'M', shoppedAt: '2026-12-09T07:00:00.000Z' };

  it('asks nothing until Shop is tapped, and hears the size Shop named', () => {
    const props = show();
    expect(screen.queryByRole('group', { name: /fit\?$/ })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Shop the M at Edikted' }));
    expect(props.onShop).toHaveBeenCalledWith('M');
    expect(vi.mocked(track).mock.calls).toContainEqual(['brand-shop-opened']);
  });

  it('a size out of stock is shopped without a size', () => {
    const props = show({ item: product(1, { sizesInStock: ['XS', 'S'] }) });
    fireEvent.click(screen.getByRole('link', { name: 'Shop at Edikted' }));
    expect(props.onShop).toHaveBeenCalledWith(null);
  });

  it('asks how the size fit, then shows the answer with Change', () => {
    const props = show({ fitFeedback: shopped });
    const question = screen.getByRole('group', { name: 'How did the M fit?' });
    expect(within(question).getAllByRole('button').map((b) => b.textContent)).toEqual(['Too small', 'Just right', 'Too big', 'Didn’t buy it']);
    expect(document.activeElement).not.toBe(within(question).getByRole('button', { name: 'Too small' }));
    expect(screen.getByText('Only you see your answer. It stays on this device.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Too big' }));
    expect(props.onAnswerFit).toHaveBeenCalledWith('too-big');

    props.rerender({ fitFeedback: { ...shopped, answer: 'too-big', answeredAt: '2026-12-10T07:00:00.000Z' } });
    expect(screen.getByText('The M was too big.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'How did the M fit?' })).toBeNull();
    const change = screen.getByRole('button', { name: 'Change' });
    expect(document.activeElement).toBe(change);
    fireEvent.click(change);
    expect(props.onChangeFit).toHaveBeenCalled();
  });
});

describe('a brand product', () => {
  it('opens on your size: its tag, why, how far to trust it, and where to buy it', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lace Top 1');
    expect(pressed()).toBe('M');
    expect(tag()).toBe('M your size');
    expect(screen.getByText(brandSizeLine(product(1), bustM, 'M'))).toBeTruthy();
    expect(document.body.textContent).toContain('Fair confidence: based on Edikted’s body chart, not this piece’s own measurements.');
    expect(screen.getByText('Photo: Edikted, shown unchanged')).toBeTruthy();
    expect(screen.getByText('$34.50')).toBeTruthy();
    expect(screen.getByText('Your measurements never leave your phone.')).toBeTruthy();
    expect(vi.mocked(track).mock.calls).toEqual([['item-opened']]);
  });

  it('another size changes the tag, the sentence and the shop button', () => {
    show();
    pick('S');
    expect(tag()).toBe('S trying on');
    expect(screen.getByText('By their chart, S is too small for your bust.')).toBeTruthy();
    const shop = screen.getByRole<HTMLAnchorElement>('link', { name: 'Shop the S at Edikted' });
    expect([shop.href, shop.target, shop.rel]).toEqual(['https://edikted.com/products/lace-top-1', '_blank', 'noopener noreferrer']);
    fireEvent.click(shop);
    expect(vi.mocked(track)).toHaveBeenCalledWith('brand-shop-opened');
  });

  it('bigger than it comes in: no tag, every size too small, and why no size is yours', () => {
    show({ model: bust(104) });
    expect(tag()).toBeUndefined();
    expect(screen.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
    expect(screen.getByText('Bigger than this piece’s largest size (XL) by their chart.')).toBeTruthy();
    for (const size of product(1).sizes) {
      pick(size);
      expect(screen.getByText(`By their chart, ${size} is too small for your bust.`)).toBeTruthy();
    }
    expect(tag()).toBeUndefined();
  });

  it('bigger than it comes in: opens on the largest size, the closest, even sold out', () => {
    show({ model: bust(104) });
    expect(pressed()).toBe('XL');
    cleanup();
    show({ model: bust(104), item: product(1, { sizesInStock: ['S', 'M'] }) });
    expect(pressed()).toBe('XL, sold out');
  });

  it('your size isn’t one it’s made in: opens on the first in stock, and says so', () => {
    show({ item: product(1, { sizes: ['XS', 'S', 'L'], sizesInStock: ['S', 'L'] }) });
    expect(pressed()).toBe('S');
    expect(tag()).toBeUndefined();
    expect(screen.getByText('This piece doesn’t come in M.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
  });

  it('your size is sold out: still the one picked, said once, with the shop link', () => {
    show({ item: product(1, { sizesInStock: ['S'] }) });
    expect(pressed()).toBe('M, sold out');
    expect(document.body.textContent!.match(/sold out when we last checked/gi)).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
  });

  it('Shop names the picked size only when it’s in stock', () => {
    show({ item: product(1, { sizesInStock: ['S', 'M', 'L', 'XL'] }) });
    fireEvent.click(screen.getByRole('button', { name: /^XS/ }));
    expect(screen.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
    pick('M');
    expect(screen.getByRole('link', { name: 'Shop the M at Edikted' })).toBeTruthy();
  });

  it('the measuring tape, only when asked for, picks sizes too', () => {
    show();
    expect(screen.queryByRole('group', { name: /^Where your/ })).toBeNull();
    cleanup();

    show({ showTape: true });
    const tape = within(screen.getByRole('group', { name: 'Where your bust falls on Edikted’s sizes' }));
    fireEvent.click(tape.getByRole('button', { name: 'S' }));
    expect(pressed()).toBe('S');
    expect(screen.getByText('By their chart, S is too small for your bust.')).toBeTruthy();
  });

  it('shows up to three others in your size, and opens them', () => {
    const { onOpen, item } = show({ candidates: [1, 2, 3, 4, 5].map((n) => product(n)) });
    const others = within(screen.getByRole('region', { name: 'Also fits you' })).getAllByRole('button');
    expect(others).toHaveLength(3);
    expect(others[0]!.textContent).toBe('Edikted M for you');
    expect(others.map((o) => within(o).getByRole<HTMLImageElement>('img').alt)).not.toContain((item as BrandProduct).title);
    fireEvent.click(others[0]!);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(product(2));
  });

  it('has no “Also fits you” without any', () => {
    show();
    expect(screen.queryByText('Also fits you')).toBeNull();
  });

  it('offers Your size when a measurement is missing, and only then', () => {
    show();
    expect(screen.queryByRole('button', { name: 'Add your measurement' })).toBeNull();
    cleanup();
    const { onEditBody } = show({ item: product(1, { kind: 'dress' }) });
    fireEvent.click(screen.getByRole('button', { name: 'Add your measurement' }));
    expect(onEditBody).toHaveBeenCalledOnce();
  });

  it('moves focus to its name, so a screen reader says what opened', () => {
    show();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('Back and Save', () => {
    const { onBack, onToggleSave } = show({ saved: true });
    const save = screen.getByRole('button', { name: 'Save Edikted Lace Top 1' });
    expect(save.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(save);
    expect(onToggleSave).toHaveBeenCalledExactlyOnceWith('M');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('a catalogue garment', () => {
  const garment = findGarment('gildan-5000')!;
  const headline = () => document.querySelector('.readout__headline')!.textContent;

  it('opens on the recommended size, with its whole fit, and tries on the picked one', () => {
    const { onTryOn } = show({ item: garment });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(garment.name);
    const yours = pressed()!;
    expect(tag()).toBe(`${yours} your size`);
    const first = headline();
    expect(first).toBeTruthy();
    expect(screen.queryByText(/^Photo:/)).toBeNull();
    expect(screen.queryByText('Also fits you')).toBeNull();

    pick('3XL');
    expect(tag()).toBe('3XL trying on');
    expect(headline()).not.toBe(first);
    fireEvent.click(screen.getByRole('button', { name: 'Try 3XL in the fitting room' }));
    expect(onTryOn).toHaveBeenCalledExactlyOnceWith(garment, '3XL');
  });

  it('every size a bad fit: no tag on any size, and it opens on the closest', () => {
    const big = estimateBody({ heightCm: 165, weightKg: 110, bodyType: 'womens', overrides: { chestCm: 130 } });
    show({ item: findGarment('landsend-surplice-dress')!, model: big });
    expect(pressed()).toBe('XL');
    expect(headline()).toBe('Very likely too tight in XL');
    expect(tag()).toBeUndefined();
    pick('M');
    expect(tag()).toBeUndefined();
  });

  it('shows each label’s chances in Test mode only', () => {
    show({ item: garment, showOdds: true });
    expect(screen.getByText(/^Chances come from/)).toBeTruthy();
  });
});
