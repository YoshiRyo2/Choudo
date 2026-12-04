// @vitest-environment jsdom
import './ui/test/dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { enterBody } from './ui/test/body';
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

  it('Your size starts at its top, however far down the page you were', () => {
    render(<App />);
    const scrollTo = vi.spyOn(window, 'scrollTo');
    fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });
});

describe('a first visit', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('starts on women’s clothes, in feet and pounds', () => {
    render(<App />);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Women’s clothes' }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'ft, lb' }).checked).toBe(true);
    expect(screen.getByRole('textbox', { name: 'Feet' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Inches' })).toBeTruthy();
  });

  it('takes cm and kg after choosing them', () => {
    render(<App />);
    enterBody(165, 58);
    fireEvent.click(screen.getByRole('button', { name: 'Show me clothes that fit' }));
    expect(screen.getByText('Sized for 165 cm, 58 kg')).toBeTruthy();
  });

  it('goes straight to the app, without the fit-reference step', () => {
    render(<App />);
    enterBody(165, 60);
    fireEvent.click(screen.getByRole('button', { name: 'Show me clothes that fit' }));
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('For you');
  });

  it('a bust typed on the first visit survives opening Your size and cancelling', () => {
    render(<App />);
    enterBody(165, 60);
    const bust = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^Full bust/ });
    fireEvent.change(bust(), { target: { value: '91' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show me clothes that fit' }));

    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
    fireEvent.change(bust(), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Saved');
    fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
    expect(bust().value).toBe('91');
  });
});

it('a returning visitor keeps their saved body type and units', () => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify({ heightCm: 176, weightKg: 80, bodyType: 'mens' }));
  localStorage.setItem(STORAGE_KEYS.units, JSON.stringify('metric'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Men’s clothes' }).checked).toBe(true);
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'cm, kg' }).checked).toBe(true);
});
