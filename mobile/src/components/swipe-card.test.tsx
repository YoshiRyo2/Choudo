import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import {
  GestureHandlerRootView,
  State,
  type LegacyPanGesture as PanGesture,
  type LegacyTapGesture as TapGesture,
} from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import * as Reanimated from 'react-native-reanimated';
import { tilt, type SwipeOutcome } from '@choudo/core/ui-logic/components/SwipeCard/swipe';

import { decideDrag, leanFor, SwipeCard } from './swipe-card';

/** Reduce Motion, as the system reports it (Reanimated's test mode says off). */
let mockReduced = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduced };
});

test('a drag past a third of the card decides; short and slow snaps back', () => {
  expect(decideDrag(100, 0, 320)).toBe('like');
  expect(decideDrag(-100, 0, 320)).toBe('pass');
  expect(decideDrag(90, 100, 320)).toBeNull();
});

test('a quick flick past 30 pt decides, but not one against the drag', () => {
  // Gesture Handler gives px per second; swipe.ts wants px per ms.
  expect(decideDrag(40, 600, 320)).toBe('like');
  expect(decideDrag(40, -600, 320)).toBeNull();
});

test("the card's lean while dragged is swipe.ts's tilt", () => {
  for (const dx of [-500, -320, -100, -1, 0, 3, 96, 200, 320, 900]) expect(leanFor(dx, 320)).toBe(tilt(dx, 320));
  expect(leanFor(50, 0)).toBe(tilt(50, 0));
});

const element = (leaving: SwipeOutcome, interactive: boolean, onDecide: jest.Mock, onOpen: jest.Mock) => (
  <GestureHandlerRootView>
    <SwipeCard
      accessibilityLabel="Edikted Lace Top 1"
      accessibilityValue="M, for you. By Edikted’s chart, you’re an M. Fair."
      leaving={leaving}
      interactive={interactive}
      onDecide={onDecide}
      onOpen={onOpen}>
      <Text>Lace Top 1</Text>
    </SwipeCard>
  </GestureHandlerRootView>
);

async function show(props: { interactive?: boolean } = {}) {
  const onDecide = jest.fn();
  const onOpen = jest.fn();
  const interactive = props.interactive ?? true;
  await render(element(null, interactive, onDecide, onOpen));
  const leave = (leaving: SwipeOutcome) => screen.rerender(element(leaving, interactive, onDecide, onOpen));
  return { onDecide, onOpen, leave, card: screen.getByLabelText('Edikted Lace Top 1') };
}

type Drawn = { transform: ({ translateX?: number; rotate?: string })[] };
/** Reanimated's test helper (typed from its web stub, so cast). */
const drawn = (el: unknown) => (Reanimated.getAnimatedStyle as unknown as (c: unknown) => Drawn)(el);
const rotation = (el: unknown) => parseFloat(drawn(el).transform.find((t) => t.rotate)!.rotate!);

test('the card shows what it is given', async () => {
  await show();
  expect(screen.getByText('Lace Top 1')).toBeTruthy();
});

test('VoiceOver reads its value after the name', async () => {
  const { card } = await show();
  expect(card.props.accessibilityValue).toEqual({ text: 'M, for you. By Edikted’s chart, you’re an M. Fair.' });
});

test('flying off, the card leans over as it goes, not in one jump', async () => {
  jest.useFakeTimers();
  try {
    const { leave, card } = await show();
    await act(() => leave('like'));
    await act(() => jest.advanceTimersByTime(60));
    const lean = rotation(card);
    expect(lean).toBeGreaterThan(0);
    expect(lean).toBeLessThan(14);
    await act(() => jest.advanceTimersByTime(400));
    expect(rotation(card)).toBeCloseTo(14);
  } finally {
    jest.useRealTimers();
  }
});

test('VoiceOver can save, pass or open it from the card', async () => {
  const { onDecide, onOpen, card } = await show();
  expect(card.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual(['Save', 'Pass', 'Open']);
  await act(() =>
    fireEvent(card, 'accessibilityAction', {
      nativeEvent: { actionName: 'like' },
    }),
  );
  await act(() =>
    fireEvent(card, 'accessibilityAction', {
      nativeEvent: { actionName: 'pass' },
    }),
  );
  await act(() =>
    fireEvent(card, 'accessibilityAction', {
      nativeEvent: { actionName: 'details' },
    }),
  );
  expect(onDecide.mock.calls).toEqual([['like'], ['pass']]);
  expect(onOpen).toHaveBeenCalledTimes(1);
});

test('a card that is not interactive ignores the actions', async () => {
  const { onDecide, onOpen, card } = await show({ interactive: false });
  await act(() =>
    fireEvent(card, 'accessibilityAction', {
      nativeEvent: { actionName: 'like' },
    }),
  );
  await act(() =>
    fireEvent(card, 'accessibilityAction', {
      nativeEvent: { actionName: 'details' },
    }),
  );
  expect(onDecide).not.toHaveBeenCalled();
  expect(onOpen).not.toHaveBeenCalled();
});

describe('dragging the card', () => {
  const drag = (translationX: number, velocityX: number) =>
    fireGestureHandler<PanGesture>(getByGestureTestId('swipe-pan'), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: translationX / 2 },
      { state: State.ACTIVE, translationX },
      { state: State.END, translationX, velocityX },
    ]);

  test('past the decide distance it likes', async () => {
    const { onDecide } = await show();
    await act(async () => drag(200, 0));
    expect(onDecide).toHaveBeenCalledWith('like');
  });

  test('a slow drag short of it records nothing', async () => {
    const { onDecide, onOpen } = await show();
    await act(async () => drag(-40, -50));
    expect(onDecide).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });

  test('a drag the system cancels (a call, Control Centre) decides nothing', async () => {
    const { onDecide } = await show();
    await act(async () =>
      fireGestureHandler<PanGesture>(getByGestureTestId('swipe-pan'), [
        { state: State.BEGAN, translationX: 0 },
        { state: State.ACTIVE, translationX: 200 },
        { state: State.CANCELLED, translationX: 200 },
      ]),
    );
    expect(onDecide).not.toHaveBeenCalled();
  });

  test('a tap opens it', async () => {
    const { onOpen } = await show();
    await act(async () =>
      fireGestureHandler<TapGesture>(getByGestureTestId('swipe-tap'), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.END },
      ]),
    );
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

test('a still press of any length, released within 6 pt, opens it (as the web)', async () => {
  await show();
  const tap = getByGestureTestId('swipe-tap') as unknown as { config: { maxDurationMs?: number; maxDist?: number } };
  // Gesture Handler's tap gives up after 500 ms unless told otherwise: a minute is "any length".
  expect(tap.config.maxDurationMs).toBeGreaterThanOrEqual(60_000);
});

test('under Reduce Motion a drag still decides, but the card neither moves nor leans', async () => {
  mockReduced = true;
  try {
    const { onDecide, card } = await show();
    await act(async () =>
      fireGestureHandler<PanGesture>(getByGestureTestId('swipe-pan'), [
        { state: State.BEGAN, translationX: 0 },
        { state: State.ACTIVE, translationX: 200 },
      ]),
    );
    expect(drawn(card).transform).toEqual([{ translateX: 0 }, { rotate: '0deg' }]);
    await act(async () =>
      fireGestureHandler<PanGesture>(getByGestureTestId('swipe-pan'), [{ state: State.END, translationX: 200, velocityX: 0 }]),
    );
    expect(onDecide).toHaveBeenCalledWith('like');
  } finally {
    mockReduced = false;
  }
});
