import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { Keyboard, StyleSheet, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { BrandKey } from '@choudo/core/domain/links';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { forgetField, leave, text, type, wait } from '@/tests/typing';
import { resetWindow, setTextSize } from '@/tests/window';
import { TAB_BAR } from '@/utils/tab-bar';

import { FirstSize } from './first-size';

jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: jest.fn(() => Promise.resolve()) }));

const NEW: BodyRecord = { bodyType: 'womens' };
const onDone = jest.fn<void, [BodyRecord]>();
const onHeight = jest.fn();
const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, bottom: 34, left: 0, right: 0 } };
let change: (to: Partial<{ record: BodyRecord; units: UnitSystem }>) => Promise<void>;

function Tab({ shops, overTabs }: { shops: readonly BrandKey[]; overTabs?: boolean }) {
  const [at, setAt] = useState<{ record: BodyRecord; units: UnitSystem }>({ record: NEW, units: 'imperial' });
  change = (to) => act(() => setAt((now) => ({ ...now, ...to })));
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <FirstSize {...at} shops={shops} onUnitsChange={(units) => setAt((now) => ({ ...now, units }))} onDone={onDone} onHeight={onHeight} overTabs={overTabs} />
    </SafeAreaProvider>
  );
}
const open = (shops: readonly BrandKey[]) => render(<Tab shops={shops} />);
/** The room the foot keeps under the button. */
function under() {
  let node = button('Show my sizes').parent;
  while (node && StyleSheet.flatten(node.props.style)?.paddingBottom === undefined) node = node.parent;
  return StyleSheet.flatten(node!.props.style).paddingBottom;
}
const title = () => screen.getByRole('header').props.accessibilityLabel;
const button = (name: string) => screen.getByRole('button', { name });
const tap = (name: string) => fireEvent.press(button(name));
const picked = (name: string) => button(name).props.accessibilityState.selected;
const waiting = () => button('Show my sizes').props.accessibilityState.disabled;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  setTextSize(1);
  forgetField();
});
afterEach(() => {
  jest.useRealTimers();
  resetWindow();
});

