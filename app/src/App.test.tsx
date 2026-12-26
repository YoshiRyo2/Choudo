// @vitest-environment jsdom
import './ui/test/dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { enterBody } from './ui/test/body';
import { arriveAtApp, browserBack, browserForward, hasLeftTheSite, historySettled } from './ui/test/browserHistory';
import { goToFittingRoom } from './ui/test/fittingRoom';
import { EMPTY_OUTFIT, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

describe('the mascot head choice', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(STORAGE_KEYS.body, JSON.stringify({ heightCm: 165, weightKg: 62, bodyType: 'womens' }));
  });

  const drawnHead = () => document.querySelector<SVGGElement>('.mannequin__head')?.dataset.head;
  /** The head picker is in the Fitting room. */
  const openFittingRoom = () => {
    render(<App />);
    goToFittingRoom();
  };

  it('starts on the cloud', () => {
    openFittingRoom();
    expect(screen.getByRole('button', { name: 'Cloud head' }).getAttribute('aria-pressed')).toBe('true');
    expect(drawnHead()).toBe('cloud');
  });

  it('is saved on the device and comes back next time', () => {
    openFittingRoom();
    fireEvent.click(screen.getByRole('button', { name: 'Peach head' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.head)!)).toBe('peach');
    cleanup();

    openFittingRoom();
    expect(screen.getByRole('button', { name: 'Peach head' }).getAttribute('aria-pressed')).toBe('true');
    expect(drawnHead()).toBe('peach');
  });

  it('draws the chosen head on the other screens’ mannequins too', () => {
    localStorage.setItem(STORAGE_KEYS.head, JSON.stringify('bunny'));
    const outfit = { ...EMPTY_OUTFIT, id: 'o1', name: 'Hoodie day', savedAt: '2026-12-01T00:00:00.000Z', topId: 'gildan-18500', topSize: 'L' };
    localStorage.setItem(STORAGE_KEYS.outfits, JSON.stringify([outfit]));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Outfits' }));
    const heads = [...document.querySelectorAll<SVGGElement>('.mannequin__head')].map((g) => g.dataset.head);
    expect(heads.length).toBeGreaterThan(0);
    expect(new Set(heads)).toEqual(new Set(['bunny']));
  });

  it('ignores a stored value that isn’t a head', () => {
    localStorage.setItem(STORAGE_KEYS.head, JSON.stringify('cat'));
    openFittingRoom();
    expect(drawnHead()).toBe('cloud');
  });
});

describe('the saved record', () => {
  const store = (record: object) => localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(record));
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('a height alone is kept, and filled in when she opens the height page', () => {
    store({ bodyType: 'womens', heightCm: 165.1 });
    render(<App />);
    expect(screen.queryByRole('navigation')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Use height and weight' }));
    expect(['Feet', 'Inches', 'Pounds'].map((name) => screen.getByRole<HTMLInputElement>('textbox', { name }).value)).toEqual(['5', '5', '']);
  });

  it('keeps a full body whose worn sizes are damaged', () => {
    store({ heightCm: 165, weightKg: 62, bodyType: 'womens', worn: [null, 'M'] });
    render(<App />);
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('For you');
  });
});

