// @vitest-environment jsdom
import '../test/dom';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { brandSizeLine } from '@choudo/core/ui-logic/itemText';
import { track } from '../analytics';
import { FitFeedbackProvider } from '../state/fitFeedback';
import { ItemPage } from './ItemPage';

vi.mock('../analytics', async (original) => ({ ...(await original<typeof import('../analytics')>()), track: vi.fn() }));
beforeEach(() => {
  vi.mocked(track).mockClear();
  localStorage.clear();
});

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
/** What the page takes for a body: the fit engine's model, and what a brand's chart goes by. */
const bust = (chestCm: number, overrides: BodyInput['overrides'] = {}) => {
  const body: BodyInput = { heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm, ...overrides } };
  return { model: estimateBody(body), record: body, shop: shopBody(body) };
};
const bustM = bust(87);

type Props = Parameters<typeof ItemPage>[0];
const show = (more: Partial<Props> = {}) => {
  const props: Props = {
    item: product(1),
    ...bustM,
    preference: preferenceSpec(null, null),
    units: 'metric',
    candidates: [],
    saved: false,
    onToggleSave: vi.fn(),
    onBack: vi.fn(),
    onOpen: vi.fn(),
    onRecordChange: vi.fn(),
    onTryOn: vi.fn(),
    onEditBody: vi.fn(),
    showOdds: false,
    showTape: false,
    ...more,
  };
  // As in App: Shop and "How did it fit?" share one list.
  render(
    <FitFeedbackProvider>
      <ItemPage {...props} />
    </FitFeedbackProvider>,
  );
  return props;
};
const tag = () => document.querySelector('.hang-tag')?.textContent;
const pressed = () => within(screen.getByRole('group', { name: 'Sizes' })).getByRole('button', { pressed: true }).textContent;
const pick = (size: string) => fireEvent.click(screen.getByRole('button', { name: size }));

describe('a brand product: how did it fit?', () => {
  const question = (name = 'How did the M fit?') => screen.queryByRole('group', { name });

  it('asks nothing until Shop is tapped, then asks how the size Shop named fit', () => {
    show();
    expect(question()).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Shop the M at Edikted' }));
    expect(vi.mocked(track).mock.calls).toContainEqual(['brand-shop-opened']);
    const asked = question()!;
    expect(within(asked).getAllByRole('button').map((b) => b.textContent)).toEqual(['Too small', 'Just right', 'Too big', 'Didn’t buy it']);
    expect(document.activeElement).not.toBe(within(asked).getByRole('button', { name: 'Too small' }));
    expect(screen.getByText('Only you see your answer. It stays on this device.')).toBeTruthy();
  });

  it('a size out of stock is shopped without one, and asked about without one', () => {
    show({ item: product(1, { sizesInStock: ['XS', 'S'] }) });
    fireEvent.click(screen.getByRole('link', { name: 'Shop at Edikted' }));
    expect(question('How did it fit?')).toBeTruthy();
  });

  it('shows the answer with Change (focus moves there), keeps it after a reload, and Change asks again', () => {
    show();
    fireEvent.click(screen.getByRole('link', { name: 'Shop the M at Edikted' }));
    fireEvent.click(screen.getByRole('button', { name: 'Too big' }));
    expect(screen.getByText('The M was too big.')).toBeTruthy();
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change' }));
    expect(JSON.parse(localStorage.getItem('choudo.fitFeedback.v1')!)).toEqual([
      expect.objectContaining({ productId: 'edikted:1', size: 'M', answer: 'too-big' }),
    ]);

    cleanup();
    show();
    expect(screen.getByText('The M was too big.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(question()).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Too small' }));
  });

  it('another product asks nothing', () => {
    show();
    fireEvent.click(screen.getByRole('link', { name: 'Shop the M at Edikted' }));
    cleanup();
    show({ item: product(2) });
    expect(question()).toBeNull();
  });
});

