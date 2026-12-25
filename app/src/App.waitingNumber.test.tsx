// @vitest-environment jsdom
// The screen changes with her still in a field, as on a phone, where a tap on a button leaves the focus where it was:
// what she typed is in the record before the next screen reads it.
import './ui/test/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS, type UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { App } from './App';
import { arriveAtApp, browserBack, browserForward, historySettled } from './ui/test/browserHistory';
import { goToFittingRoom } from './ui/test/fittingRoom';

const tools = vi.hoisted(() => ({ testing: false }));
vi.mock('./ui/devTools', () => ({ DEV_TOOLS: false, devToolsOn: () => tools.testing }));

const ED_DRESS = 'https://edikted.com/products/lace-mini-dress';
const HERS: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
const HIS: BodyRecord = { bodyType: 'mens', heightCm: 177.8, weightKg: 80, overrides: { chestCm: 101.6 } };

const open = (record: BodyRecord, units: UnitSystem = 'imperial') => {
  localStorage.setItem(STORAGE_KEYS.units, JSON.stringify(units));
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(record));
  render(<App />);
};
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.body)!) as BodyRecord | null;
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
/** A click alone: it doesn't move the focus. */
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const field = (name: string | RegExp) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string | RegExp, value: string) => {
  act(() => field(name).focus());
  fireEvent.change(field(name), { target: { value } });
};

beforeEach(async () => {
  await arriveAtApp();
  localStorage.clear();
  sessionStorage.clear();
  tools.testing = false;
});

describe('a tab', () => {
  it('Your size has the hips just typed in Check’s question', () => {
    open(HERS);
    tap('Check a link');
    fireEvent.change(field('Product link'), { target: { value: ED_DRESS } });
    tap('Check size');
    type('Hips, in', '38');
    tap('Your size');
    expect(field('Hips, in').value).toBe('38');
    expect(stored()).toEqual({ ...HERS, overrides: { hipsCm: 38 * 2.54 } });
  });

  it('a measurement he has just emptied is gone', () => {
    open(HIS);
    type('Chest, in', '');
    tap('Saved');
    tap('Your size');
    expect(field('Chest, in').value).toBe('');
    expect(stored()?.overrides).toBeUndefined();
  });
});

describe('the browser’s Back and Forward', () => {
  /** The height page is on the entry ahead. */
  const withHeightPageAhead = async (units?: UnitSystem) => {
    open(HERS, units);
    tap('Add height, weight or bra size');
    await browserBack();
    expect(title()).toBe('Your size, shop by shop.');
  };

  it('Forward to the height page: what’s typed there doesn’t undo the bust', async () => {
    await withHeightPageAhead();
    type(/^Bust/, '36');
    await browserForward();
    expect(title()).toBe('Add height, weight or bra size.');
    type('Pounds', '143');
    expect(stored()).toMatchObject({ overrides: { chestCm: 36 * 2.54 }, weightKg: expect.closeTo(64.9, 1) });
  });

  it('nor the height typed in For you’s question', async () => {
    await withHeightPageAhead('metric');
    tap('For you');
    type('Height, cm', '165');
    await browserForward();
    expect(field('Height, cm').value).toBe('165');
    type('Weight, kg', '62');
    expect(stored()).toEqual({ ...HERS, heightCm: 165, weightKg: 62 });
  });

  it('half a height is still nothing', async () => {
    await withHeightPageAhead();
    tap('For you');
    type('Feet', '5');
    await browserForward();
    expect(field('Feet').value).toBe('');
    expect(stored()).toEqual(HERS);
  });
});

it('feet alone on the height page aren’t a height, by its Back or the browser’s', async () => {
  open(HERS);
  tap('Add height, weight or bra size');
  type('Feet', '5');
  tap('Back');
  await historySettled();
  expect(title()).toBe('Your size, shop by shop.');
  expect(stored()).toEqual(HERS);
  tap('Add height, weight or bra size');
  type('Feet', '5');
  await browserBack();
  expect(stored()).toEqual(HERS);
});

it('a man typing over his height keeps the saved one, and his tabs, whatever he does next', async () => {
  open(HIS);
  type('Inches', '');
  type('Feet', '');
  type('Pounds', '190');
  type('Feet', '6');
  type('Pounds', '191');
  expect(stored()).toEqual(HIS);
  // The extras at the foot, another tab, and back: the form starts again from what's saved.
  tap('Add a tee you like');
  await browserBack();
  expect(stored()).toEqual(HIS);
  tap('For you');
  tap('Your size');
  expect(field('Pounds').value).toBe('176.4');
  expect(stored()).toEqual(HIS);
});

it('a first men’s form saved with Enter: he’s still in the field', async () => {
  render(<App />);
  tap('Use height and weight');
  tap('Shop men’s clothes');
  type('Feet', '5');
  type('Inches', '10');
  type('Pounds', '176');
  // What Enter does in a form with a submit button.
  tap('Save');
  await historySettled();
  expect(stored()?.bodyType).toBe('mens');
  expect(document.activeElement).toBe(field('Pounds'));
});

it('the next tester never gets the last one’s weight', () => {
  tools.testing = true;
  open({ ...HERS, heightCm: 165 });
  goToFittingRoom();
  type('Pounds', '143');
  tap('Start next tester');
  tap('Clear body, fit style and fit reference?');
  expect(title()).toBe('Know your size before you buy.');
  expect(stored()).toBeNull();
});
