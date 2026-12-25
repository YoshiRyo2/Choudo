// @vitest-environment jsdom
import '../test/dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inchesToCm } from '@choudo/core/domain/links';
import type { BodyRecord, WornSize } from '@choudo/core/domain/sizes';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import { YourSize } from './YourSize';

vi.mock('../analytics', () => ({ track: vi.fn() }));
beforeEach(() => vi.mocked(track).mockClear());
afterEach(() => vi.useRealTimers());

const SHOPS = ['Edikted', 'Princess Polly', 'Alo Yoga', 'White Fox', 'Oh Polly', 'Meshki'];
const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const NEW: BodyRecord = { bodyType: 'womens' };
const TAPED: BodyRecord = {
  bodyType: 'womens',
  overrides: { chestCm: inchesToCm(34.5), waistCm: inchesToCm(28), hipsCm: inchesToCm(39.5) },
};

function open(record: BodyRecord = NEW, { units = 'imperial' as UnitSystem, onAbout = undefined as (() => void) | undefined } = {}) {
  const onChange = vi.fn<(record: BodyRecord) => void>();
  const onUnitsChange = vi.fn<(units: UnitSystem) => void>();
  const onHeight = vi.fn();
  const onKind = vi.fn();
  /** Keeps what the page saves, as App does. */
  function App() {
    const [kept, setKept] = useState(record);
    const [shown, setShown] = useState(units);
    return (
      <YourSize
        record={kept}
        units={shown}
        onChange={(next) => {
          onChange(next);
          setKept(next);
        }}
        onUnitsChange={(next) => {
          onUnitsChange(next);
          setShown(next);
        }}
        lastKind="top"
        onKind={onKind}
        onHeight={onHeight}
        onAbout={onAbout}
      />
    );
  }
  const view = render(<App />);
  return { ...view, onChange, onUnitsChange, onHeight };
}

