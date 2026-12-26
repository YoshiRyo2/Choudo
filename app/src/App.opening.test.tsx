// @vitest-environment jsdom
import './ui/test/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BodyRecord, WornSize } from '@choudo/core/domain/sizes';
import { migrateStorage } from '@choudo/core/ui-logic/state/migrate';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { App } from './App';
import { track } from './ui/analytics';
import { arriveAtApp, browserBack, hasLeftTheSite, historySettled } from './ui/test/browserHistory';

/** The public site as it is today: no dev tools, no brand products. */
const site = vi.hoisted(() => ({ brands: false }));
vi.mock('./links/service', async (original) => ({
  ...(await original<typeof import('./links/service')>()),
  get BRAND_FEED_ON_WEB() {
    return site.brands;
  },
}));
vi.mock('./ui/devTools', () => ({ DEV_TOOLS: false, devToolsOn: () => false }));
vi.mock('./ui/analytics', async (original) => ({ ...(await original<typeof import('./ui/analytics')>()), track: vi.fn() }));

const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const FIRST = 'Know your size before you buy.';
const SIZES = 'Your size, shop by shop.';
const MENS = 'Your height, weight and measurements.';
const SHOPS = ['Edikted', 'Princess Polly', 'Alo Yoga', 'White Fox', 'Oh Polly', 'Meshki'];

const store = (record: object) => localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(record));
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.body)!) as BodyRecord;
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const bar = () => screen.queryByRole('navigation', { name: 'Sections' });
const tab = () => within(bar()!).queryByRole('button', { current: 'page' })?.textContent;
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const field = (name: string | RegExp) => screen.getByRole<HTMLInputElement>('textbox', { name });
const fill = (name: string | RegExp, value: string) => {
  fireEvent.change(field(name), { target: { value } });
  fireEvent.blur(field(name));
};
const row = (shop: string) => screen.getByRole('button', { name: new RegExp(`^${shop}`) });
const sizes = () => SHOPS.map((shop) => row(shop).getAttribute('aria-label')!.split(', ')[1]);
const pickEdiktedM = () => {
  tap(/^Edikted/);
  tap('M');
};

beforeEach(async () => {
  // Each test starts on a history entry of its own.
  await arriveAtApp();
  localStorage.clear();
  sessionStorage.clear();
  site.brands = false;
  vi.mocked(track).mockClear();
});

describe('where it opens', () => {
  const HER = { bodyType: 'womens' };

  it.each([
    ['nothing saved', null],
    ['a height alone', { ...HER, heightCm: 165 }],
  ])('%s: the first look, with no tab bar', (_, record) => {
    if (record) store(record);
    render(<App />);
    expect([title(), bar()]).toEqual([FIRST, null]);
  });

  it.each([
    ['a size she wears', { ...HER, worn: [ED_TOP] }],
    ['a bust', { ...HER, overrides: { chestCm: 88 } }],
    ['a height and weight', { ...HER, heightCm: 165, weightKg: 62 }],
  ])('%s: her sizes, with the tab bar', (_, record) => {
    store(record);
    render(<App />);
    expect([title(), tab()]).toEqual([SIZES, 'Your size']);
  });

  it('a body saved by the version before', () => {
    localStorage.setItem('choudo.body.v2', JSON.stringify({ ...HER, heightCm: 165, weightKg: 62 }));
    // main.tsx runs the migrations before the app.
    migrateStorage(localStorage);
    render(<App />);
    expect([title(), tab()]).toEqual([SIZES, 'Your size']);
  });

  it('a saved men’s body: his form filled in, with the tab bar', () => {
    store({ bodyType: 'mens', heightCm: 177.8, weightKg: 80, overrides: { chestCm: 101.6, inseamCm: 81.28 } });
    render(<App />);
    expect([title(), tab()]).toEqual([MENS, 'Your size']);
    expect([field('Chest, in').value, field('Inseam, in').value]).toEqual(['40', '32']);
  });

  it('For you, once there are brand products and sizes', () => {
    site.brands = true;
    store({ ...HER, worn: [ED_TOP] });
    render(<App />);
    expect(tab()).toBe('For you');
  });

  it('the first look for a new visitor, brand products or not', () => {
    site.brands = true;
    render(<App />);
    expect([title(), bar()]).toEqual([FIRST, null]);
  });

  it('never counts Check a link as opened', () => {
    render(<App />);
    pickEdiktedM();
    expect(vi.mocked(track).mock.calls.flat()).not.toContain('check-opened');
    tap('Check a link');
    expect(vi.mocked(track).mock.calls.flat()).toContain('check-opened');
  });
});

