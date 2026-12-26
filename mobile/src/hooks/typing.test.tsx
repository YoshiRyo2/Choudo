import { act, renderHook } from '@testing-library/react-native';

import { numberText, PAUSE_MS, useHold, usePause } from './typing';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const touch = {} as never;

test('only digits, a point and a comma are a number', () => {
  expect(numberText('12a,5 .')).toBe('12,5.');
});

test('a pause is 700 ms after the last key', async () => {
  const run = jest.fn();
  const { result } = await renderHook(() => usePause(run, (now) => now()));
  await act(() => result.current.restart());
  await wait(500);
  await act(() => result.current.restart());
  await wait(PAUSE_MS - 1);
  expect(run).not.toHaveBeenCalled();
  await wait(1);
  expect(run).toHaveBeenCalledTimes(1);
});

test('a cancelled pause, or one on a closed screen, never comes', async () => {
  const run = jest.fn();
  const { result, unmount } = await renderHook(() => usePause(run, (now) => now()));
  await act(() => result.current.restart());
  await act(() => result.current.cancel());
  await wait(PAUSE_MS);
  await act(() => result.current.restart());
  await unmount();
  await wait(PAUSE_MS);
  expect(run).not.toHaveBeenCalled();
});

test('with no finger down it runs at once', async () => {
  const run = jest.fn();
  const { result } = await renderHook(() => useHold());
  result.current.whenUp(run);
  expect(run).toHaveBeenCalledTimes(1);
});

test.each(['onTouchEnd', 'onTouchCancel'] as const)('with a finger down it waits for %s, then for the press itself', async (end) => {
  const run = jest.fn();
  const { result } = await renderHook(() => useHold());
  result.current.touch.onTouchStart!(touch);
  result.current.whenUp(run);
  await wait(5000);
  expect(run).not.toHaveBeenCalled();
  result.current.touch[end]!(touch);
  // The button's own press comes with the finger going up: it goes first.
  expect(run).not.toHaveBeenCalled();
  await wait(0);
  expect(run).toHaveBeenCalledTimes(1);
});
