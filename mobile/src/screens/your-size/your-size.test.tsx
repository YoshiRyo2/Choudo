import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { createRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet } from 'react-native';
import { inchesToCm, type PieceKind } from '@choudo/core/domain/links';
import { shopBody, SHOP_ORDER, type BodyRecord, type WornSize } from '@choudo/core/domain/sizes';
import { announcement } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { done, field, forgetField, leave, next, text, type, wait } from '@/tests/typing';
import { resetWindow, setTextSize, setWindowHeight } from '@/tests/window';

import { YourSize, type YourSizeHandle } from '.';

jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: jest.fn(() => Promise.resolve()) }));

const SHOPS = ['Edikted', 'Princess Polly', 'Alo Yoga', 'White Fox', 'Oh Polly', 'Meshki'];
const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const NEW: BodyRecord = { bodyType: 'womens' };
const TAPED: BodyRecord = { bodyType: 'womens', overrides: { chestCm: inchesToCm(34.5), waistCm: inchesToCm(28), hipsCm: inchesToCm(39.5) } };
const [BUST, WAIST, HIPS] = ['Bust, inches', 'Waist, inches', 'Hips, inches'] as const;
const FIRST = 'Know your size before you buy.';
const SIZED = 'Your size, shop by shop.';

const onChange = jest.fn<void, [BodyRecord]>();
const onUnitsChange = jest.fn<void, [UnitSystem]>();
const onHeight = jest.fn();
const onKind = jest.fn<void, [PieceKind]>();
let announce: jest.SpyInstance;
let dismiss: jest.SpyInstance;
let current: BodyRecord;
let change: (to: Partial<{ record: BodyRecord; units: UnitSystem; on: boolean }>) => Promise<void>;
let handle: React.RefObject<YourSizeHandle | null>;

/** Keeps what the page saves, as the tab does. */
function Tab({ start, inUnits, onAbout }: { start: BodyRecord; inUnits: UnitSystem; onAbout?: () => void }) {
  const [at, setAt] = useState({ record: start, units: inUnits, on: true });
  current = at.record;
  change = (to) => act(() => setAt((now) => ({ ...now, ...to })));
  return at.on ? (
    <YourSize
      ref={handle}
      record={at.record}
      units={at.units}
      onChange={(record) => {
        onChange(record);
        setAt((now) => ({ ...now, record }));
      }}
      onUnitsChange={(units) => {
        onUnitsChange(units);
        setAt((now) => ({ ...now, units }));
      }}
      lastKind="top"
      onKind={onKind}
      onHeight={onHeight}
      onAbout={onAbout}
    />
  ) : null;
}
const open = (start: BodyRecord = NEW, { units = 'imperial' as UnitSystem, onAbout = undefined as (() => void) | undefined } = {}) =>
  render(<Tab start={start} inUnits={units} onAbout={onAbout} />);

const title = () => screen.getByRole('header').props.accessibilityLabel;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const row = (shop: string) => button(new RegExp(`^${shop}`));
const isOpen = (shop: string) => row(shop).props.accessibilityState.expanded;
const chosen = (name: string) => button(name).props.accessibilityState.selected;
const tap = (el: Parameters<typeof fireEvent.press>[0]) => fireEvent.press(el);
/** A slow press: the finger stays down for a while first. */
async function slowPress(el: Parameters<typeof fireEvent.press>[0], during: () => void = () => {}) {
  await fireEvent(el, 'touchStart', {});
  await wait(2000);
  during();
  await fireEvent(el, 'touchEnd', {});
  await tap(el);
  await wait(0);
}
const sizes = () => SHOPS.map((shop) => row(shop).props.accessibilityLabel.split(', ')[1]);
const FROM_BUST = ['M', 'US 4', 'S', 'S', 'S', 'S'];

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  setTextSize(1);
  forgetField();
  handle = createRef();
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockClear();
  dismiss = jest.spyOn(Keyboard, 'dismiss').mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  resetWindow();
});