describe('getting around', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(STORAGE_KEYS.body, JSON.stringify({ heightCm: 165, weightKg: 62, bodyType: 'womens' }));
  });
  const tab = () => screen.getByRole('button', { current: 'page' }).textContent;

  it('opens on For you when there are brand products', () => {
    render(<App />);
    expect(tab()).toBe('For you');
  });

  it('a liked garment opens its item page, and Back from trying it on returns to Saved', () => {
    const like = { garmentId: 'gildan-5000', sizeShown: 'L', liked: true, at: '2026-12-01T00:00:00.000Z' };
    localStorage.setItem(STORAGE_KEYS.swipes, JSON.stringify([like]));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    fireEvent.click(document.querySelector('.tile__main')!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Try .* in the fitting room$/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(tab()).toBe('Saved');
  });

  it('Back from the Fitting room returns to For you when you came from an item page there', () => {
    render(<App />);
    goToFittingRoom();
    expect(screen.getByRole('heading', { level: 1, name: 'Fitting room' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(tab()).toBe('For you');
  });

  it('Back from the Fitting room returns to Saved when you came from an outfit there', () => {
    const outfit = { ...EMPTY_OUTFIT, id: 'o1', name: 'Hoodie day', savedAt: '2026-12-01T00:00:00.000Z', topId: 'gildan-18500', topSize: 'L' };
    localStorage.setItem(STORAGE_KEYS.outfits, JSON.stringify([outfit]));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Outfits' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Fitting room' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(tab()).toBe('Saved');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Outfits' }).checked).toBe(true);
  });

  it('the Fitting room starts at its top when opened from an item page, however far down the tab was', () => {
    render(<App />);
    window.scrollTo(0, 800);
    goToFittingRoom();
    expect(screen.getByRole('heading', { level: 1, name: 'Fitting room' })).toBeTruthy();
    expect(window.scrollY).toBe(0);
  });

  it('Your size starts at its top, however far down the page you were', () => {
    render(<App />);
    const scrollTo = vi.spyOn(window, 'scrollTo');
    fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });
});

describe('the browser’s own Back', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(STORAGE_KEYS.body, JSON.stringify({ heightCm: 165, weightKg: 62, bodyType: 'womens' }));
    await arriveAtApp();
  });
  const tab = () => screen.getByRole('button', { current: 'page' }).textContent;
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

  it('leaves the site from a main tab, however many tabs you looked at', async () => {
    render(<App />);
    click('Saved');
    click('Check a link');
    await browserBack();
    expect(hasLeftTheSite()).toBe(true);
  });

  it('closes Your size when a link in a tab opened it', async () => {
    render(<App />);
    click(/^Sized /);
    expect(tab()).toBe('Your size');
    await browserBack();
    expect(tab()).toBe('For you');
    expect(hasLeftTheSite()).toBe(false);
  });

  it('leaves the site from Your size as a main tab', async () => {
    render(<App />);
    click('Saved');
    click('Your size');
    await browserBack();
    expect(hasLeftTheSite()).toBe(true);
  });

  it('closes the fit-reference step, the height page, then Your size', async () => {
    render(<App />);
    click(/^Sized /);
    click('Add height, weight or bra size');
    const heightPage = heading();
    click('Add a tee you like');
    expect(heading()).not.toBe(heightPage);
    await browserBack();
    expect(heading()).toBe(heightPage);
    await browserBack();
    expect(tab()).toBe('Your size');
    await browserBack();
    expect(tab()).toBe('For you');
    expect(hasLeftTheSite()).toBe(false);
  });

  it('closes the Fitting room, back to the tab the garment’s page was opened from', async () => {
    render(<App />);
    goToFittingRoom();
    await browserBack();
    expect(tab()).toBe('For you');
    await browserBack();
    expect(hasLeftTheSite()).toBe(true);
  });

  it('leaves the scroll to the app, which starts every screen at its top', () => {
    render(<App />);
    click(/^Sized /);
    expect(history.scrollRestoration).toBe('manual');
  });

  it('leaves the site after the height page’s Back and See my sizes', async () => {
    render(<App />);
    click('Your size');
    for (const leave of ['Back', 'See my sizes']) {
      click('Add height, weight or bra size');
      click(leave);
      await historySettled();
    }
    expect(tab()).toBe('Your size');
    await browserBack();
    expect(hasLeftTheSite()).toBe(true);
  });

  it('leaves the site from a tab picked in the Fitting room', async () => {
    render(<App />);
    goToFittingRoom();
    click('Saved');
    await historySettled();
    expect(tab()).toBe('Saved');
    await browserBack();
    expect(hasLeftTheSite()).toBe(true);
  });

  it('then Forward opens the screen again', async () => {
    render(<App />);
    goToFittingRoom();
    await browserBack();
    expect(tab()).toBe('For you');
    await browserForward();
    expect(heading()).toBe('Fitting room');
    click('Back');
    expect(tab()).toBe('For you');
  });

  it('leaves the site after a reload, which starts on the opening tab', async () => {
    render(<App />);
    click(/^Sized /);
    cleanup();
    render(<App />);
    await historySettled();
    expect(tab()).toBe('For you');
    await browserForward();
    expect(tab()).toBe('For you');
    await browserBack();
    expect(hasLeftTheSite()).toBe(true);
  });
});

describe('a first visit', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('starts on women’s clothes, in inches, feet and pounds', () => {
    render(<App />);
    expect(screen.getByRole('textbox', { name: 'Bust, in' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use height and weight' }));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'ft, lb' }).checked).toBe(true);
    expect(screen.getByRole('textbox', { name: 'Feet' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Inches' })).toBeTruthy();
  });

  it('takes cm and kg after choosing them, on every page', () => {
    render(<App />);
    enterBody(165, 58);
    expect(screen.getByRole('textbox', { name: 'Waist, cm' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'For you' }));
    expect(screen.getByText('Sized for 165 cm, 58 kg')).toBeTruthy();
  });

  it('shows her sizes next, without the fit-reference step', () => {
    render(<App />);
    enterBody(165, 60);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your size, shop by shop.');
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Your size');
  });

  it('a bust typed on the first visit survives a look at another tab', () => {
    render(<App />);
    const bust = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^Bust/ });
    fireEvent.change(bust(), { target: { value: '36' } });
    fireEvent.blur(bust());
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
    expect(bust().value).toBe('36');
  });
});

it('a returning visitor keeps their saved body type and units', () => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify({ heightCm: 176, weightKg: 80, bodyType: 'mens' }));
  localStorage.setItem(STORAGE_KEYS.units, JSON.stringify('metric'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
  expect(screen.getByRole('button', { name: 'Shop women’s clothes' })).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Height, cm' }).value).toBe('176');
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'cm, kg' }).checked).toBe(true);
});
