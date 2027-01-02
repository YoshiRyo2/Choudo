import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import type { Rect } from '@/components/wall';
import { fakeProduct } from '@/tests/fixtures/brand-products';
import { resetWindow } from '@/tests/window';

import { GROW_MS, GrowingPhoto, WAIT_MS } from './growing-photo';

const FROM: Rect = { x: 197, y: 300, width: 193, height: 240 };
const TO: Rect = { x: 0, y: 0, width: 390, height: 560 };
const product = fakeProduct(1, { photos: ['https://cdn.shopify.com/a.jpg', 'https://cdn.shopify.com/b.jpg'] });

const onDone = jest.fn();
const element = (more: { to?: Rect | null; shown?: boolean; from?: Rect } = {}) => (
  <GrowingPhoto product={product} from={FROM} to={TO} shown={false} onDone={onDone} {...more} />
);
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const photo = () => screen.getByTestId('growing-photo', { includeHiddenElements: true });
/** Where it is, in the window. Reanimated's test helper (typed from its web stub, so cast). */
function place(): Rect {
  const { left, top, width, height } = (Reanimated.getAnimatedStyle as unknown as (c: unknown) => Record<string, number>)(photo());
  return { x: left!, y: top!, width: width!, height: height! };
}

beforeEach(() => {
  onDone.mockClear();
  Dimensions.set({ window: { width: 390, height: 844, scale: 3, fontScale: 1 } });
  jest.useFakeTimers();
});
afterEach(async () => {
  await cleanup();
  jest.useRealTimers();
  resetWindow();
});

test('grows from the tile to the feed’s photo in 320 ms', async () => {
  expect([GROW_MS, WAIT_MS]).toEqual([320, 1000]);
  await render(element({ shown: true }));
  expect(place()).toEqual(FROM);
  await wait(100);
  const { x, y, width, height } = place();
  expect(x).toBeGreaterThan(0);
  expect(x).toBeLessThan(FROM.x);
  expect(y).toBeLessThan(FROM.y);
  expect(width).toBeGreaterThan(FROM.width);
  expect(height).toBeGreaterThan(FROM.height);
  await wait(180);
  expect(onDone).not.toHaveBeenCalled();
  await wait(80);
  expect(place()).toEqual(TO);
  expect(onDone).toHaveBeenCalled();
});

test('waits where the tile was until it knows where to go', async () => {
  await render(element({ to: null, shown: true }));
  await wait(500);
  expect(place()).toEqual(FROM);
  expect(onDone).not.toHaveBeenCalled();
  await screen.rerender(element({ shown: true }));
  await wait(100);
  expect(place().width).toBeGreaterThan(FROM.width);
  await wait(260);
  expect(onDone).toHaveBeenCalled();
});

test('never told where to go: done after a second', async () => {
  await render(element({ to: null, shown: true }));
  await wait(WAIT_MS - 1);
  expect(onDone).not.toHaveBeenCalled();
  await wait(1);
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('grown, it stays until the feed’s own photo shows', async () => {
  await render(element());
  await wait(700);
  expect(place()).toEqual(TO);
  expect(onDone).not.toHaveBeenCalled();
  await screen.rerender(element({ shown: true }));
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('but never longer than a second more', async () => {
  await render(element());
  await wait(GROW_MS);
  await wait(WAIT_MS - 1);
  expect(onDone).not.toHaveBeenCalled();
  await wait(1);
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('the tile’s own photo: the same address, kept in memory, and the same crop; the next one if it fails', async () => {
  const image = () => screen.getByLabelText('Edikted Lace Top 1', { includeHiddenElements: true }).props;
  await render(element());
  expect(image()).toMatchObject({ source: [{ uri: 'https://cdn.shopify.com/a.jpg?width=500' }], contentFit: 'cover', contentPosition: { top: '12%', left: '50%' }, cachePolicy: 'memory-disk' });
  await act(() => fireEvent(screen.getByLabelText('Edikted Lace Top 1', { includeHiddenElements: true }), 'error', { nativeEvent: { error: 'nope' } }));
  expect(image().source).toEqual([{ uri: 'https://cdn.shopify.com/b.jpg?width=500' }]);
  await cleanup();
  await render(element({ from: { x: 0, y: 100, width: 390, height: 437 } }));
  expect(image().source).toEqual([{ uri: 'https://cdn.shopify.com/a.jpg?width=900' }]);
});

test('takes no touches, and VoiceOver never sees it', async () => {
  await render(element());
  expect(screen.queryByLabelText('Edikted Lace Top 1')).toBeNull();
  const over = screen.getByTestId('growing', { includeHiddenElements: true });
  expect(over.props).toMatchObject({ pointerEvents: 'none', accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
  expect(StyleSheet.flatten(photo().props.style)).toMatchObject({ position: 'absolute', overflow: 'hidden' });
});
