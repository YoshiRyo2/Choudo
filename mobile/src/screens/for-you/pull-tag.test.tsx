import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView, State, type LegacyPanGesture as PanGesture } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import * as Reanimated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { resetWindow, setTextSize } from '@/tests/window';

import { REST, TORN } from './pull';
import { PullTag, type PullTagHandle, type PullTagProps } from './pull-tag';

/** Reduce Motion, as the system reports it (Reanimated's test mode says off). */
let mockReduced = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduced };
});

beforeEach(() => {
  mockReduced = false;
  top = 0;
  setTextSize(1); // 393 wide: the string is fixed at 327, 0
  jest.useFakeTimers();
});
afterEach(async () => {
  // Let a tag still swinging stop, or Reanimated waits on a frame from this test's clock.
  await wait(20);
  await cleanup();
  jest.advanceTimersByTime(100);
  jest.useRealTimers();
  resetWindow();
});

const onSnap = jest.fn();
const handle = createRef<PullTagHandle>();
let top = 0;
const element = (more: Partial<PullTagProps> = {}) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top, left: 0, right: 0, bottom: 34 } }}>
    <GestureHandlerRootView>
      <PullTag ref={handle} size="M" saved={false} active onSnap={onSnap} {...more} />
    </GestureHandlerRootView>
  </SafeAreaProvider>
);
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
async function show(more: Partial<PullTagProps> = {}) {
  onSnap.mockClear();
  await render(element(more));
}

type Drawn = { transform: Record<string, string | number>[] };
/** Reanimated's test helper (typed from its web stub, so cast). */
const drawn = (id: string) => (Reanimated.getAnimatedStyle as unknown as (c: unknown) => Drawn)(screen.getByTestId(id)).transform;
const lean = () => parseFloat(String(drawn('tag-swing').find((t) => 'rotate' in t)!.rotate));
/** The string, drawn 100 pt long and scaled. */
const string = () => Number(drawn('tag-string').find((t) => 'scaleY' in t)!.scaleY) * 100;

const X = 327;
/** Hold the tag by its middle, 40 pt under the string's end, go to each place, and let go there (jest-utils ends every gesture). */
const pull = (...to: [number, number][]) =>
  act(async () => {
    fireGestureHandler<PanGesture>(getByGestureTestId('tag-pan'), [
      { state: State.BEGAN, absoluteX: X, absoluteY: REST + 40 },
      { state: State.ACTIVE, absoluteX: X, absoluteY: REST + 40 },
      ...to.map(([x, y]) => ({ state: State.ACTIVE, absoluteX: x, absoluteY: y })),
    ]);
    // What the gesture tells the JS side arrives after it.
    jest.advanceTimersByTime(0);
  });

test('it comes down when its piece does: the string unrolls, and the tag swings to rest', async () => {
  await show({ active: false });
  await wait(1000);
  expect(string()).toBe(0);
  await screen.rerender(element());
  await wait(200);
  expect(string()).toBeGreaterThan(0);
  expect(lean()).not.toBe(0);
  await wait(9000);
  expect(string()).toBeCloseTo(REST);
  expect(lean()).toBeCloseTo(0);
});

test('away and back (a sheet, another app): it hangs where it was', async () => {
  await show();
  await wait(9000);
  await screen.rerender(element({ active: false }));
  await screen.rerender(element());
  await wait(50);
  expect(string()).toBeCloseTo(REST);
});

test('nothing moves once she’s gone elsewhere', async () => {
  await show();
  await wait(200);
  await screen.rerender(element({ active: false }));
  const before = [string(), lean()];
  await wait(3000);
  expect([string(), lean()]).toEqual(before);
});

test('pulled until the string snaps: it says so once, however far she goes on', async () => {
  await show();
  await wait(9000);
  await pull([X, 200], [X, 230], [X, 300], [X, 400]);
  expect(onSnap).toHaveBeenCalledTimes(1);
});

test('it says where the tag was: its middle, and how it leaned', async () => {
  await show();
  await wait(9000);
  await pull([X - 200, 200]);
  const [[{ x, y, lean: leaned }]] = onSnap.mock.calls as [[{ x: number; y: number; lean: number }]];
  expect(leaned).toBeCloseTo(45);
  // Out along the string, past its end to the middle of the tag.
  expect(x).toBeLessThan(X - 140);
  expect(y).toBeCloseTo(X - x);
});

test('a shorter pull: it follows her finger, and let go, it swings back', async () => {
  await show();
  await wait(9000);
  await pull([X - 60, 180]);
  expect(string()).toBeGreaterThan(REST);
  expect(lean()).toBeGreaterThan(10);
  await wait(9000);
  expect(onSnap).not.toHaveBeenCalled();
  expect(string()).toBeCloseTo(REST);
  expect(lean()).toBeCloseTo(0);
});

test('saved: the torn string is all that hangs there; un-saved, the tag is back', async () => {
  await show();
  await wait(9000);
  await screen.rerender(element({ saved: true }));
  expect(screen.queryByLabelText('M, for you')).toBeNull();
  await wait(9000);
  expect(string()).toBeCloseTo(TORN);
  expect(() => getByGestureTestId('tag-pan')).toThrow();

  await screen.rerender(element());
  expect(screen.getByLabelText('M, for you')).toBeTruthy();
  await wait(9000);
  expect(string()).toBeCloseTo(REST);
});

test('a piece saved before: the torn string from the start', async () => {
  await show({ saved: true });
  await wait(100);
  expect(string()).toBeCloseTo(TORN);
});

test('a drag on the photo swings it', async () => {
  await show();
  await wait(9000);
  await act(async () => handle.current!.nudge(-20));
  await wait(100);
  expect(lean()).toBeLessThan(0);
});

test('a size we don’t know yet: its back, which VoiceOver passes over', async () => {
  await show({ size: null });
  expect(screen.getByTestId('tag-letter', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByLabelText(/for you/)).toBeNull();
});

test('VoiceOver reads "M, for you", and offers no drag', async () => {
  await show();
  expect(screen.getByLabelText('M, for you').props.accessibilityActions).toBeUndefined();
});

describe('with Reduce Motion', () => {
  beforeEach(() => {
    mockReduced = true;
  });

  test('it simply hangs there, and nothing swings it', async () => {
    await show();
    expect(string()).toBe(REST);
    await act(async () => handle.current!.nudge(-50));
    await wait(200);
    expect(lean()).toBe(0);
  });

  test('a pull still saves; let go short of it, it’s back at once', async () => {
    await show();
    await pull([X - 60, 180]);
    expect([string(), lean()]).toEqual([REST, 0]);
    await pull([X, 300]);
    expect(onSnap).toHaveBeenCalledTimes(1);
    await screen.rerender(element({ saved: true }));
    expect([string(), lean()]).toEqual([TORN, 0]);
  });
});

test('the string is red, 2 pt wide, 66 pt from the right', async () => {
  await show();
  expect(StyleSheet.flatten(screen.getByTestId('tag-string').props.style)).toMatchObject({ width: 2, backgroundColor: '#ff4326' });
});

test('it hangs below the status bar, and no lower than the photo: the tag stays off the plate', async () => {
  top = 59;
  await show();
  await wait(9000);
  expect(string()).toBeCloseTo(59 + REST);
  // Large text leaves the photo 160 pt.
  await fireEvent(screen.getByTestId('tag-room'), 'layout', { nativeEvent: { layout: { width: 393, height: 160 } } });
  await wait(20);
  const tagBelowHole = (86 * 650) / 480 * (1 - 71 / 650);
  expect(string() + tagBelowHole).toBeLessThan(160);
});