describe('a size she wears', () => {
  test('asks at the first shop she picked; the others are one tap away', async () => {
    await open(['edikted', 'alo']);
    expect(title()).toBe('What do you wear at Edikted?');
    expect(screen.getByText('One size here gives us your size everywhere else.')).toBeTruthy();
    await tap('Alo Yoga');
    expect([title(), picked('Alo Yoga')]).toEqual(['What do you wear at Alo Yoga?', true]);
  });

  test('one shop: there’s nothing to switch to', async () => {
    await open(['edikted']);
    expect(screen.queryByRole('button', { name: 'Edikted' })).toBeNull();
  });

  test('nothing is saved until Show my sizes, then both at once', async () => {
    await open(['edikted', 'alo']);
    await tap('M, tops');
    await tap('S, bottoms');
    expect([picked('M, tops'), picked('S, tops'), picked('S, bottoms')]).toEqual([true, false, true]);
    expect(onDone).not.toHaveBeenCalled();
    await tap('Show my sizes');
    expect(onDone.mock.calls).toEqual([
      [
        {
          ...NEW,
          worn: [
            { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' },
            { shop: 'edikted', kind: 'bottoms', size: 'S', fit: 'right' },
          ],
        },
      ],
    ]);
  });

  test('before any size it’s announced as unavailable, and does nothing; the picked size again takes it back', async () => {
    await open(['edikted']);
    expect(waiting()).toBe(true);
    await tap('Show my sizes');
    await tap('M, tops');
    expect(waiting()).toBe(false);
    await tap('M, tops');
    expect([picked('M, tops'), waiting()]).toEqual([false, true]);
    await tap('Show my sizes');
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('her measurements instead', () => {
  test('a bust is enough, and is all that’s saved', async () => {
    await open(['edikted']);
    await tap('Use my measurements instead');
    expect(title()).toBe('What are your measurements?');
    expect(screen.getByText('One is enough to start. They stay on this phone.')).toBeTruthy();
    for (const name of ['Bust', 'Waist', 'Hips']) expect(screen.getByLabelText(`${name}, inches`)).toBeTruthy();
    await type('Bust, inches', '34.5');
    // Pressed while she's still in the field.
    await tap('Show my sizes');
    expect(onDone.mock.calls).toEqual([[{ ...NEW, overrides: { chestCm: 34.5 * 2.54 } }]]);
  });

  test('a number out of range says so, and isn’t saved', async () => {
    await open(['edikted']);
    await tap('M, tops');
    await tap('Use my measurements instead');
    await type('Waist, inches', '300');
    await tap('Show my sizes');
    expect(screen.getByRole('alert')).toHaveTextContent(/^Waist should be/);
    expect(onDone).not.toHaveBeenCalled();
  });

  test('Show my sizes refused: she’s taken to the wrong field, with the pad still up, and nothing is saved', async () => {
    const focus = (TextInput.prototype as unknown as { focus: jest.Mock }).focus;
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await open(['edikted']);
    await tap('Use my measurements instead');
    await type('Waist, inches', '300');
    await type('Bust, inches', '34.5');
    focus.mockClear();
    dismiss.mockClear();
    await tap('Show my sizes');
    expect(focus.mock.contexts.map((box: { props: { accessibilityLabel: string } }) => box.props.accessibilityLabel)).toEqual(['Waist, inches']);
    expect(dismiss).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    dismiss.mockRestore();
  });

  test('a size she picked first is an estimate there, and both count', async () => {
    await open(['edikted']);
    await tap('M, tops');
    await tap('Use my measurements instead');
    expect(screen.getByLabelText('Bust, inches, estimated 35').props.value).toBe('');
    await type('Waist, inches', '28');
    await leave();
    await tap('Use a size I wear instead');
    expect([title(), picked('M, tops')]).toEqual(['What do you wear at Edikted?', true]);
    await tap('Show my sizes');
    expect(onDone.mock.calls).toEqual([
      [{ ...NEW, worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }], overrides: { waistCm: 28 * 2.54 } }],
    ]);
  });

  test('no shop of hers: it starts there, with no size to go back to', async () => {
    await open([]);
    expect(title()).toBe('What are your measurements?');
    expect(screen.queryByRole('button', { name: 'Use a size I wear instead' })).toBeNull();
    await tap('Use height and weight');
    expect(onHeight).toHaveBeenCalledTimes(1);
  });

  test('a height and other units given on that page: what she typed here stays', async () => {
    await open([]);
    await type('Bust, inches', '34.5');
    await wait(700);
    await change({ record: { ...NEW, heightCm: 165 }, units: 'metric' });
    expect([title(), text('Bust, centimetres')]).toEqual(['What are your measurements?', '87.6']);
    await tap('Show my sizes');
    expect(onDone.mock.calls).toEqual([[{ ...NEW, heightCm: 165, overrides: { chestCm: 34.5 * 2.54 } }]]);
  });
});

test('the button and the way to the other question stay under what scrolls', async () => {
  await open(['edikted']);
  const scrolled = () => within(screen.getByTestId('first-size-scroll'));
  for (const name of ['Show my sizes', 'Use my measurements instead']) {
    expect(button(name)).toBeTruthy();
    expect(scrolled().queryByRole('button', { name })).toBeNull();
  }
  await tap('Use my measurements instead');
  for (const name of ['Show my sizes', 'Use a size I wear instead']) expect(scrolled().queryByRole('button', { name })).toBeNull();
  // The other way in stays beside the unit switch.
  expect(scrolled().getByRole('button', { name: 'Use height and weight' })).toBeTruthy();
  await tap('Use height and weight');
  expect(onHeight).toHaveBeenCalledTimes(1);
});

test('the foot clears the home indicator, or the tab bar when that’s showing', async () => {
  await open(['edikted']);
  expect(under()).toBe(46);
  await screen.unmount();
  await render(<Tab shops={['edikted']} overTabs />);
  expect(under()).toBe(TAB_BAR);
});

test('the title keeps to two lines, a little smaller if it must; large text is never cut', async () => {
  await open(['edikted']);
  expect(screen.getByRole('header').props).toMatchObject({ numberOfLines: 2, adjustsFontSizeToFit: true, minimumFontScale: 0.9 });
  await screen.unmount();
  // Only a little larger: two lines would already cut a long one.
  setTextSize(1.2);
  await open(['edikted']);
  const { numberOfLines, adjustsFontSizeToFit, minimumFontScale } = screen.getByRole('header').props;
  expect([numberOfLines, adjustsFontSizeToFit, minimumFontScale]).toEqual([undefined, undefined, undefined]);
});

test('the link under the button is centred, wrapped words too', async () => {
  await open(['edikted']);
  expect(StyleSheet.flatten(button('Use my measurements instead').props.style).alignSelf).toBe('center');
  expect(StyleSheet.flatten(screen.getByText('Use my measurements instead').props.style).textAlign).toBe('center');
});

test('with large text the two groups keep three sizes to a row', async () => {
  setTextSize(2);
  await open(['edikted']);
  expect(screen.getAllByTestId('size-row').length).toBeGreaterThan(2);
  expect(StyleSheet.flatten(button('M, tops').props.style).minHeight).toBeGreaterThanOrEqual(44);
});
