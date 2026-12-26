// @vitest-environment jsdom
// Someone without a height, on every screen that shows clothes: what each asks for, and that answering fills it in place.
import './ui/test/dom';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import sizeChart from '@choudo/core/domain/links/__fixtures__/uniqlo-size-charts-E424873-000.json';
import details from '@choudo/core/domain/links/__fixtures__/uniqlo-details-E424873-000.json';
import { bodyModel, type BodyRecord, type WornSize } from '@choudo/core/domain/sizes';
import { feetInchesToCm } from '@choudo/core/domain/units';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { STORAGE_KEYS, type Folder, type SavedOutfit, type Swipe } from '@choudo/core/ui-logic/state/stored';
import { App } from './App';
import { serviceUrls } from './links/fetchUniqlo';

const { brands, tools } = vi.hoisted(() => {
  /** FAKE: made-up products. */
  const product = {
    id: 'edikted:top',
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
  const skirt = { ...product, id: 'edikted:skirt', handle: 'lace-skirt', title: 'Lace Skirt', url: 'https://edikted.com/products/lace-skirt', kind: 'bottoms' } satisfies BrandProduct;
  const other = { ...skirt, id: 'edikted:other', handle: 'other-skirt', title: 'Other Skirt' };
  return { brands: [product, skirt, other] as BrandProduct[], tools: { testing: false } };
});
vi.mock('./links/brandFeed', () => ({ BRAND_PRODUCTS: brands }));
vi.mock('./links/service', async (original) => ({ ...(await original<typeof import('./links/service')>()), BRAND_FEED_ON_WEB: true }));
vi.mock('./ui/devTools', () => ({ DEV_TOOLS: false, devToolsOn: () => tools.testing }));

const worn = (kind: WornSize['kind']): WornSize => ({ shop: 'edikted', kind, size: 'M', fit: 'right' });
const TOP: BodyRecord = { bodyType: 'womens', worn: [worn('top')] };
const BOTTOMS: BodyRecord = { bodyType: 'womens', worn: [worn('bottoms')] };
const BRA: BodyRecord = { bodyType: 'womens', overrides: { braSize: { band: 34, cup: 'C', system: 'us' } } };

const tee = findGarment('gildan-5000')!;
const teeName = `${tee.brand} ${tee.name}`;
/** The tee's size once she says 5 ft 5 in. */
const teeSize = garmentOdds(bodyModel({ ...TOP, heightCm: feetInchesToCm(5, 5) })!, tee, preferenceSpec(null, null)).recommended!;

const saved = (id: string, sizeShown = ''): Swipe => ({ garmentId: id, sizeShown, liked: true, at: '2026-12-01T00:00:00.000Z' });
const OUTFIT: SavedOutfit = {
  id: 'o1',
  name: 'Sunday',
  topId: tee.id,
  topSize: 'S',
  bottomId: null,
  bottomSize: null,
  outerId: null,
  outerSize: null,
  onepieceId: null,
  onepieceSize: null,
  savedAt: '2026-12-01T00:00:00.000Z',
};
const FOLDER: Folder = { id: 'f1', name: 'Trips', items: [{ kind: 'outfit', id: 'o1' }, { kind: 'garment', id: tee.id }] };

function open(record: BodyRecord, more: Partial<Record<keyof typeof STORAGE_KEYS, unknown>> = {}) {
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(record));
  for (const [key, value] of Object.entries(more)) localStorage.setItem(STORAGE_KEYS[key as keyof typeof STORAGE_KEYS], JSON.stringify(value));
  render(<App />);
}
const stored = <T,>(key: keyof typeof STORAGE_KEYS) => JSON.parse(localStorage.getItem(STORAGE_KEYS[key])!) as T;
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const section = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const questions = () => screen.queryAllByRole('form', { name: 'How tall are you?' });
const fields = () => within(questions()[0]!).getAllByRole<HTMLInputElement>('textbox').map((input) => input.labels![0]!.textContent);
const type = (name: string, value: string) => {
  const input = screen.getByRole('textbox', { name });
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
};
/** 5 ft 5 in, then Enter. */
const say = () => {
  type('Feet', '5');
  type('Inches', '5');
  fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
  expect(questions()).toEqual([]);
  expect(document.activeElement?.hasAttribute('data-answer')).toBe(true);
  expect(stored<BodyRecord>('body')).toEqual({ ...TOP, heightCm: feetInchesToCm(5, 5) });
};
const cards = () => within(screen.getByRole('list', { name: 'Clothes' })).getAllByRole('listitem');
const card = (name: string) => cards().find((c) => c.textContent!.includes(name))!;
const text = (el: Element = document.body) => el.textContent!;
const figures = () => document.querySelectorAll('.mannequin').length;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  tools.testing = false;
});
afterEach(cleanup);

