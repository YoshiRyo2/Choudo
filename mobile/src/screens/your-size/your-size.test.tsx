import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { createRef, useState } from 'react';
import { AccessibilityInfo, Keyboard } from 'react-native';
import { inchesToCm, type BrandKey, type PieceKind } from '@choudo/core/domain/links';
import { SHOP_ORDER, type BodyRecord, type WornSize } from '@choudo/core/domain/sizes';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { done, field, forgetField, leave, next, text, type, wait } from '@/tests/typing';
import { resetWindow, setTextSize } from '@/tests/window';

import { YourSize, type YourSizeHandle } from '.';

jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: jest.fn(() => Promise.resolve()) }));
let mockReduced = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduced };
});

const SHOPS = ['Edikted', 'Princess Polly', 'Alo Yoga', 'White Fox', 'Oh Polly', 'Meshki'];
const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const NEW: BodyRecord = { bodyType: 'womens' };
const TAPED: BodyRecord = { bodyType: 'womens', overrides: { chestCm: inchesToCm(34.5), waistCm: inchesToCm(28), hipsCm: inchesToCm(39.5) } };
const [BUST, WAIST, HIPS] = ['Bust, inches', 'Waist, inches', 'Hips, inches'] as const;
const NONE = 'What do you wear for tops?';
const SIZED = 'One you. Three labels.';

const onChange = jest.fn<void, [BodyRecord]>();
const onUnitsChange = jest.fn<void, [UnitSystem]>();
const onHeight = jest.fn();
const onShop = jest.fn<void, [BrandKey, PieceKind]>();
const onAddShop = jest.fn();
const onKind = jest.fn<void, [PieceKind]>();
let announce: jest.SpyInstance;
let dismiss: jest.SpyInstance;
let current: BodyRecord;
let change: (to: Partial<{ record: BodyRecord; units: UnitSystem; shops: readonly BrandKey[]; on: boolean }>) => Promise<void>;
let handle: React.RefObject<YourSizeHandle | null>;

/** Keeps what the page saves, as the tab does. */
interface TabProps {
  start: BodyRecord;
  shops: readonly BrandKey[];
  inUnits: UnitSystem;
  drop: number;
  onAbout?: () => void;
}
function Tab({ start, shops, inUnits, drop, onAbout }: TabProps) {
  const [at, setAt] = useState({ record: start, units: inUnits, shops, on: true });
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
      shops={at.shops}
      drop={drop}
      onShop={onShop}
      onAddShop={onAddShop}
      onAbout={onAbout}
    />
  ) : null;
}
const open = (
  start: BodyRecord = NEW,
  { shops = SHOP_ORDER, units = 'imperial' as UnitSystem, drop = 0, onAbout = undefined as (() => void) | undefined } = {},
) => render(<Tab start={start} shops={shops} inUnits={units} drop={drop} onAbout={onAbout} />);

const title = () => screen.getByRole('header').props.accessibilityLabel;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tag = (shop: string) => button(new RegExp(`^${shop}, `));
const says = (shop: string) => tag(shop).props.accessibilityLabel;
const backs = () => screen.queryAllByTestId('tag-letter', { includeHiddenElements: true }).length;
/** Every tag, then Add a shop, as they are on the rail. */
const onRail = () => within(screen.getByTestId('rail')).getAllByRole('button').map((b) => b.props.accessibilityLabel);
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
const sizes = () => SHOPS.map((shop) => says(shop).split(', ')[1]);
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
  mockReduced = false;
  jest.useRealTimers();
  resetWindow();
});