describe('the first look', () => {
  test('has only what the design lists, and no field in hand', async () => {
    await open(NEW, { onAbout: () => {} });
    expect(title()).toBe(FIRST);
    expect(screen.getByText('choudo')).toBeTruthy();
    expect([BUST, WAIST, HIPS].map((name) => field(name).props.autoFocus)).toEqual([undefined, undefined, undefined]);
    expect(screen.getByText('Or tap a shop you already buy from.')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel ?? 'Use height and weight')).toEqual([...SHOPS, 'Use height and weight']);
    expect(SHOP_ORDER).toHaveLength(6);
    expect(screen.getByText('Stays on this device.')).toBeTruthy();
    for (const later of ['Tops', 'ft, lb', 'About Choudo', /confidence/]) expect(screen.queryByText(later)).toBeNull();
    await tap(button('Use height and weight'));
    expect(onHeight).toHaveBeenCalledTimes(1);
  });

  test.each([
    [667, 52],
    [852, 60],
  ])('in a window %i high, shop rows are %i', async (height, expected) => {
    setWindowHeight(height);
    await open();
    expect(StyleSheet.flatten(row('Edikted').props.style)).toMatchObject({ minHeight: expected });
  });
});

describe('typing a measurement', () => {
  test('sizes fill in as she pauses, and she’s still in the field', async () => {
    await open();
    await type(BUST, '34.5');
    await wait(699);
    expect(onChange).not.toHaveBeenCalled();
    await wait(1);
    await wait(1);
    expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { chestCm: 34.5 * 2.54 } }]]);
    expect([title(), text(BUST)]).toEqual([SIZED, '34.5']);
    expect(sizes()).toEqual(FROM_BUST);
    expect(row('Edikted').props.accessibilityLabel).toBe('Edikted, M, Bust 34–35.5');
    expect(screen.getByText('Fair confidence')).toBeTruthy();
    expect(screen.getByText(/, from your measurements\.$/)).toBeTruthy();
    expect(dismiss).not.toHaveBeenCalled();
    expect(button('Next: waist')).toBeTruthy();
    expect(announce.mock.calls).toEqual([[announcement({ kind: 'top', open: null, ask: null }, shopBody(current), 'imperial'), { queue: true }]]);
  });

  test('Next goes on to the waist, then the hips, which has Done only', async () => {
    await open();
    await type(BUST, '34.5');
    await next('waist', WAIST);
    await type(WAIST, '28');
    await next('hips', HIPS);
    expect(screen.queryByText(/^Next/)).toBeNull();
    await type(HIPS, '39.5');
    await done();
    expect(current.overrides).toEqual({ chestCm: 34.5 * 2.54, waistCm: 28 * 2.54, hipsCm: 39.5 * 2.54 });
  });

  test('half-typed or emptied text moves no size until she leaves', async () => {
    await open({ ...TAPED, worn: [ED_TOP] });
    const before = sizes();
    await type(BUST, '3');
    await wait(5000);
    expect([screen.queryByRole('alert'), sizes()]).toEqual([null, before]);
    await type(BUST, '');
    await wait(5000);
    expect(onChange).not.toHaveBeenCalled();
    await leave();
    expect(current.overrides).toEqual({ waistCm: inchesToCm(28), hipsCm: inchesToCm(39.5) });
    expect(field('Bust, inches, estimated 35').props.placeholder).toBe('35');
    expect(screen.getByText('Bust est., in', { includeHiddenElements: true })).toBeTruthy();
  });

  test('emptying the only one is the first look again', async () => {
    await open({ ...NEW, overrides: { chestCm: 88 } });
    await type(BUST, '');
    await leave();
    expect([current, title()]).toEqual([NEW, FIRST]);
  });

  test('leaving a field she didn’t change saves nothing', async () => {
    await open({ ...NEW, overrides: { chestCm: 88 } });
    await fireEvent(field(BUST), 'focus');
    await fireEvent(field(BUST), 'blur');
    await wait(1000);
    expect(onChange).not.toHaveBeenCalled();
  });

  test('a number typed just before the page closes counts', async () => {
    await open();
    await type(BUST, '34.5');
    await change({ on: false });
    expect(onChange.mock.calls).toEqual([[{ ...NEW, overrides: { chestCm: 34.5 * 2.54 } }]]);
  });

  test('or before the tab is left', async () => {
    await open();
    await type(BUST, '34.5');
    await act(() => handle.current!.saveWaiting());
    expect(current.overrides).toEqual({ chestCm: 34.5 * 2.54 });
  });
});