/** No tile or tag ever says whose size it is without the size. */
const noEmptySize = () => {
  for (const el of document.querySelectorAll('.hang-tag, .tile__size, .feed-card')) expect(text(el)).not.toMatch(/^\s*for you/);
  expect(text()).not.toMatch(/undefined|null|NaN/);
};

describe('For you', () => {
  it('one question at the top; garments wait for it, brand products don’t', () => {
    open(TOP);
    tap('For you');
    expect(questions()).toHaveLength(1);
    expect(fields()).toEqual(['Feet', 'Inches']);
    expect(questions()[0]!.compareDocumentPosition(cards()[0]!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole('button', { name: 'Sized from Edikted' })).toBeTruthy();
    expect(text(card(tee.name))).toBe(`${tee.brand} ${tee.name}`);
    expect(text(card('Lace Top'))).toMatch(/^M for you/);
    expect(text(card('Lace Skirt'))).toBe('Edikted Lace SkirtAdd your waist or hips');
    // Not at the end, where what she can't buy goes.
    expect(cards().indexOf(card('Lace Skirt'))).toBeLessThan(6);
    noEmptySize();
  });

  it('with only bottoms told, tops ask for a bust', () => {
    open(BOTTOMS);
    tap('For you');
    expect(text(card('Lace Top'))).toBe('Edikted Lace TopAdd your bust');
    expect(text(card('Lace Skirt'))).toMatch(/^M for you/);
  });

  it('answering sizes the garments in place', () => {
    open(TOP);
    tap('For you');
    tap(`Save ${teeName}`);
    expect(stored<Swipe[]>('swipes')).toMatchObject([{ garmentId: tee.id, sizeShown: '' }]);
    say();
    expect(text(card(tee.name))).toContain(`${teeSize} for you`);
    // Saved while it was open: still there.
    expect(screen.getByRole('button', { name: `Save ${teeName}`, pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'For you', current: 'page' })).toBeTruthy();
  });

  it('what’s typed isn’t lost by tapping a card, and its page is sized', async () => {
    open(TOP);
    tap('For you');
    type('Feet', '5');
    type('Inches', '5');
    const open_ = within(card(tee.name)).getAllByRole('button')[0]!;
    fireEvent.mouseDown(open_);
    act(() => open_.focus());
    fireEvent.mouseUp(open_);
    fireEvent.click(open_);
    await waitFor(() => expect(document.querySelector('.item-page .hang-tag')?.textContent).toBe(`${teeSize} your size`));
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: tee.name }));
    expect(questions()).toEqual([]);
  });
});