describe('the rail', () => {
  test('only her shops have a tag, in her order, then Add a shop', async () => {
    await open({ ...NEW, worn: [ED_TOP] }, { shops: ['alo', 'edikted'] });
    expect(onRail()).toEqual(['Alo Yoga, S, for you', 'Edikted, M, you wear', 'Add a shop']);
    expect(title()).toBe('One you. Two labels.');
    // The name under each tag, which is what she looks for.
    expect(screen.getByText('Alo Yoga', { includeHiddenElements: true })).toBeTruthy();
    await tap(button('Add a shop'));
    expect(onAddShop).toHaveBeenCalledTimes(1);
  });

  test('a tag opens its shop on the kind on show', async () => {
    await open(TAPED, { shops: ['edikted'] });
    await tap(button('Dresses'));
    await tap(tag('Edikted'));
    expect(onShop.mock.calls).toEqual([['edikted', 'dress']]);
  });

  test('bottoms with only a top: it asks, and the tags show their backs', async () => {
    await open({ ...NEW, worn: [ED_TOP] }, { shops: ['edikted', 'alo'] });
    expect(backs()).toBe(0);
    await tap(button('Bottoms'));
    expect([title(), chosen('Bottoms'), backs()]).toEqual(['What do you wear for bottoms?', true, 2]);
    expect(says('Edikted')).toBe('Edikted, no size yet');
    expect(screen.queryByText(/confidence/)).toBeNull();
    expect(onKind).toHaveBeenLastCalledWith('bottoms');
  });

  test('no shops: it says how to see a size, with Add a shop there', async () => {
    await open(TAPED, { shops: [] });
    expect([title(), onRail()]).toEqual(['Add a shop to see your size there.', ['Add a shop']]);
  });

  test('says where a shop stops', async () => {
    await open({ ...NEW, overrides: { chestCm: inchesToCm(42) } }, { shops: ['edikted'] });
    expect([says('Edikted'), title(), backs()]).toEqual(['Edikted, stops at XL', 'Edikted stops before your size.', 0]);
  });

  test('what it rests on, and Change, which opens the first shop she named', async () => {
    await open({ ...NEW, worn: [{ ...ED_TOP, shop: 'alo', kind: 'bottoms' }, ED_TOP] }, { shops: ['alo'] });
    expect(screen.getByText('From the M tops you wear at Edikted, and the M bottoms you wear at Alo Yoga.')).toBeTruthy();
    await tap(button('Change'));
    expect(onShop.mock.calls).toEqual([['edikted', 'top']]);
  });

  test('from measurements alone there’s no size to change', async () => {
    await open(TAPED);
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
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
    expect(says('Edikted')).toBe('Edikted, M, for you');
    expect(screen.getByText('Fair confidence')).toBeTruthy();
    expect(screen.getByText(/, from your measurements\.$/)).toBeTruthy();
    expect(dismiss).not.toHaveBeenCalled();
    expect(button('Next: waist')).toBeTruthy();
    expect(announce.mock.calls).toEqual([
      ['Tops: Edikted M, Princess Polly US 4, Alo Yoga S, White Fox S, Oh Polly S, Meshki S.', { queue: true }],
    ]);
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

  test('emptying the only one: the rail stays, all backs', async () => {
    await open({ ...NEW, overrides: { chestCm: 88 } });
    await type(BUST, '');
    await leave();
    expect([current, title(), backs()]).toEqual([NEW, NONE, 6]);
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
    await act(() => handle.current!.leave());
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

describe('a tap while a number waits', () => {
  test('on a tag: the number counts first, and the pad goes', async () => {
    onShop.mockImplementationOnce(() => expect(onChange).toHaveBeenCalledTimes(1));
    await open({ ...NEW, worn: [ED_TOP] });
    await type('Bust, inches, estimated 35', '34.5');
    await slowPress(tag('Alo Yoga'));
    expect(current.overrides).toEqual({ chestCm: 34.5 * 2.54 });
    expect(onShop.mock.calls).toEqual([['alo', 'top']]);
    expect(dismiss).toHaveBeenCalled();
    await leave();
    await wait(2000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  test('on Add a shop: it’s saved first', async () => {
    onAddShop.mockImplementationOnce(() => expect(onChange).toHaveBeenCalledTimes(1));
    await open();
    await type(BUST, '34.5');
    await tap(button('Add a shop'));
    expect(onAddShop).toHaveBeenCalledTimes(1);
  });

  test('on a kind: it’s the one shown after the pause too', async () => {
    await open();
    await type(HIPS, '39.5');
    await tap(button('Dresses'));
    await leave();
    await wait(2000);
    expect([chosen('Dresses'), title()]).toEqual([true, 'Dresses need your top size too.']);
  });

  test('on Add height, weight or bra size: it’s saved first', async () => {
    onHeight.mockImplementationOnce(() => expect(onChange).toHaveBeenCalledTimes(1));
    await open();
    await type(BUST, '34.5');
    await tap(button('Add height, weight or bra size'));
    expect(onHeight).toHaveBeenCalledTimes(1);
  });
});

describe('with sizes', () => {
  test('the kinds, a way to add more, the units, and About when there is one', async () => {
    const onAbout = jest.fn();
    await open(TAPED, { onAbout });
    expect(['Tops', 'Bottoms', 'Dresses'].map(chosen)).toEqual([true, false, false]);
    await tap(button('Add height, weight or bra size'));
    await tap(button('About Choudo'));
    expect([onHeight.mock.calls.length, onAbout.mock.calls.length]).toEqual([1, 1]);
  });

  test('switching units converts her numbers, and saves nothing', async () => {
    await open(TAPED);
    await fireEvent.press(screen.getByText('cm, kg'));
    expect(onUnitsChange.mock.calls).toEqual([['metric']]);
    expect(text('Bust, centimetres')).toBe('87.6');
    expect(onChange).not.toHaveBeenCalled();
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

  test('a size given in the shop’s sheet: the tags follow, and the kind stays', async () => {
    await open({ ...NEW, worn: [ED_TOP] }, { shops: ['edikted', 'alo'] });
    await tap(button('Bottoms'));
    announce.mockClear();
    await change({ record: { ...NEW, worn: [ED_TOP, { ...ED_TOP, kind: 'bottoms' }] } });
    await wait(500);
    expect([chosen('Bottoms'), says('Edikted'), backs()]).toEqual([true, 'Edikted, M, you wear', 0]);
    expect(announce).toHaveBeenCalledTimes(1);
    // Taken back: it asks again, on the same kind.
    await change({ record: { ...NEW, worn: [ED_TOP] } });
    expect([chosen('Bottoms'), backs()]).toEqual([true, 2]);
  });

  test('her last size taken away: the rail stays, all backs', async () => {
    await open({ ...NEW, worn: [ED_TOP] }, { shops: ['edikted', 'alo'] });
    await change({ record: NEW });
    expect([title(), backs(), onRail()]).toEqual([NONE, 2, ['Edikted, no size yet', 'Alo Yoga, no size yet', 'Add a shop']]);
  });
});

describe('the drop', () => {
  const taps = () => jest.mocked(Haptics.impactAsync).mock.calls.length;
  const again = () => screen.queryByRole('button', { name: 'Drop the tags again' });
  const THREE = { shops: ['edikted', 'princesspolly', 'alo'] as const };

  test('opened later, the tags are simply there', async () => {
    await open(TAPED, THREE);
    expect(backs()).toBe(0);
    await wait(5000);
    expect(taps()).toBe(0);
  });

  test('they come down back first, one light tap as each lands, then turn; VoiceOver has the sizes at once', async () => {
    await open(TAPED, { ...THREE, drop: 1 });
    expect([backs(), says('Edikted')]).toEqual([3, 'Edikted, M, for you']);
    await wait(409);
    expect(taps()).toBe(0);
    await wait(1);
    expect(taps()).toBe(1);
    await wait(230);
    expect(taps()).toBe(2);
    await wait(5000);
    expect([taps(), backs()]).toEqual([3, 0]);
  });

  test('Drop the tags again plays it again', async () => {
    await open(TAPED, THREE);
    await tap(again()!);
    expect(backs()).toBe(3);
    await wait(5000);
    expect([taps(), backs()]).toEqual([3, 0]);
  });

  test('a size, or units, given on another screen don’t play it again', async () => {
    await open(TAPED, { ...THREE, drop: 1 });
    await wait(5000);
    await change({ units: 'metric' });
    await change({ record: { ...TAPED, heightCm: 170 } });
    await wait(5000);
    expect(taps()).toBe(3);
  });

  test('nor does a shop added later, which is simply there', async () => {
    await open(TAPED, { shops: ['edikted'], drop: 1 });
    await wait(5000);
    await change({ shops: ['edikted', 'alo'] });
    expect(backs()).toBe(0);
    await wait(5000);
    expect(taps()).toBe(1);
  });

  test('six shops: six taps', async () => {
    await open(TAPED, { drop: 1 });
    await wait(5000);
    expect(taps()).toBe(6);
  });

  test('she leaves halfway: no more taps', async () => {
    await open(TAPED, { ...THREE, drop: 1 });
    await wait(410);
    await act(() => handle.current!.leave());
    await wait(5000);
    expect([taps(), backs()]).toEqual([1, 0]);
  });

  test('with Reduce Motion the sizes are simply there: no taps, and nothing to drop again', async () => {
    mockReduced = true;
    await open(TAPED, { ...THREE, drop: 1 });
    expect([backs(), again()]).toEqual([0, null]);
    await wait(5000);
    expect(taps()).toBe(0);
  });

  test('a size that changes as she types turns once: the new one is on it from the half', async () => {
    const written = () => within(tag('Edikted')).queryByText(/^(M|L)$/, { includeHiddenElements: true })!.props.children;
    await open({ ...NEW, overrides: { chestCm: inchesToCm(34.5) } }, { shops: ['edikted'] });
    await type(BUST, '37');
    await wait(700);
    expect([says('Edikted'), written(), backs()]).toEqual(['Edikted, L, for you', 'M', 1]);
    await wait(250);
    expect(written()).toBe('L');
    await wait(250);
    expect(backs()).toBe(0);
    expect(taps()).toBe(0);
  });

  test('dropped again while a tag is still turning: it comes down whole', async () => {
    await open({ ...NEW, overrides: { chestCm: inchesToCm(34.5) } }, { shops: ['edikted'] });
    await type(BUST, '37');
    await wait(700 + 100);
    await tap(again()!);
    // The turn would have been over by now; the drop is still turning it round.
    await wait(700);
    expect(backs()).toBe(1);
    await wait(5000);
    expect(backs()).toBe(0);
  });
});