describe('the tab bar', () => {
  it('comes with the first size and stays when it’s taken back', () => {
    render(<App />);
    pickEdiktedM();
    expect([title(), tab()]).toEqual([SIZES, 'Your size']);
    tap(/^Edikted/);
    tap('M');
    expect(stored()).toEqual({ bodyType: 'womens' });
    expect(tab()).toBe('Your size');
  });

  it('comes without remounting the page: the open row, focus and typing stay', () => {
    render(<App />);
    const bust = field(/^Bust/);
    bust.focus();
    fireEvent.change(bust, { target: { value: '34.5' } });
    fireEvent.keyDown(bust, { key: 'Enter' });
    expect(tab()).toBe('Your size');
    expect(field(/^Bust/)).toBe(bust);
    expect(document.activeElement).toBe(bust);
    expect(bust.value).toBe('34.5');
  });

  it('without a height every tab opens, and the bar leads on', () => {
    store({ bodyType: 'womens', worn: [ED_TOP] });
    render(<App />);
    for (const name of ['For you', 'Saved']) {
      tap(name);
      expect([title(), tab()]).toEqual([name, name]);
    }
    // The shops' charts need none, so Check is all there.
    tap('Check a link');
    expect([title(), field('Product link').value]).toEqual(['Check a link', '']);
    tap('Your size');
    expect(title()).toBe(SIZES);
  });
});

describe('height and weight', () => {
  it('5 ft 5 in and 143 lb', () => {
    render(<App />);
    tap('Use height and weight');
    expect([title(), bar()]).toEqual(['Use your height and weight.', null]);
    fill('Feet', '5');
    fill('Inches', '5');
    fill('Pounds', '143');
    tap('See my sizes');
    expect([title(), tab()]).toEqual([SIZES, 'Your size']);
    expect(sizes()).toEqual(['L', 'US 6', 'M', 'M', 'M', 'M']);
    expect(field(/^Bust est\./).placeholder).not.toBe('');
    expect(field(/^Hips est\./).placeholder).not.toBe('');
    expect(field('Waist, in').placeholder).toBe('');
    expect(screen.getByText('Rough guess').parentElement!.textContent).toBe('Rough guess, from your height and weight.');
  });

  it('adds to what she said she wears', () => {
    store({ bodyType: 'womens', worn: [ED_TOP] });
    render(<App />);
    tap('Add height, weight or bra size');
    expect(title()).toBe('Add height, weight or bra size.');
    fill('Feet', '5');
    fill('Inches', '0');
    tap('Back');
    expect(stored()).toEqual({ bodyType: 'womens', worn: [ED_TOP], heightCm: 152.4 });
    expect(row('Edikted').getAttribute('aria-label')).toMatch(/^Edikted, M,/);
  });

  it('comes back to the kind of clothes she was on, if it still has sizes', () => {
    store({ bodyType: 'womens', heightCm: 165, weightKg: 62 });
    render(<App />);
    const kind = () => within(screen.getByRole('group', { name: 'Kind of clothes' })).getByRole('button', { pressed: true }).textContent;
    expect(kind()).toBe('Tops');
    tap('Bottoms');
    tap('Add height, weight or bra size');
    tap('Back');
    expect(kind()).toBe('Bottoms');
    // With only a bust left, Bottoms has none.
    fill(/^Bust/, '36');
    tap('Add height, weight or bra size');
    fill('Pounds', '');
    tap('Back');
    expect(kind()).toBe('Tops');
  });

  it('is still the longer page after the fit reference, whatever she emptied', async () => {
    store({ bodyType: 'womens', heightCm: 165, weightKg: 62 });
    render(<App />);
    tap('Add height, weight or bra size');
    fill('Pounds', '');
    tap('Add a tee you like');
    expect(title()).toBe('Got a tee that fits the way you like?');
    tap('Cancel');
    await historySettled();
    expect(title()).toBe('Add height, weight or bra size.');
  });
});