describe('a brand product', () => {
  it('opens on your size: its tag, why, how far to trust it, and where to buy it', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lace Top 1');
    expect(pressed()).toBe('M');
    expect(tag()).toBe('M your size');
    expect(screen.getByText(brandSizeLine(product(1), bustM.shop, 'M'))).toBeTruthy();
    expect(document.body.textContent).toContain('Fair confidence, from your measurements.');
    expect(screen.getByText('Based on Edikted’s body chart, not this piece’s own measurements.')).toBeTruthy();
    expect(screen.getByText('Photo: Edikted, shown unchanged')).toBeTruthy();
    expect(screen.getByText('$34.50')).toBeTruthy();
    expect(screen.getByText('Your measurements never leave your device.')).toBeTruthy();
    expect(vi.mocked(track).mock.calls).toEqual([['item-opened']]);
  });

  it('a kind we can’t size yet: asks for what’s missing, with no size, sizes or suggestions; Shop still works', () => {
    const skirt = (n: number) => product(n, { kind: 'bottoms', title: `Lace Skirt ${n}` });
    const record: BodyRecord = { bodyType: 'womens', overrides: { chestCm: 87 } };
    show({ item: skirt(1), record, shop: shopBody(record), candidates: [skirt(2)] });
    expect(screen.getByRole('group', { name: 'Bottoms need your waist or hips.' })).toBeTruthy();
    expect(tag()).toBeUndefined();
    expect(screen.queryByRole('group', { name: 'Sizes' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/confidence|Rough guess|Based on|for you|fits you/);
    expect(screen.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
  });

  it('at a shop where she told us her size: each size against hers', () => {
    show({ shop: shopBody({ bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] }) });
    expect(screen.getByText('M is the size you wear here.')).toBeTruthy();
    expect(document.body.textContent).toContain('Fair confidence: it’s the size you wear there.');
    pick('S');
    expect(screen.getByText('S is a size smaller than you wear here.')).toBeTruthy();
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
    show({ ...bust(104) });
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
    show({ ...bust(104) });
    expect(pressed()).toBe('XL');
    cleanup();
    show({ ...bust(104), item: product(1, { sizesInStock: ['S', 'M'] }) });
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

  it('no longer listed: an old price, no size called in stock or sold out, and Shop names none', () => {
    show({ item: product(1, { sizesInStock: [], unlisted: true, checkedOn: '2025-12-03' }) });
    expect(pressed()).toBe('M');
    expect(tag()).toBe('M your size');
    expect(screen.getByText('$34.50 when checked Dec 3, 2025')).toBeTruthy();
    expect(screen.getByText('No longer in our list. Check the shop for sizes.')).toBeTruthy();
    expect(screen.getByRole<HTMLAnchorElement>('link', { name: 'Shop at Edikted' }).href).toBe('https://edikted.com/products/lace-top-1');
    for (const size of product(1).sizes) {
      pick(size);
      expect(document.body.textContent).not.toMatch(/sold out|in stock/i);
    }
  });

  it('no longer listed: similar pieces for less say which day’s price the savings are from', () => {
    const item = product(1, { sizesInStock: [], unlisted: true, checkedOn: '2025-12-03' });
    show({ item, candidates: [product(2, { price: { amount: 20, currency: 'USD' } })] });
    const forLess = within(screen.getByRole('region', { name: 'Similar for less' }));
    expect(forLess.getByText(/^Savings are from this piece’s Dec 3, 2025 price\./)).toBeTruthy();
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

  const priced = (n: number, amount: number) => product(n, { price: { amount, currency: 'USD' }, checkedOn: '2026-12-03' });

  it('similar pieces for less, above the others that fit you, and never in both', () => {
    const { onOpen } = show({ item: priced(1, 75), candidates: [priced(2, 58), priced(3, 74), priced(4, 52)] });
    const forLess = screen.getByRole('region', { name: 'Similar for less' });
    const also = screen.getByRole('region', { name: 'Also fits you' });
    expect(within(forLess).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Edikted $58 save $17 M for you',
      'Edikted $52 save $23 M for you',
    ]);
    expect(within(forLess).getByText('Prices checked Dec 3. Shipping isn’t included.')).toBeTruthy();
    expect(within(also).getAllByRole('button')).toHaveLength(1);
    expect(forLess.compareDocumentPosition(also) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(within(forLess).getAllByRole('button')[0]!);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(priced(2, 58));
    expect(vi.mocked(track)).toHaveBeenCalledWith('for-less-opened');
  });

  it('has no “Similar for less” when nothing is cheap enough', () => {
    show({ item: priced(1, 75), candidates: [priced(2, 74)] });
    expect(screen.queryByText('Similar for less')).toBeNull();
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
