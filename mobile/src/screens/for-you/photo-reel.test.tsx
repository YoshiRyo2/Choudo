import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView, State, type LegacyPanGesture as PanGesture, type LegacyTapGesture as TapGesture } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import * as Reanimated from 'react-native-reanimated';

import { fakeProduct } from '@/tests/fixtures/brand-products';
import { colors } from '@/theme';

import { PhotoReel, type PhotoReelProps } from './photo-reel';

/** Reduce Motion, as the system reports it (Reanimated's test mode says off). */
let mockReduced = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduced };
});

beforeEach(() => {
  mockReduced = false;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

const product = fakeProduct(1, { photos: ['a', 'b', 'c'].map((n) => `https://cdn.shopify.com/${n}.jpg`) });

const calls = { onPhoto: jest.fn(), onDoubleTap: jest.fn(), onNudge: jest.fn(), onShown: jest.fn() };
const element = (more: Partial<PhotoReelProps> = {}) => (
  <GestureHandlerRootView>
    <PhotoReel product={product} active near {...calls} {...more} />
  </GestureHandlerRootView>
);
async function load(...photos: number[]) {
  for (const n of photos) await fireEvent(screen.getByTestId(`reel-photo-${n}`), 'load', { nativeEvent: { source: {} } });
}
const fail = (n: number) => fireEvent(screen.getByTestId(`reel-photo-${n}`), 'error', { nativeEvent: { error: 'offline' } });
/** In steps, each of them drawn: a cut sets the next one going. */
async function wait(ms: number) {
  for (let left = ms; left > 0 || ms === 0; left -= 300) {
    await act(async () => jest.advanceTimersByTime(Math.min(300, left)));
    if (ms === 0) return;
  }
}
/** Long enough for both rounds, and then some. */
const LONG = 15_000;

async function show(more: Partial<PhotoReelProps> = {}, loaded: number[] = [0, 1, 2]) {
  Object.values(calls).forEach((call) => call.mockClear());
  await render(element(more));
  await load(...loaded);
}

type Drawn = { opacity: number; transform: { scale: number }[] };
/** Reanimated's test helper (typed from its web stub, so cast). */
const drawn = (n: number) => (Reanimated.getAnimatedStyle as unknown as (c: unknown) => Drawn)(screen.getByTestId(`reel-frame-${n}`));
/** The photo on show, from 1; null when it's all plum. */
function shown(): number | null {
  const opaque = [0, 1, 2].filter((n) => {
    const frame = screen.queryByTestId(`reel-frame-${n}`);
    return frame && (StyleSheet.flatten(frame.props.style) as { opacity: number }).opacity === 1;
  });
  expect(opaque.length).toBeLessThan(2);
  return opaque.length === 0 ? null : opaque[0]! + 1;
}

const drag = (dx: number) =>
  act(async () =>
    fireGestureHandler<PanGesture>(getByGestureTestId('reel-pan'), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: dx / 2 },
      { state: State.ACTIVE, translationX: dx },
      { state: State.END, translationX: dx },
    ]),
  );
const tap = () =>
  act(async () => fireGestureHandler<TapGesture>(getByGestureTestId('reel-tap'), [{ state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END }]));
const reel = () => screen.getByRole('adjustable');

describe('cutting', () => {
  test('photo 2 after 2100 ms, 3 after 1500 more, and after two rounds it rests on photo 1', async () => {
    await show({ active: false });
    await wait(LONG);
    // Reanimated keeps one of its own under Jest.
    const idle = jest.getTimerCount();
    await screen.rerender(element());
    expect(shown()).toBe(1);
    await wait(2099);
    expect(shown()).toBe(1);
    await wait(1);
    expect(shown()).toBe(2);
    await wait(1499);
    expect(shown()).toBe(2);
    await wait(1);
    expect(shown()).toBe(3);
    for (const next of [1, 2, 3, 1]) {
      await wait(1500);
      expect(shown()).toBe(next);
    }
    await wait(LONG);
    expect(shown()).toBe(1);
    expect(jest.getTimerCount()).toBe(idle);
  });

  test('says which photo shows', async () => {
    await show();
    await wait(2100);
    expect(calls.onPhoto).toHaveBeenLastCalledWith(1);
  });

  test('a photo grows a little while it shows, never past 1.055', async () => {
    await show();
    await wait(1000);
    const [{ scale }] = drawn(0).transform as [{ scale: number }];
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeLessThan(1.055);
    await wait(1100);
    await wait(1500);
    expect(drawn(2).transform[0]!.scale).toBeLessThanOrEqual(1.055);
    await wait(LONG);
    expect(drawn(0).transform[0]!.scale).toBe(1);
  });

  test('not on show: nothing moves', async () => {
    await show({ active: false });
    await wait(LONG);
    expect(shown()).toBe(1);
    expect(drawn(0).transform[0]!.scale).toBe(1);
  });

  test('with Reduce Motion: nothing moves, a tap neither', async () => {
    mockReduced = true;
    await show();
    await tap();
    await wait(LONG);
    expect(shown()).toBe(1);
    expect(drawn(0).transform[0]!.scale).toBe(1);
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  });

  test('away and back: still on the photo she left, then a fresh two rounds from it', async () => {
    await show();
    await wait(2100);
    await screen.rerender(element({ active: false }));
    await wait(LONG);
    expect(shown()).toBe(2);
    await screen.rerender(element());
    await wait(2099);
    expect(shown()).toBe(2);
    await wait(1);
    expect(shown()).toBe(3);
    for (const next of [1, 2, 3, 1, 2]) {
      await wait(1500);
      expect(shown()).toBe(next);
    }
    await wait(LONG);
    expect(shown()).toBe(2);
  });
});

