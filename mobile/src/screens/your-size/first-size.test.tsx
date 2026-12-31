import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import type { BrandKey } from '@choudo/core/domain/links';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { forgetField, leave, text, type, wait } from '@/tests/typing';
import { resetWindow, setTextSize } from '@/tests/window';

import { FirstSize } from './first-size';

jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: jest.fn(() => Promise.resolve()) }));

const NEW: BodyRecord = { bodyType: 'womens' };
const onDone = jest.fn<void, [BodyRecord]>();
const onHeight = jest.fn();
let change: (to: Partial<{ record: BodyRecord; units: UnitSystem }>) => Promise<void>;

function Tab({ shops }: { shops: readonly BrandKey[] }) {
  const [at, setAt] = useState<{ record: BodyRecord; units: UnitSystem }>({ record: NEW, units: 'imperial' });
  change = (to) => act(() => setAt((now) => ({ ...now, ...to })));
  return <FirstSize {...at} shops={shops} onUnitsChange={(units) => setAt((now) => ({ ...now, units }))} onDone={onDone} onHeight={onHeight} />;
}
const open = (shops: readonly BrandKey[]) => render(<Tab shops={shops} />);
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

test('with large text the two groups keep three sizes to a row', async () => {
  setTextSize(2);
  await open(['edikted']);
  expect(screen.getAllByTestId('size-row').length).toBeGreaterThan(2);
  expect(StyleSheet.flatten(button('M, tops').props.style).minHeight).toBeGreaterThanOrEqual(44);
});
