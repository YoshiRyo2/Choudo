// @vitest-environment jsdom
import './ui/test/dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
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

  it('Back from the Fitting room returns to For you when you came from Fit details there', () => {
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

  it('goes straight to the app, without the fit-reference step', () => {
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Height' }), { target: { value: '165' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Weight' }), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show me clothes that fit' }));
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('For you');
  });

  it('a bust typed on the first visit survives opening Your size and cancelling', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'Women’s clothes' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Height' }), { target: { value: '165' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Weight' }), { target: { value: '60' } });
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