describe('by hand', () => {
  test('away and back: a photo she picked, or paused on, is still there', async () => {
    const awayAndBack = async () => {
      await screen.rerender(element({ active: false }));
      await wait(LONG);
      await screen.rerender(element());
      await wait(LONG);
    };
    await show();
    await drag(-60);
    await awayAndBack();
    expect(shown()).toBe(2);
    await tap();
    await wait(300);
    await tap();
    await wait(300);
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    await awayAndBack();
    expect(shown()).toBe(2);
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  test('a drag left shows the next photo, right the one before, and it goes round', async () => {
    await show();
    await drag(-34);
    expect(shown()).toBe(2);
    await drag(34);
    expect(shown()).toBe(1);
    await drag(34);
    expect(shown()).toBe(3);
    await drag(-200);
    expect(shown()).toBe(1);
  });

  test('a shorter drag changes nothing', async () => {
    await show();
    await drag(-33);
    expect(shown()).toBe(1);
  });

  test('a drag ends the cutting', async () => {
    await show();
    await drag(-40);
    await wait(LONG);
    expect(shown()).toBe(2);
  });

  test('tells the tag how far she moved each time', async () => {
    await show();
    await act(async () =>
      fireGestureHandler<PanGesture>(getByGestureTestId('reel-pan'), [
        { state: State.BEGAN, translationX: 0 },
        { state: State.ACTIVE, translationX: -12 },
        { state: State.ACTIVE, translationX: -20 },
        { state: State.ACTIVE, translationX: -14 },
        { state: State.END, translationX: -14 },
      ]),
    );
    expect(calls.onNudge.mock.calls).toEqual([[-20], [6]]);
  });

  test('waits for 12 pt sideways, and leaves 10 pt up or down to the list', async () => {
    await show();
    const pan = getByGestureTestId('reel-pan') as unknown as { config: Record<string, unknown> };
    expect(pan.config).toMatchObject({ activeOffsetXStart: -12, activeOffsetXEnd: 12, failOffsetYStart: -10, failOffsetYEnd: 10 });
  });
});

describe('a tap', () => {
  test('pauses, growth and all, and shows Play, which starts again', async () => {
    await show();
    await wait(1000);
    await tap();
    await wait(300);
    const held = drawn(0).transform[0]!.scale;
    await wait(LONG);
    expect(shown()).toBe(1);
    expect(held).toBeGreaterThan(1);
    expect(drawn(0).transform[0]!.scale).toBe(held);

    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    await wait(2100);
    expect(shown()).toBe(2);
  });

  test('once it rests, plays it again', async () => {
    await show();
    await wait(LONG);
    await tap();
    await wait(300 + 2100);
    expect(shown()).toBe(2);
  });

  test('two within 300 ms save, and don’t pause', async () => {
    await show();
    await tap();
    await wait(290);
    expect(calls.onDoubleTap).not.toHaveBeenCalled();
    await tap();
    expect(calls.onDoubleTap).toHaveBeenCalledTimes(1);
    await wait(600);
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  });

  test('with one photo there is nothing to pause', async () => {
    await show({ product: fakeProduct(1) }, [0]);
    await tap();
    await wait(300);
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    expect(drawn(0).transform[0]!.scale).toBe(1);
  });
});

describe('photos that don’t load', () => {
  test('one still loading is skipped, and joins in once it has loaded', async () => {
    await show({}, [0, 2]);
    await wait(2100);
    expect(shown()).toBe(3);
    await wait(1500);
    expect(shown()).toBe(1);
    await load(1);
    await wait(1500);
    expect(shown()).toBe(2);
  });

  test('a cut waits for a photo to go to', async () => {
    await show({}, [0]);
    await wait(5000);
    expect(shown()).toBe(1);
    await load(1);
    await wait(0);
    expect(shown()).toBe(2);
  });

  test('the first one gets its full time from when it shows', async () => {
    await show({}, [1, 2]);
    expect(shown()).toBeNull();
    await wait(2000);
    await load(0);
    await wait(2000);
    expect(shown()).toBe(1);
  });

  test('one that failed never shows: the next takes its place', async () => {
    await show({}, [1, 2]);
    await fail(0);
    expect(shown()).toBe(2);
    for (let i = 0; i < 8; i++) {
      await wait(2100);
      expect(shown()).not.toBe(1);
    }
    await drag(34);
    expect(shown()).not.toBe(1);
  });

  test('two failing at once: the third takes their place', async () => {
    await show({}, []);
    await act(async () => {
      for (const n of [0, 1]) screen.getByTestId(`reel-photo-${n}`).props.onError({ nativeEvent: { error: 'offline' } });
    });
    await load(2);
    expect(shown()).toBe(3);
  });

  test('with none, the frame is plum, and a tap, a drag and VoiceOver do no harm', async () => {
    await show({}, []);
    await fail(0);
    await fail(1);
    await fail(2);
    await drag(-60);
    await tap();
    await wait(5000);
    expect(shown()).toBeNull();
    expect(StyleSheet.flatten(reel().props.style)).toMatchObject({ backgroundColor: colors.bg });
    await fireEvent(reel(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  });

  test('coming back tries the failed ones again', async () => {
    await show({}, [1, 2]);
    await fail(0);
    await screen.rerender(element({ active: false }));
    expect(screen.queryByTestId('reel-photo-0')).toBeNull();
    await screen.rerender(element());
    expect(screen.getByTestId('reel-photo-0')).toBeTruthy();
  });
});

describe('says when its photo is on screen', () => {
  test('once the first has loaded, not before, nor for another', async () => {
    await show({ active: false }, [1]);
    expect(calls.onShown).not.toHaveBeenCalled();
    await load(0);
    expect(calls.onShown).toHaveBeenCalledTimes(1);
  });

  test('the first failed: once the one in its place shows', async () => {
    await show({ active: false }, []);
    await fail(0);
    expect(calls.onShown).not.toHaveBeenCalled();
    await load(1);
    expect(calls.onShown).toHaveBeenCalledTimes(1);
  });

  test('none to wait for: no photos at all, or all of them failed', async () => {
    await show({ active: false, product: fakeProduct(2, { photos: [] }) }, []);
    expect(calls.onShown).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await show({ active: false }, []);
    await fail(0);
    await fail(1);
    expect(calls.onShown).not.toHaveBeenCalled();
    await fail(2);
    expect(calls.onShown).toHaveBeenCalledTimes(1);
  });

  test('already showing, to someone new who asks', async () => {
    await show({ active: false });
    const onShown = jest.fn();
    await screen.rerender(element({ active: false, onShown }));
    expect(onShown).toHaveBeenCalledTimes(1);
  });
});

describe('a photo growing into it from the wall', () => {
  const arrive = async () => {
    calls.onShown.mockClear();
    const onShown = jest.fn();
    await screen.rerender(element({ active: false, arriving: true, onShown }));
    expect(onShown).toHaveBeenCalled();
  };

  test('puts it back on its first photo, which then has its full time', async () => {
    await show();
    await drag(-60);
    expect(shown()).toBe(2);
    await screen.rerender(element({ active: false }));
    await arrive();
    expect(shown()).toBe(1);
    await screen.rerender(element());
    await wait(2099);
    expect(shown()).toBe(1);
    await wait(1);
    expect(shown()).toBe(2);
  });

  test('at its own size, though she paused it part-grown', async () => {
    await show();
    await wait(1000);
    await tap();
    await wait(300);
    await screen.rerender(element({ active: false }));
    expect(drawn(0).transform[0]!.scale).toBeGreaterThan(1);
    await arrive();
    await wait(50);
    expect(shown()).toBe(1);
    expect(drawn(0).transform[0]!.scale).toBe(1);
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  });

  test('the first that loaded, when photo 1 didn’t', async () => {
    await show({}, [1, 2]);
    await fail(0);
    await drag(-60);
    expect(shown()).toBe(3);
    await arrive();
    expect(shown()).toBe(2);
  });
});

test('asks for its photos, 900 px wide, only when it’s near the one on show', async () => {
  await render(element({ near: false, active: false }));
  expect(screen.queryByTestId('reel-photo-0')).toBeNull();
  await screen.rerender(element({ active: false }));
  const photo = screen.getByTestId('reel-photo-0');
  expect(photo.props.source).toEqual([{ uri: 'https://cdn.shopify.com/a.jpg?width=900' }]);
  expect(photo.props.contentFit).toBe('cover');
  expect(photo.props.contentPosition).toEqual({ top: '12%', left: '50%' });
});

test('VoiceOver: one adjustable element, "Edikted Lace Top 1, photo 1 of 3"; up shows photo 2', async () => {
  await show();
  expect(reel().props.accessibilityLabel).toBe('Edikted Lace Top 1');
  expect(reel().props.accessibilityValue).toEqual({ text: 'photo 1 of 3' });
  await fireEvent(reel(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  expect(shown()).toBe(2);
  expect(reel().props.accessibilityValue).toEqual({ text: 'photo 2 of 3' });
  await fireEvent(reel(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(shown()).toBe(1);
});

test('what’s given is drawn over the photos', async () => {
  await show({ children: <View testID="tag" /> });
  expect(screen.getByTestId('tag')).toBeTruthy();
});