describe('a number that’s out of range', () => {
  test('says so on leaving, and the last good one stays', async () => {
    await open();
    await type(BUST, '34.5');
    await wait(700);
    await type(BUST, '300');
    await leave();
    expect(screen.getByRole('alert')).toHaveTextContent('Bust should be 24–71 in.');
    expect(screen.queryByRole('button', { name: 'Use cm' })).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(sizes()).toEqual(FROM_BUST);
  });

  test('offers cm when that’s what it must be, and keeps every such number', async () => {
    await open();
    await type(BUST, '88');
    await type(WAIST, '75');
    await leave();
    expect(screen.getByText('Bust should be 24–71 in.')).toBeTruthy();
    await tap(screen.getAllByRole('button', { name: 'Use cm' })[0]!);
    expect(onUnitsChange.mock.calls).toEqual([['metric']]);
    expect(current).toEqual({ ...NEW, overrides: { chestCm: 88, waistCm: 75 } });
    expect(text('Bust, centimetres')).toBe('88');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a size she wears', () => {
  test('two taps fill in every shop, with one light tap of the phone and one announcement', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    focus.mockClear();
    await open();
    await tap(row('Edikted'));
    expect([title(), isOpen('Edikted'), announce.mock.calls.length]).toEqual([FIRST, true, 0]);
    // VoiceOver hears whose sizes, and which.
    expect(row('Edikted').props.accessibilityLabel).toBe('Edikted, Your top size');
    expect(screen.queryByText('Use height and weight')).toBeNull();
    expect(screen.getByText('Your top size')).toBeTruthy();
    await tap(button('M'));
    await wait(0);
    expect(onChange.mock.calls).toEqual([[{ ...NEW, worn: [ED_TOP] }]]);
    expect(isOpen('Edikted')).toBe(false);
    expect(row('Edikted').props.accessibilityLabel).toBe('Edikted, M, Bust 34–35.5, fits just right');
    expect(sizes()).toEqual(['M', 'US 4', 'S', 'S', 'S', 'M']);
    expect(field('Bust, inches, estimated 35').props.placeholder).toBe('35');
    expect(announce.mock.calls).toEqual([[announcement({ kind: 'top', open: null, ask: null }, shopBody(current), 'imperial'), { queue: true }]]);
    expect(jest.mocked(Haptics.impactAsync).mock.calls).toEqual([['light']]);
    // VoiceOver goes back to the row: the size she pressed is gone.
    expect(focus).toHaveBeenCalledTimes(1);
    focus.mockRestore();
  });

  test('her own row opens again to say how it fits, or to take it back', async () => {
    await open({ ...NEW, worn: [ED_TOP] });
    await tap(row('Edikted'));
    expect([chosen('M'), chosen('Fits just right')]).toEqual([true, true]);
    await tap(button('Fits a bit tight'));
    expect(current.worn).toEqual([{ ...ED_TOP, fit: 'tight' }]);
    expect(row('Edikted').props.accessibilityLabel).toBe('Edikted, L, Bust 35.5–38, your M is a bit tight');
    await tap(row('Edikted'));
    await tap(button('M'));
    expect([current, isOpen('Edikted')]).toEqual([NEW, true]);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  test('bottoms ask for what they lack, in the shop she named', async () => {
    await open({ ...NEW, worn: [ED_TOP] });
    await tap(button('Bottoms'));
    expect([title(), isOpen('Edikted'), chosen('Bottoms')]).toEqual(['Bottoms need your waist or hips.', true, true]);
    expect(screen.getByText('Your bottoms size')).toBeTruthy();
    expect(onKind).toHaveBeenLastCalledWith('bottoms');
  });
});

describe('a tap while a number waits', () => {
  test('on a shop: both count, and the pad goes', async () => {
    await open();
    await type(BUST, '34.5');
    await tap(row('Alo Yoga'));
    expect([current.overrides, isOpen('Alo Yoga')]).toEqual([{ chestCm: 34.5 * 2.54 }, true]);
    expect(dismiss).toHaveBeenCalled();
    await leave();
    await wait(2000);
    expect([isOpen('Alo Yoga'), onChange.mock.calls.length]).toEqual([true, 1]);
  });

  test('on a size, slowly: nothing moves under her finger, and both count', async () => {
    await open();
    await tap(row('Edikted'));
    await type(HIPS, '39.5');
    await slowPress(button('M'), () => expect([title(), isOpen('Edikted')]).toEqual([FIRST, true]));
    expect(current).toEqual({ ...NEW, worn: [ED_TOP], overrides: { hipsCm: 39.5 * 2.54 } });
  });

  test('on another shop while one is open: that one closes, the pressed one opens', async () => {
    await open();
    await tap(row('Edikted'));
    await type(BUST, '34.5');
    await slowPress(row('Alo Yoga'));
    expect([isOpen('Edikted'), isOpen('Alo Yoga')]).toEqual([false, true]);
  });

  test('on the open shop itself: it closes', async () => {
    await open();
    await tap(row('Edikted'));
    await type(BUST, '34.5');
    await tap(row('Edikted'));
    expect(isOpen('Edikted')).toBe(false);
  });

  test('on a kind: it’s the one shown after the pause too', async () => {
    await open();
    await tap(row('Edikted'));
    await type(HIPS, '39.5');
    await tap(button('Dresses'));
    await leave();
    await wait(2000);
    expect([chosen('Dresses'), title()]).toEqual([true, 'Dresses need your bust too.']);
  });

  test('on “Use height and weight”: it’s saved first', async () => {
    onHeight.mockImplementationOnce(() => expect(onChange).toHaveBeenCalledTimes(1));
    await open();
    await type(BUST, '34.5');
    await tap(button('Use height and weight'));
    expect(onHeight).toHaveBeenCalledTimes(1);
  });
});

describe('with sizes', () => {
  test('the kinds, a way to add more, the units, and About when there is one', async () => {
    const onAbout = jest.fn();
    await open(TAPED, { onAbout });
    expect(['Tops', 'Bottoms', 'Dresses'].map(chosen)).toEqual([true, false, false]);
    expect(screen.queryByText('Stays on this device.')).toBeNull();
    await tap(button('Add height, weight or bra size'));
    await tap(button('About Choudo'));
    expect([onHeight.mock.calls.length, onAbout.mock.calls.length]).toEqual([1, 1]);
  });

  test('switching units converts her numbers and the shops’, and saves nothing', async () => {
    await open(TAPED);
    await fireEvent.press(screen.getByText('cm, kg'));
    expect(onUnitsChange.mock.calls).toEqual([['metric']]);
    expect(text('Bust, centimetres')).toBe('87.6');
    expect(row('Edikted').props.accessibilityLabel).toBe('Edikted, M, Bust 86–90');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('says where a shop stops', async () => {
    await open({ ...NEW, overrides: { chestCm: inchesToCm(42) } });
    expect(row('Edikted').props.accessibilityLabel).toBe('Edikted, Stops at XL, Bust to 39.5');
  });
});

describe('changed on another screen, with this one still there', () => {
  test('a measurement given there shows here, and what’s typed next goes with it', async () => {
    await open({ ...NEW, overrides: { chestCm: 88 } });
    await change({ record: { ...NEW, heightCm: 170, overrides: { chestCm: inchesToCm(36) } } });
    expect(text(BUST)).toBe('36');
    await type(HIPS, '39.5');
    await leave();
    expect(current).toEqual({ ...NEW, heightCm: 170, overrides: { chestCm: inchesToCm(36), hipsCm: 39.5 * 2.54 } });
  });

  test('other units: her numbers in them, and nothing saved', async () => {
    await open(TAPED);
    await change({ units: 'metric' });
    expect(text('Bust, centimetres')).toBe('87.6');
    await wait(5000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
