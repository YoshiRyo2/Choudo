import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { BrandKey } from '@choudo/core/domain/links';
import { shopBody } from '@choudo/core/domain/sizes';
import * as myShops from '@choudo/core/ui-logic/screens/myShops';
import { StyleSheet } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/theme';

import { Shops, type ShopsProps } from '.';

let mockReduced = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduced };
});

const HERS = shopBody({ bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] });

const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, bottom: 34, left: 0, right: 0 } };

const page = (props: Partial<ShopsProps>, heard: { onToggle: () => void; onPress: () => void; onSkip: () => void }) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <Shops
      title="Where do you shop?"
      lead="Pick a couple you buy from most."
      shops={[]}
      body={null}
      kind="top"
      onToggle={heard.onToggle}
      action={{ title: 'Continue with 1 shop', onPress: heard.onPress }}
      {...props}
    />
  </SafeAreaProvider>
);
const draw = async (props: Partial<ShopsProps> = {}) => {
  const heard = { onToggle: jest.fn(), onPress: jest.fn(), onSkip: jest.fn() };
  await render(page(props, heard));
  return { ...heard, again: (next: Partial<ShopsProps>) => screen.rerender(page(next, heard)) };
};
/** Reanimated's test helper (typed from its web stub, so cast). */
const drawn = (el: unknown) =>
  (Reanimated.getAnimatedStyle as unknown as (c: unknown) => { transform: { rotate: string }[] })(el);
/** How far a shop's block is tipped, in degrees: the view around its button turns. */
const tilt = (shop: string) => parseFloat(drawn(screen.getByTestId(`shop-${shop}`).parent).transform[0].rotate);
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => act(() => fireEvent.press(button(name)));

afterEach(() => {
  jest.useRealTimers();
  mockReduced = false;
  jest.restoreAllMocks();
});

test('every shop is a button by its name, A to Z; the picked ones say so', async () => {
  await draw({ shops: ['alo'] });
  const names = ['Alo Yoga', 'Edikted', 'Meshki', 'Oh Polly', 'Princess Polly', 'White Fox'];
  expect(screen.getAllByRole('button').slice(0, 6).map((b) => b.props.accessibilityLabel)).toEqual(names);
  expect(button('Alo Yoga').props.accessibilityState).toMatchObject({ selected: true });
  expect(button('Edikted').props.accessibilityState).toMatchObject({ selected: false });
});

test('with sizes, hers is said after the name', async () => {
  await draw({ body: HERS });
  expect(button('Alo Yoga, S')).toBeTruthy();
  expect(button('Princess Polly, US 4')).toBeTruthy();
});

test('a tap picks or takes away', async () => {
  const { onToggle } = await draw({ shops: ['alo'] });
  await press('Edikted');
  await press('Alo Yoga');
  expect(onToggle.mock.calls).toEqual([['edikted'], ['alo']]);
});

test('a picked shop is dark on a peach block', async () => {
  await draw({ shops: ['alo'] });
  expect(StyleSheet.flatten(screen.getByTestId('shop-alo').props.style).backgroundColor).toBe(colors.brand);
  expect(StyleSheet.flatten(screen.getByText('Alo Yoga').props.style).color).toBe(colors.dark);
});

describe('the tilt', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

  test('a shop tips onto its block when picked, and levels when taken away', async () => {
    const { again } = await draw();
    expect(tilt('alo')).toBe(0);
    await again({ shops: ['alo', 'edikted'] });
    // Not in one jump.
    expect(tilt('alo')).toBe(0);
    await wait(400);
    expect([tilt('alo'), tilt('edikted')]).toEqual([-2, 1.6]);
    await again({ shops: ['edikted'] });
    await wait(400);
    expect(tilt('alo')).toBeCloseTo(0);
  });

  test('already picked as the page opens, it is simply tilted', async () => {
    await draw({ shops: ['alo'] });
    expect(tilt('alo')).toBe(-2);
    await wait(100);
    expect(tilt('alo')).toBe(-2);
  });

  test('with Reduce Motion it stays level', async () => {
    mockReduced = true;
    const { again } = await draw({ shops: ['alo'] });
    expect(tilt('alo')).toBe(0);
    await again({ shops: ['alo', 'edikted'] });
    await wait(400);
    expect([tilt('alo'), tilt('edikted')]).toEqual([0, 0]);
  });
});

test('an action that can’t act yet looks it, says so and does nothing', async () => {
  const onPress = jest.fn();
  await draw({ action: { title: 'Pick at least one', disabled: true, onPress } });
  expect(button('Pick at least one').props.accessibilityState).toMatchObject({ disabled: true });
  await press('Pick at least one');
  expect(onPress).not.toHaveBeenCalled();
});

test('the action and the way past it', async () => {
  const onSkip = jest.fn();
  const { onPress } = await draw({ shops: ['alo'], skip: { title: 'I don’t shop at any of these', onPress: onSkip } });
  await press('Continue with 1 shop');
  expect(onPress).toHaveBeenCalledTimes(1);
  await press('I don’t shop at any of these');
  expect(onSkip).toHaveBeenCalledTimes(1);
});

describe('searching', () => {
  test('six shops need no search', async () => {
    await draw();
    expect(screen.queryByLabelText('Find a shop')).toBeNull();
  });

  const twelve = () => {
    const all = Array.from({ length: 12 }, (_, i) => ({ shop: `shop${i}` as BrandKey, name: `Shop ${String.fromCharCode(65 + i)}`, size: null }));
    jest
      .spyOn(myShops, 'listShops')
      .mockImplementation((query) => all.filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase())));
  };

  test('a picked shop keeps its lean when a search moves it up the list', async () => {
    jest.useFakeTimers();
    twelve();
    await draw({ shops: ['shop1' as BrandKey] });
    expect(tilt('shop1')).toBe(1.6);
    await fireEvent.changeText(screen.getByLabelText('Find a shop'), 'shop b');
    await act(() => jest.advanceTimersByTime(400));
    expect(tilt('shop1')).toBe(1.6);
  });

  test('from twelve on: typing filters, and a shop we don’t have is said so', async () => {
    twelve();
    await draw();
    expect(button('Shop A')).toBeTruthy();
    const search = screen.getByLabelText('Find a shop');
    await fireEvent.changeText(search, 'shop c');
    expect(button('Shop C')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Shop A' })).toBeNull();
    await fireEvent.changeText(search, 'zara');
    expect(screen.getByText('We don’t have that shop yet.')).toBeTruthy();
    expect(screen.getByLabelText('Find a shop')).toBeTruthy();
  });
});