const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const field = (name: 'Bust' | 'Waist' | 'Hips') => screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${name}`) });
const type = (name: 'Bust' | 'Waist' | 'Hips', value: string) => {
  fireEvent.focus(field(name));
  fireEvent.change(field(name), { target: { value } });
};
const enter = (name: 'Bust' | 'Waist' | 'Hips', value: string) => {
  type(name, value);
  fireEvent.blur(field(name));
};
/** A shop's row, whatever it says after the name. */
const row = (shop: string) => screen.getByRole('button', { name: new RegExp(`^${shop}`) });
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** Each shop's size, as its row says it. */
const sizes = () => SHOPS.map((shop) => row(shop).getAttribute('aria-label')!.split(', ')[1]);
/** From an Edikted M (a 34.75 in bust), and from a bust of 34.5 in. */
const FROM_M = ['M', 'US 4', 'S', 'S', 'S', 'M'];
const FROM_BUST = ['M', 'US 4', 'S', 'S', 'S', 'S'];

describe('the first look', () => {
  it('has only what the design lists', () => {
    const { container } = open(NEW, { onAbout: () => {} });
    expect([...container.querySelectorAll('h1, p, label, button')].map((el) => el.textContent).filter(Boolean)).toEqual([
      'choudo',
      'Know your size before you buy.',
      'Bust, in',
      'Waist, in',
      'Hips, in',
      'Or tap a shop you already buy from.',
      ...SHOPS,
      'Use height and weight',
    ]);
    expect(container.textContent).toBe(
      `choudoKnow your size before you buy.Bust, inWaist, inHips, inOr tap a shop you already buy from.${SHOPS.join('')}Use height and weightStays on this device.`,
    );
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([...SHOPS, 'Use height and weight']);
    expect(screen.queryAllByRole('link')).toEqual([]);
    expect(screen.queryAllByRole('radio')).toEqual([]);
  });

  it('puts no focus in a field, and opens the height page', () => {
    const { onHeight } = open();
    expect(document.activeElement).toBe(document.body);
    tap('Use height and weight');
    expect(onHeight).toHaveBeenCalledOnce();
  });
});

describe('a size she wears', () => {
  it('two taps give six sizes and her measurement', () => {
    const { onChange } = open();
    tap('Edikted');
    expect(title()).toBe('Know your size before you buy.');
    expect(screen.queryByText('Or tap a shop you already buy from.')).toBeNull();
    expect(screen.queryByText('Use height and weight')).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: 'Your top size' })).getByRole('button', { name: 'M' }));

    expect(onChange.mock.calls).toEqual([[{ bodyType: 'womens', worn: [ED_TOP] }]]);
    expect(title()).toBe('Your size, shop by shop.');
    expect(sizes()).toEqual(FROM_M);
    expect(row('Edikted').getAttribute('aria-label')).toBe('Edikted, M, Bust 34–35.5, fits just right');
    expect(field('Bust').value).toBe('');
    expect(field('Bust').placeholder).toBe('35');
    expect(screen.getByRole('textbox', { name: 'Bust est., in (our estimate: 35)' })).toBe(field('Bust'));
    expect(screen.getByRole('textbox', { name: 'Waist, in' })).toBe(field('Waist'));
  });

  it('asks for the kind on show, with Princess Polly’s US in the question', () => {
    open();
    tap('Princess Polly');
    tap('Bottoms');
    const asked = screen.getByRole('group', { name: 'Your bottoms size, US' });
    expect(within(asked).getAllByRole('button').map((b) => b.textContent)).toEqual(['0', '2', '4', '6', '8', '10', '12', '14', '16', '18', '20']);
  });

  it('opens her own row again to say how it fits, or to take it back', () => {
    const { onChange } = open({ ...NEW, worn: [ED_TOP] });
    fireEvent.click(row('Edikted'));
    const fits = within(screen.getByRole('group', { name: 'How does it fit?' }));
    expect(fits.getByRole('button', { name: 'Just right' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(fits.getByRole('button', { name: 'A bit tight' }));
    expect(onChange).toHaveBeenLastCalledWith({ ...NEW, worn: [{ ...ED_TOP, fit: 'tight' }] });
    expect(row('Edikted').getAttribute('aria-label')).toBe('Edikted, L, Bust 35.5–38, your M is a bit tight');

    fireEvent.click(row('Edikted'));
    tap('M');
    expect(onChange).toHaveBeenLastCalledWith(NEW);
    expect(screen.queryByRole('group', { name: 'How does it fit?' })).toBeNull();
    fireEvent.click(row('Edikted'));
    expect(screen.getByText('Or tap a shop you already buy from.')).toBeTruthy();
  });

  it('works by keyboard: the row opens, the size is pressed, and focus goes back to the row', () => {
    open({ ...NEW, worn: [ED_TOP] });
    row('Edikted').focus();
    expect(document.activeElement).toBe(row('Edikted'));
    expect(row('Edikted').getAttribute('aria-expanded')).toBe('false');
    // Enter and Space on a button arrive as a click with detail 0.
    fireEvent.click(row('Edikted'), { detail: 0 });
    expect(row('Edikted').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'M' }).getAttribute('aria-pressed')).toBe('true');
    const large = screen.getByRole('button', { name: 'L' });
    expect(large.getAttribute('aria-pressed')).toBe('false');
    large.focus();
    fireEvent.click(large, { detail: 0 });
    expect(document.activeElement).toBe(row('Edikted'));
    expect(row('Edikted').getAttribute('aria-expanded')).toBe('false');
    expect(row('Edikted').dataset.pointerFocus).toBeUndefined();

    fireEvent.click(row('Edikted'), { detail: 0 });
    const loose = screen.getByRole('button', { name: 'A bit loose' });
    loose.focus();
    fireEvent.click(loose, { detail: 0 });
    expect(document.activeElement).toBe(row('Edikted'));
  });
});

describe('typing a measurement', () => {
  it('gives six sizes when she leaves the field', () => {
    const { onChange } = open();
    type('Bust', '34.5');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(field('Bust'));
    expect(onChange.mock.calls).toEqual([[{ bodyType: 'womens', overrides: { chestCm: 34.5 * 2.54 } }]]);
    expect(title()).toBe('Your size, shop by shop.');
    expect(sizes()).toEqual(FROM_BUST);
    expect(field('Bust').value).toBe('34.5');
    expect(screen.getByRole('textbox', { name: 'Bust, in' })).toBe(field('Bust'));
  });

  it('gives them on Enter too, once', () => {
    const { onChange } = open();
    type('Hips', '39.5');
    fireEvent.keyDown(field('Hips'), { key: 'Enter' });
    fireEvent.blur(field('Hips'));
    expect(onChange).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Bottoms' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('gives them after 700 ms without typing', () => {
    vi.useFakeTimers();
    const { onChange } = open();
    type('Bust', '34');
    act(() => void vi.advanceTimersByTime(600));
    type('Bust', '34.');
    type('Bust', '34.5');
    act(() => void vi.advanceTimersByTime(699));
    expect(onChange).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(onChange.mock.calls).toEqual([[{ bodyType: 'womens', overrides: { chestCm: 34.5 * 2.54 } }]]);
    expect(sizes()).toEqual(FROM_BUST);
    fireEvent.blur(field('Bust'));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('half-typed text says nothing until she leaves, and moves no size', () => {
    vi.useFakeTimers();
    const { onChange } = open(TAPED);
    const before = sizes();
    type('Bust', '3');
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field('Bust').getAttribute('aria-invalid')).toBeNull();
    fireEvent.blur(field('Bust'));
    expect(screen.getByRole('alert').textContent).toBe('Bust should be 24–71 in.');
    expect(field('Bust').getAttribute('aria-invalid')).toBe('true');
    expect(field('Bust').getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
    expect(sizes()).toEqual(before);
    expect(onChange).not.toHaveBeenCalled();
    type('Bust', '36');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('an emptied field waits until she leaves it', () => {
    vi.useFakeTimers();
    const { onChange } = open({ ...TAPED, worn: [ED_TOP] });
    type('Bust', '');
    act(() => void vi.advanceTimersByTime(5000));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(field('Bust'));
    expect(onChange.mock.lastCall![0].overrides).toEqual({ waistCm: inchesToCm(28), hipsCm: inchesToCm(39.5) });
    expect(field('Bust').placeholder).toBe('35');
    expect(screen.getByRole('textbox', { name: 'Bust est., in (our estimate: 35)' })).toBeTruthy();
  });

  it('emptying the only one leaves no empty overrides behind', () => {
    const { onChange } = open({ ...NEW, overrides: { chestCm: 88 } });
    enter('Bust', '');
    expect(onChange).toHaveBeenLastCalledWith(NEW);
    expect(title()).toBe('Know your size before you buy.');
  });

  it('leaving a field she didn’t change saves nothing', () => {
    // 88 cm shows as 34.6 in, which isn't quite 88 cm.
    const { onChange } = open({ ...NEW, overrides: { chestCm: 88 } });
    expect(field('Bust').value).toBe('34.6');
    fireEvent.focus(field('Bust'));
    fireEvent.blur(field('Bust'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps out what can’t be in a number', () => {
    open();
    type('Bust', '34,5 in');
    expect(field('Bust').value).toBe('34,5');
  });

  it('keeps a size she picked while a typed number was waiting', () => {
    vi.useFakeTimers();
    const { onChange } = open();
    tap('Edikted');
    // Some phones keep the field focused when a button is tapped: it's left only when focus moves to the row.
    field('Hips').focus();
    type('Hips', '39.5');
    tap('M');
    act(() => void vi.advanceTimersByTime(700));
    expect(onChange.mock.lastCall![0]).toEqual({ ...NEW, worn: [ED_TOP], overrides: { hipsCm: 39.5 * 2.54 } });
  });
});

describe('a number that’s out of range', () => {
  it('says so on leaving, and is never saved', () => {
    const { onChange } = open();
    type('Bust', '300');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.blur(field('Bust'));
    expect(screen.getByRole('alert').textContent).toBe('Bust should be 24–71 in.');
    expect(screen.queryByRole('button', { name: 'Use cm' })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(title()).toBe('Know your size before you buy.');
  });

  it('offers cm when that’s what it must be, and keeps the number', () => {
    const { onChange, onUnitsChange } = open();
    enter('Bust', '90');
    expect(screen.getByRole('alert').textContent).toBe('Bust should be 24–71 in.');
    expect(onChange).not.toHaveBeenCalled();
    tap('Use cm');
    expect(onUnitsChange.mock.calls).toEqual([['metric']]);
    expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { chestCm: 90 } }]]);
    expect(field('Bust').value).toBe('90');
    expect(screen.getByRole('textbox', { name: 'Bust, cm' })).toBe(field('Bust'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(field('Bust'));
    expect(title()).toBe('Your size, shop by shop.');
  });

  it('keeps and saves every number that must be cm, from one tap', () => {
    const { onChange, onUnitsChange } = open();
    enter('Bust', '90');
    enter('Waist', '75');
    enter('Hips', '98');
    expect(screen.getAllByRole('alert')).toHaveLength(3);
    fireEvent.click(screen.getAllByRole('button', { name: 'Use cm' })[1]!);
    expect(onUnitsChange.mock.calls).toEqual([['metric']]);
    expect((['Bust', 'Waist', 'Hips'] as const).map((name) => field(name).value)).toEqual(['90', '75', '98']);
    expect(onChange.mock.lastCall![0]).toEqual({ ...NEW, overrides: { chestCm: 90, waistCm: 75, hipsCm: 98 } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(field('Waist'));
  });

  it('converts only what was right in inches, and leaves a number that’s wrong in both as typed', () => {
    const { onChange } = open();
    enter('Bust', '34.5');
    tap('Bottoms');
    enter('Waist', '75');
    enter('Hips', '300');
    tap('Use cm');
    expect((['Bust', 'Waist', 'Hips'] as const).map((name) => field(name).value)).toEqual(['87.6', '75', '300']);
    expect(onChange.mock.lastCall![0]).toEqual({ ...NEW, overrides: { chestCm: 34.5 * 2.54, waistCm: 75 } });
    expect(screen.getByRole('alert').textContent).toBe('Hips should be 60–180 cm.');
  });
});

describe('with sizes', () => {
  it('has the kinds, the confidence line, a way to add more and the units', () => {
    const { onHeight, container } = open(TAPED);
    const kinds = within(screen.getByRole('group', { name: 'Kind of clothes' })).getAllByRole('button');
    expect(kinds.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['Tops', 'true'],
      ['Bottoms', 'false'],
      ['Dresses', 'false'],
    ]);
    expect(container.textContent).toContain('Fair confidence, from your measurements.');
    expect(screen.queryByText('Stays on this device.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'About Choudo' })).toBeNull();
    tap('Add height, weight or bra size');
    expect(onHeight).toHaveBeenCalledOnce();
    tap('Dresses');
    expect(sizes()).toEqual(['L', 'US 6', 'M', 'M', 'M', 'M']);
  });

  it('opens About Choudo when there is one', () => {
    const onAbout = vi.fn();
    open(TAPED, { onAbout });
    tap('About Choudo');
    expect(onAbout).toHaveBeenCalledOnce();
  });

  it('switching units converts her numbers and the shops’, and saves nothing', () => {
    const { onChange, onUnitsChange } = open();
    enter('Bust', '34.5');
    onChange.mockClear();
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(onUnitsChange).toHaveBeenCalledExactlyOnceWith('metric');
    expect(field('Bust').value).toBe('87.6');
    expect(row('Edikted').getAttribute('aria-label')).toBe('Edikted, M, Bust 86–90');
    fireEvent.focus(field('Bust'));
    fireEvent.blur(field('Bust'));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: 'ft, lb' }));
    expect(field('Bust').value).toBe('34.5');
  });

  it('announces a fill once, not row by row', () => {
    const { container } = open();
    const live = () => [...container.querySelectorAll('[role=status], [role=alert], [aria-live]')];
    expect(live().map((el) => el.textContent)).toEqual(['']);
    enter('Bust', '34.5');
    const said = 'Tops: Edikted M, Princess Polly US 4, Alo Yoga S, White Fox S, Oh Polly S, Meshki S.';
    expect(live().map((el) => el.textContent)).toEqual([said]);
    // Opening and closing a shop fills nothing in.
    fireEvent.click(row('Alo Yoga'));
    fireEvent.click(row('Alo Yoga'));
    expect(live().map((el) => el.textContent)).toEqual(['']);
  });

  it('says where a shop stops', () => {
    open({ ...NEW, overrides: { chestCm: inchesToCm(42) } });
    expect(row('Edikted').textContent).toBe('EdiktedBust to 39.5Stops at XL');
    expect(row('Edikted').getAttribute('aria-label')).toBe('Edikted, Stops at XL, Bust to 39.5');
  });
});

describe('a kind we can’t size yet', () => {
  it('opens the shop she named, and says what’s missing', () => {
    open({ ...NEW, worn: [ED_TOP] });
    tap('Bottoms');
    expect(title()).toBe('Bottoms need your waist or hips.');
    expect(screen.getByRole('group', { name: 'Your bottoms size' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Bottoms need your waist or hips.');
    enter('Hips', '39.5');
    expect(title()).toBe('Your size, shop by shop.');
    expect(screen.queryByRole('group', { name: 'Your bottoms size' })).toBeNull();
  });

  it('asks by the headline alone when she named none', () => {
    open({ ...NEW, overrides: { chestCm: 88 } });
    tap('Bottoms');
    expect(title()).toBe('Bottoms need your waist or hips.');
    expect(SHOPS.map((shop) => row(shop).getAttribute('aria-expanded'))).toEqual(SHOPS.map(() => 'false'));
    expect(SHOPS.map((shop) => row(shop).getAttribute('aria-label'))).toEqual(SHOPS);
  });
});

describe('the counts', () => {
  const counted = () => vi.mocked(track).mock.calls.map(([event]) => event);

  it('a size picked, then sizes shown; nothing for clearing it', () => {
    open();
    tap('Edikted');
    expect(counted()).toEqual([]);
    tap('M');
    expect(counted()).toEqual(['worn-size-added', 'sizes-shown']);
    fireEvent.click(row('Edikted'));
    tap('M');
    expect(counted()).toEqual(['worn-size-added', 'sizes-shown']);
  });

  it('a measurement saved, not typed or emptied', () => {
    open();
    type('Bust', '34.5');
    expect(counted()).toEqual([]);
    fireEvent.blur(field('Bust'));
    expect(counted()).toEqual(['measurement-typed', 'sizes-shown']);
    enter('Bust', '');
    enter('Bust', '300');
    expect(counted()).toEqual(['measurement-typed', 'sizes-shown']);
  });

  it('sizes she already had', () => {
    open(TAPED);
    expect(counted()).toEqual(['sizes-shown']);
  });
});

type Girth = 'Bust' | 'Waist' | 'Hips';
const GIRTH_NAMES: readonly Girth[] = ['Bust', 'Waist', 'Hips'];
const girths = () => GIRTH_NAMES.map((name) => field(name).value);
const isOpen = (shop: string) => row(shop).getAttribute('aria-expanded') === 'true';
const kindShown = () => within(screen.getByRole('group', { name: 'Kind of clothes' })).getAllByRole('button').find((b) => b.getAttribute('aria-pressed') === 'true')!.textContent;
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const typeIn = (name: Girth, value: string) => {
  act(() => field(name).focus());
  type(name, value);
};
/** A press in the order a browser sends it; focus moves as the mouse goes down, `during` it still is. */
function press(el: HTMLElement, by: 'mouse' | 'touch' = 'mouse', during: () => void = () => {}) {
  if (by === 'touch') {
    fireEvent.pointerDown(el);
    wait(100);
    fireEvent.pointerUp(el);
  }
  fireEvent.mouseDown(el);
  act(() => el.focus());
  during();
  fireEvent.mouseUp(el);
  expect(el.isConnected).toBe(true);
  // In a browser React draws between one listener and the next, so what the page does first can take the button away.
  el.addEventListener('click', () => flushSync(() => {}), { capture: true, once: true });
  fireEvent.click(el, { detail: 1 });
  wait(0);
}

describe('cm or inches', () => {
  it('“Use cm” is there with sizes on show too, and keeps every number typed that can be cm', () => {
    const { onChange } = open();
    enter('Waist', '65');
    expect(title()).toBe('Your size, shop by shop.');
    enter('Bust', '90');
    enter('Hips', '98');
    fireEvent.click(screen.getAllByRole('button', { name: 'Use cm' })[0]!);
    expect(girths()).toEqual(['90', '65', '98']);
    expect(onChange.mock.lastCall![0]).toEqual({ ...NEW, overrides: { chestCm: 90, waistCm: 65, hipsCm: 98 } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('65 in is a waist like any other: the unit switch converts it', () => {
    const { onChange } = open();
    enter('Waist', '65');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(field('Waist').value).toBe('165.1');
    // It was converted, so it's no longer a number she typed.
    fireEvent.click(screen.getByRole('radio', { name: 'ft, lb' }));
    enter('Bust', '90');
    tap('Use cm');
    expect(girths()).toEqual(['90', '165.1', '']);
    expect(onChange.mock.lastCall![0]).toEqual({ ...NEW, overrides: { chestCm: 90, waistCm: 65 * 2.54 } });
  });

  it('the unit switch leaves a number that’s out of range as typed, and it counts if it’s right there', () => {
    const { onChange } = open({ ...NEW, overrides: { waistCm: 70 } });
    enter('Bust', '90');
    enter('Hips', '300');
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(girths()).toEqual(['90', '70', '300']);
    expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { waistCm: 70, chestCm: 90 } }]]);
    expect(screen.getByRole('alert').textContent).toBe('Hips should be 60–180 cm.');
  });

  it('faults and converts only what she typed: saved hips of 180 cm stay exactly that', () => {
    const big: BodyRecord = { ...NEW, overrides: { hipsCm: 180 } };
    const { onChange } = open(big);
    expect(field('Hips').value).toBe('70.9');
    fireEvent.focus(field('Hips'));
    fireEvent.blur(field('Hips'));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(field('Hips').value).toBe('180');
    fireEvent.click(screen.getByRole('radio', { name: 'ft, lb' }));
    expect(onChange).not.toHaveBeenCalled();
    enter('Bust', '90');
    tap('Use cm');
    expect(girths()).toEqual(['90', '', '180']);
    expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { hipsCm: 180, chestCm: 90 } }]]);
  });

  it('a unit tapped with a field just emptied: it’s empty in the new one too', () => {
    const { onChange } = open(TAPED);
    typeIn('Bust', '');
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(field('Bust').value).toBe('');
    expect(onChange.mock.lastCall![0].overrides).toEqual({ waistCm: inchesToCm(28), hipsCm: inchesToCm(39.5) });
  });
});

describe.each(['mouse', 'touch'] as const)('a field left by a press (%s)', (by) => {
  beforeEach(() => void vi.useFakeTimers());

  it('a wrong number: the shop opens, and only then does the message move it', () => {
    const { onChange } = open();
    typeIn('Bust', '90');
    press(row('Alo Yoga'), by, () => {
      wait(2000);
      expect(screen.queryByRole('alert')).toBeNull();
    });
    expect(isOpen('Alo Yoga')).toBe(true);
    expect(screen.getByRole('alert').textContent).toBe('Bust should be 24–71 in.');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a right one while another shop is open: that one closes, the pressed one opens', () => {
    const { onChange } = open();
    tap('Edikted');
    typeIn('Bust', '34.5');
    press(row('Alo Yoga'), by, () => {
      wait(2000);
      expect([isOpen('Edikted'), title()]).toEqual([true, 'Know your size before you buy.']);
    });
    expect([isOpen('Edikted'), isOpen('Alo Yoga')]).toEqual([false, true]);
    expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { chestCm: 34.5 * 2.54 } }]]);
    wait(2000);
    expect(isOpen('Alo Yoga')).toBe(true);
  });

  it('the open shop itself: it closes', () => {
    open();
    tap('Edikted');
    typeIn('Bust', '34.5');
    press(row('Edikted'), by);
    expect(isOpen('Edikted')).toBe(false);
  });

  it('a size in the open shop: both count, the size for what was asked', () => {
    const { onChange } = open();
    tap('Edikted');
    typeIn('Hips', '39.5');
    press(screen.getByRole('button', { name: 'M' }), by, () => wait(2000));
    expect(onChange.mock.lastCall![0]).toEqual({ ...NEW, worn: [ED_TOP], overrides: { hipsCm: 39.5 * 2.54 } });
  });

  it('the next field, typed in before the press is over: both count', () => {
    const { onChange } = open();
    typeIn('Bust', '34.5');
    press(field('Waist'), by, () => type('Waist', '28'));
    wait(700);
    expect(onChange.mock.lastCall![0]).toEqual({ ...NEW, overrides: { chestCm: 34.5 * 2.54, waistCm: 28 * 2.54 } });
    expect(girths()).toEqual(['34.5', '28', '']);
  });

  it('something off the page gets the number before its click', () => {
    const { onChange } = open();
    typeIn('Bust', '34.5');
    fireEvent.mouseDown(document.body);
    act(() => field('Bust').blur());
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.mouseUp(document.body);
    expect(onChange).toHaveBeenCalledOnce();
  });
});

describe('a tap that leaves the field focused, as on some phones', () => {
  beforeEach(() => void vi.useFakeTimers());

  it('a long touch on the next field, with no mouse events: both numbers count', () => {
    const { onChange } = open();
    typeIn('Bust', '34.5');
    fireEvent.pointerDown(field('Waist'));
    act(() => field('Waist').focus());
    wait(600);
    fireEvent.pointerUp(field('Waist'));
    type('Waist', '28');
    wait(2000);
    expect(onChange.mock.lastCall![0]).toEqual({ ...NEW, overrides: { chestCm: 34.5 * 2.54, waistCm: 28 * 2.54 } });
  });

  it('a shop stays open after the pause', () => {
    const { onChange } = open();
    typeIn('Bust', '34.5');
    wait(300);
    fireEvent.click(row('Alo Yoga'));
    expect(onChange).toHaveBeenCalledOnce();
    wait(2000);
    expect(isOpen('Alo Yoga')).toBe(true);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('a kind stays picked after the pause', () => {
    open();
    tap('Edikted');
    typeIn('Hips', '39.5');
    tap('Dresses');
    wait(2000);
    expect(kindShown()).toBe('Dresses');
    expect(title()).toBe('Dresses need your bust too.');
  });

  it('“Use height and weight” opens with the number saved', () => {
    const { onChange, onHeight } = open();
    typeIn('Bust', '34.5');
    tap('Use height and weight');
    expect(onHeight).toHaveBeenCalledOnce();
    expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { chestCm: 34.5 * 2.54 } }]]);
  });

  it('a tap in the field she’s typing in isn’t leaving it', () => {
    open();
    typeIn('Bust', '3');
    fireEvent.click(field('Bust'));
    wait(2000);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

it('a number typed just before the page closes counts', () => {
  const { onChange, unmount } = open();
  type('Bust', '34.5');
  unmount();
  expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { chestCm: 34.5 * 2.54 } }]]);
});

it.each(['34.5.5', '.', '3,4,5'])('“%s” isn’t a number: says the range on leaving, and the last good one stays', (text) => {
  vi.useFakeTimers();
  const { onChange } = open();
  typeIn('Bust', '34.5');
  wait(700);
  type('Bust', text);
  wait(2000);
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.blur(field('Bust'));
  expect(screen.getByRole('alert').textContent).toBe('Bust should be 24–71 in.');
  expect(screen.queryByRole('button', { name: 'Use cm' })).toBeNull();
  expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { chestCm: 34.5 * 2.54 } }]]);
  expect(sizes()).toEqual(FROM_BUST);
});

describe('filling in', () => {
  /** Each row's size, tag or "Stops at". A new one fades in. */
  const filled = () => SHOPS.map((shop) => row(shop).lastElementChild!);

  it('the tag fades as the other sizes do', () => {
    open({ ...NEW, worn: [ED_TOP] });
    expect(row('Edikted').querySelector('.shop-row__tag')).toBeTruthy();
    expect(filled().map((el) => el.classList.contains('your-size__fill'))).toEqual(SHOPS.map(() => true));
  });

  it.each([
    ['sizes', TAPED],
    ['stops', { ...NEW, overrides: { chestCm: 125, hipsCm: 140 } }],
  ])('on a change of kind every row fades, even one whose %s stay the same', (_, record) => {
    open(record);
    const before = filled();
    tap('Bottoms');
    expect(filled().filter((el) => before.includes(el))).toEqual([]);
  });
});