describe('an item page', () => {
  it('a garment: the question where its size would be, then its size', () => {
    open(TOP);
    tap('For you');
    fireEvent.click(within(card(tee.name)).getAllByRole('button')[0]!);
    const page = document.querySelector<HTMLElement>('.item-page')!;
    expect(within(page).getByRole('heading', { level: 1, name: tee.name })).toBeTruthy();
    expect(within(page).getByRole('form', { name: 'How tall are you?' })).toBeTruthy();
    expect(within(page).queryByRole('group', { name: 'Sizes' })).toBeNull();
    expect(page.querySelector('.hang-tag')).toBeNull();
    expect(within(page).queryByRole('button', { name: /fitting room/ })).toBeNull();
    fireEvent.click(within(page).getByRole('button', { name: `Save ${teeName}` }));
    expect(stored<Swipe[]>('swipes')).toMatchObject([{ garmentId: tee.id, sizeShown: '' }]);
    noEmptySize();
    say();
    expect(page.isConnected).toBe(true);
    expect(page.querySelector('.hang-tag')?.textContent).toBe(`${teeSize} your size`);
    expect(within(page).getByRole('button', { name: `Try ${teeSize} in the fitting room` })).toBeTruthy();
  });

  it('a brand’s bottoms: asks for the bottoms she wears there, then opens on her size', () => {
    open(TOP);
    tap('For you');
    fireEvent.click(within(card('Lace Skirt')).getAllByRole('button')[0]!);
    const page = within(document.querySelector<HTMLElement>('.item-page')!);
    const ask = page.getByRole('group', { name: 'What size bottoms do you wear at Edikted?' });
    expect(page.queryByRole('group', { name: 'Sizes' })).toBeNull();
    expect(page.queryByText('Also fits you')).toBeNull();
    expect(text(document.querySelector('.item-page')!)).not.toMatch(/for you|confidence|By their chart|Rough guess/);
    expect(page.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
    fireEvent.click(page.getByRole('button', { name: 'Save Edikted Lace Skirt' }));
    expect(stored<Swipe[]>('swipes')).toMatchObject([{ garmentId: 'edikted:skirt', sizeShown: '' }]);

    fireEvent.click(within(ask).getByRole('button', { name: 'L' }));
    expect(document.querySelector('.item-page .hang-tag')?.textContent).toBe('L your size');
    expect(page.getByRole('link', { name: 'Shop the L at Edikted' })).toBeTruthy();
    expect(page.getByText('Also fits you')).toBeTruthy();
  });
});

describe('Saved', () => {
  const MORE = { swipes: [saved(tee.id), saved('edikted:skirt'), saved('edikted:top', 'M')], outfits: [OUTFIT], folders: [FOLDER] };

  it('Liked: the question on top, garments and brand products without a size until there’s one', () => {
    open(TOP, MORE);
    tap('Saved');
    expect(questions()).toHaveLength(1);
    const tile = (name: string) => screen.getAllByRole('listitem').find((li) => text(li).includes(name))!;
    expect(tile(tee.name).querySelector('.tile__size')).toBeNull();
    expect(tile(tee.name).querySelector('.tile__verdict')).toBeNull();
    expect(tile('Lace Skirt').querySelector('.tile__size')!.textContent).toBe('Add your waist or hips');
    noEmptySize();
    say();
    expect(tile(tee.name).querySelector('.tile__size')!.textContent).toContain(teeSize);
  });

  it('Liked with only brand products has nothing to ask a height for', () => {
    open(TOP, { swipes: [saved('edikted:top', 'M')] });
    tap('Saved');
    expect(questions()).toEqual([]);
    expect(screen.getByText('Lace Top')).toBeTruthy();
  });

  it('Outfits: the question instead of the figures, and nothing in the fitting room yet', () => {
    open(TOP, MORE);
    tap('Saved');
    section('Outfits');
    expect(questions()).toHaveLength(1);
    expect(figures()).toBe(0);
    expect(text()).not.toContain('In the fitting room now');
    expect(screen.getByRole('heading', { name: 'Sunday' })).toBeTruthy();
    say();
    expect(figures()).toBe(1);
    expect(text()).toContain('In the fitting room now');
  });

  it('Folders: only in a folder with an outfit', () => {
    open(TOP, MORE);
    tap('Saved');
    section('Folders');
    expect(questions()).toEqual([]);
    tap(/Trips/);
    expect(questions()).toHaveLength(1);
    expect(figures()).toBe(0);
    say();
    expect(figures()).toBe(1);
  });
});

describe('the Fitting room', () => {
  it('the question where the figure would be, and nothing that needs a fit', () => {
    open(TOP, { outfits: [OUTFIT] });
    tap('Saved');
    section('Outfits');
    tap('Open');
    expect(screen.getByRole('heading', { level: 1, name: 'Fitting room' })).toBeTruthy();
    expect(questions()).toHaveLength(1);
    expect(figures()).toBe(0);
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save outfit' })).toBeNull();
    say();
    expect(figures()).toBe(1);
    expect(text(screen.getByRole('region', { name: 'Fit' }))).toContain(teeSize);
    // The size saved with the outfit stays the one worn.
    expect(within(screen.getByRole('region', { name: 'Size' })).getByRole<HTMLInputElement>('radio', { checked: true }).value).toBe('S');
  });

  it('Test mode: the fit test’s question waits until the one at the top has closed', () => {
    tools.testing = true;
    open(TOP, { outfits: [OUTFIT] });
    tap('Saved');
    section('Outfits');
    tap('Open');
    type('Feet', '5');
    type('Inches', '5');
    vi.useFakeTimers();
    type('Inches', '6');
    act(() => void vi.advanceTimersByTime(700));
    vi.useRealTimers();
    expect(figures()).toBe(1);
    expect(questions()).toHaveLength(1);
    expect(fields()).toEqual(['Feet', 'Inches']);
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(questions()).toHaveLength(1);
    expect(fields()).toEqual(['Feet', 'Inches', 'Pounds']);
  });

  it('Test mode: a weight worked back isn’t recorded; the fit test asks for both first', () => {
    tools.testing = true;
    open({ ...TOP, heightCm: 165 }, { outfits: [OUTFIT] });
    tap('Saved');
    section('Outfits');
    tap('Open');
    expect(figures()).toBe(1);
    expect(screen.queryByRole('region', { name: 'Test mode' })).toBeNull();
    expect(fields()).toEqual(['Feet', 'Inches', 'Pounds']);
    type('Pounds', '130');
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(questions()).toEqual([]);
    expect(stored<BodyRecord>('body')).toMatchObject({ heightCm: 165, weightKg: expect.closeTo(58.97, 2) });
    expect(screen.getByRole('region', { name: 'Test mode' })).toBeTruthy();
  });
});

it('a Uniqlo result: the question where its size would be, with its name and shop link; then its size', async () => {
  const urls = serviceUrls('E424873-000');
  const reply = (body: unknown) => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)) } as Response);
  globalThis.fetch = vi.fn((url: string) => reply(url === urls.sizeChart ? sizeChart : details)) as unknown as typeof fetch;
  open(TOP);
  tap('Check a link');
  fireEvent.change(screen.getByRole('textbox', { name: 'Product link' }), { target: { value: 'https://www.uniqlo.com/us/en/products/E424873-000/00' } });
  tap('Check size');
  const result = await screen.findByTestId('check-result');
  expect(within(result).getByRole('heading', { level: 2 }).textContent).not.toBe('');
  expect(within(result).getByTestId('check-photo')).toBeTruthy();
  expect(within(result).getByRole('link', { name: 'Open at Uniqlo' })).toBeTruthy();
  expect(within(result).getByRole('form', { name: 'How tall are you?' })).toBeTruthy();
  expect(within(result).queryByRole('group', { name: 'Sizes' })).toBeNull();
  expect(within(result).queryByRole('button', { name: 'Try it on' })).toBeNull();
  expect(result.querySelector('.hang-tag')).toBeNull();
  say();
  const tag = result.querySelector('.hang-tag')!.textContent!;
  expect(tag).toMatch(/^\w+ your size$/);
  const size = tag.split(' ')[0]!;
  expect(within(within(result).getByRole('group', { name: 'Sizes' })).getByRole('button', { pressed: true }).textContent).toBe(size);
  expect(within(result).getByRole('link', { name: `Shop the ${size} at Uniqlo` })).toBeTruthy();
  expect(within(result).getByRole('button', { name: 'Try it on' })).toBeTruthy();
});

it('a bra size only: height and weight together', () => {
  open(BRA, { outfits: [OUTFIT], swipes: [saved(tee.id)] });
  tap('For you');
  expect(fields()).toEqual(['Feet', 'Inches', 'Pounds']);
  tap('Saved');
  expect(fields()).toEqual(['Feet', 'Inches', 'Pounds']);
  section('Outfits');
  tap('Open');
  expect(fields()).toEqual(['Feet', 'Inches', 'Pounds']);
});