describe('men’s clothes', () => {
  const fillHis = () => {
    fill('Feet', '5');
    fill('Inches', '10');
    fill('Pounds', '176');
  };

  it('a first visit: only Save makes it men’s, brings the tab bar and stays', async () => {
    render(<App />);
    tap('Use height and weight');
    fill('Feet', '5');
    fill('Inches', '9');
    tap('Shop men’s clothes');
    expect([title(), bar(), field('Feet').value]).toEqual([MENS, null, '5']);
    fillHis();
    expect(stored().bodyType).toBe('womens');
    const save = screen.getByRole('button', { name: 'Save' });
    save.focus();
    fireEvent.click(save);
    await historySettled();
    expect(stored().bodyType).toBe('mens');
    expect([title(), tab()]).toEqual([MENS, 'Your size']);
    // The same form, not a new one: focus is where it was.
    expect(document.activeElement).toBe(save);
    expect(field('Inseam, in')).toBeTruthy();
  });

  const HIS = { bodyType: 'mens', heightCm: 177.8, weightKg: 80, overrides: { chestCm: 101.6 }, worn: [ED_TOP] };
  const change = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

  it('a saved form keeps what he types through a change of tab', () => {
    store(HIS);
    render(<App />);
    fill('Chest, in', '44');
    fill('Waist, in', '36');
    tap('Saved');
    tap('Your size');
    expect([field('Chest, in').value, field('Waist, in').value]).toEqual(['44', '36']);
    expect(stored()).toEqual({ ...HIS, overrides: { chestCm: 44 * 2.54, waistCm: 36 * 2.54 } });
  });

  it('and through the browser’s Back and the fit reference', async () => {
    site.brands = true;
    store(HIS);
    render(<App />);
    tap(/^Sized /);
    change('Chest, in', '44');
    await browserBack();
    expect(tab()).toBe('For you');
    expect(stored()).toEqual({ ...HIS, overrides: { chestCm: 44 * 2.54 } });
    tap('Your size');
    change('Waist, in', '36');
    tap('Add a tee you like');
    tap('Cancel');
    await historySettled();
    expect([field('Chest, in').value, field('Waist, in').value]).toEqual(['44', '36']);
  });

  it('an accidental tap loses nothing: her sizes come back', () => {
    store({ bodyType: 'womens', worn: [ED_TOP] });
    render(<App />);
    tap('Add height, weight or bra size');
    tap('Shop men’s clothes');
    fill('Hips, in', '39');
    tap('Shop women’s clothes');
    expect(title()).toBe(SIZES);
    expect(row('Edikted').getAttribute('aria-label')).toMatch(/^Edikted, M,/);
    expect(field('Hips, in').value).toBe('39');
  });

  it('a saved men’s form switches back at once, her sizes included', () => {
    store({ bodyType: 'mens', heightCm: 177.8, weightKg: 80, worn: [ED_TOP] });
    render(<App />);
    tap('Shop women’s clothes');
    expect(stored()).toEqual({ bodyType: 'womens', heightCm: 177.8, weightKg: 80, worn: [ED_TOP] });
    expect([title(), tab()]).toEqual([SIZES, 'Your size']);
    expect(row('Edikted').getAttribute('aria-label')).toMatch(/^Edikted, M,/);
  });
});

describe('the browser’s own Back', () => {
  it('closes the height page and the men’s form, then leaves', async () => {
    render(<App />);
    tap('Use height and weight');
    await browserBack();
    expect(title()).toBe(FIRST);
    tap('Use height and weight');
    tap('Shop men’s clothes');
    await browserBack();
    expect(title()).toBe(FIRST);
    expect(hasLeftTheSite()).toBe(false);
    await browserBack();
    expect(hasLeftTheSite()).toBe(true);
  });

  it('leaves from Your size as a main tab, and after a men’s form is saved', async () => {
    store({ bodyType: 'womens', heightCm: 177.8, weightKg: 80 });
    render(<App />);
    tap('Add height, weight or bra size');
    tap('Shop men’s clothes');
    tap('Save');
    await historySettled();
    await browserBack();
    expect(hasLeftTheSite()).toBe(true);
  });
});

describe('About Choudo', () => {
  it('is at the foot of the tab for someone who came back, not on the first visit', () => {
    const { unmount } = render(<App />);
    pickEdiktedM();
    expect(screen.queryByRole('button', { name: 'About Choudo' })).toBeNull();
    unmount();
    render(<App />);
    tap('About Choudo');
    expect(screen.getByRole('dialog', { name: 'About Choudo' })).toBeTruthy();
  });
});
