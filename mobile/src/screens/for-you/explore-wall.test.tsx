import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { createRef } from 'react';
import { Dimensions, ScrollView } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { BrandProduct } from '@choudo/core/domain/links';
import { shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import type { WallHandle } from '@/components/wall';
import { useCloset, type Closet } from '@/hooks/use-closet';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { bustBody, fakeProduct } from '@/tests/fixtures/brand-products';
import { resetWindow } from '@/tests/window';

import { ExploreWall, type ExploreWallProps } from './explore-wall';

/** Every time the wall's pieces are worked out. */
const mockBuild = jest.fn();
jest.mock('@choudo/core/ui-logic/state/explore', () => {
  const actual = jest.requireActual('@choudo/core/ui-logic/state/explore');
  return { ...actual, wallPieces: (...args: unknown[]) => (mockBuild(), actual.wallPieces(...args)) };
});

const WIDTH = 390;
const HEIGHT = 844;
const BODY = bustBody(87);
const SHOP = shopBody(BODY);
/** A size up in everything. */
const BIGGER: BodyRecord = { ...bustBody(95), overrides: { chestCm: 95, waistCm: 79, hipsCm: 101 } };
const MENS: BodyRecord = { ...BODY, bodyType: 'mens' };

const tops = (n: number, more: Partial<BrandProduct> = {}) => Array.from({ length: n }, (_, i) => fakeProduct(i + 1, { price: { amount: 60, currency: 'USD' }, title: `Knit Top ${i + 1}`, ...more }));
const dresses = (n: number) => tops(n, { kind: 'dress' }).map((p, i) => ({ ...p, id: `edikted:d${i + 1}`, title: `Slip Dress ${i + 1}` }));
const PIECES = [...tops(40), ...dresses(40)];

let closet: Closet;
const handle = createRef<WallHandle>();
function Shown(more: Partial<ExploreWallProps>) {
  closet = useCloset();
  return (
    <ExploreWall
      ref={handle}
      products={PIECES}
      shop={SHOP}
      record={BODY}
      closet={closet}
      savedCount={closet.liked.length}
      exploreKey={0}
      catalogue="matching"
      onCatalogueChange={jest.fn()}
      onOpenPiece={jest.fn()}
      onOpenCheck={jest.fn()}
      top={101}
      active
      {...more}
    />
  );
}
const element = (more: Partial<ExploreWallProps> = {}) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: WIDTH, height: HEIGHT }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <Shown {...more} />
  </SafeAreaProvider>
);
const settle = () => act(async () => jest.advanceTimersByTime(1000));
async function show(more: Partial<ExploreWallProps> = {}) {
  const view = await render(element(more));
  await settle();
  return view;
}
/** As on the phone: the list is laid out, then scrolled. */
async function scrollTo(y: number) {
  const wall = screen.getByTestId('wall');
  await fireEvent(wall, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: HEIGHT } } });
  await fireEvent(wall, 'contentSizeChange', WIDTH, 20000);
  await fireEvent.scroll(wall, { nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: WIDTH, height: 20000 }, layoutMeasurement: { width: WIDTH, height: HEIGHT } } });
  await settle();
}
const press = (name: string) => act(async () => fireEvent.press(screen.getByRole('button', { name })));
const isOn = (title: string) => screen.queryByRole('button', { name: `Edikted ${title}` }) !== null;
const words = () => within(screen.getByLabelText('Show')).getAllByRole('button');
const tiles = () => within(screen.getByTestId('wall')).getAllByRole('button', { name: /^Edikted / });
const sizes = () => [...new Set(tiles().map((t) => t.props.accessibilityValue.text))];

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  jest.useFakeTimers();
  Dimensions.set({ window: { width: WIDTH, height: HEIGHT, scale: 3, fontScale: 1 } });
});
afterEach(() => {
  jest.useRealTimers();
  resetWindow();
});

describe('the words', () => {
  test('Everything first and chosen, then the ones with enough pieces, fixed above the wall', async () => {
    await show({ products: [...PIECES, fakeProduct(99, { kind: 'bottoms', title: 'Denim Jeans' })] });
    expect(words().map((w) => within(w).getByText(/./).props.children)).toEqual(['Everything', 'Tops', 'Dresses']);
    expect(screen.getByRole('button', { name: 'Everything' })).toBeSelected();
    expect(within(screen.getByTestId('wall')).queryByText('Everything')).toBeNull();
  });

  test('another word shows only its pieces, from the top', async () => {
    await show();
    await scrollTo(5000);
    expect(isOn('Knit Top 1')).toBe(false);
    await press('Dresses');
    await settle();
    expect(screen.getByRole('button', { name: 'Dresses' })).toBeSelected();
    expect(isOn('Slip Dress 1')).toBe(true);
    expect(tiles().every((t) => /Slip Dress/.test(t.props.accessibilityLabel))).toBe(true);
  });

  test('a word that fresh pieces no longer have goes back to Everything', async () => {
    const view = await show();
    await press('Dresses');
    await view.rerender(element({ products: tops(8) }));
    expect(screen.getByRole('button', { name: 'Everything' })).toBeSelected();
    expect(isOn('Knit Top 1')).toBe(true);
    // And stays there when they're back: she didn't choose it again.
    await view.rerender(element());
    await settle();
    expect(screen.getByRole('button', { name: 'Dresses' })).not.toBeSelected();
    expect(screen.getByRole('button', { name: 'Everything' })).toBeSelected();
  });
});

describe('the end', () => {
  test('is said under Everything only', async () => {
    await show({ products: [...tops(6), ...dresses(6)] });
    expect(screen.getByText('That’s everything in your size.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Check a link' })).toBeNull();
    await press('Dresses');
    expect(screen.queryByText('That’s everything in your size.')).toBeNull();
  });

  test('with nothing in her size it says so, Everything is the only word, and Check a link the way on', async () => {
    const onOpenCheck = jest.fn();
    await show({ products: tops(8, { sizesInStock: ['XL'] }), onOpenCheck });
    expect(screen.getByText('Nothing here comes in your size yet.')).toBeTruthy();
    expect(screen.queryByText('That’s everything in your size.')).toBeNull();
    expect(words()).toHaveLength(1);
    await press('Check a link');
    expect(onOpenCheck).toHaveBeenCalledTimes(1);
  });

  test('with everything in her size saved it says that, with the same way on', async () => {
    const onOpenCheck = jest.fn();
    Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify(tops(3).map(({ id }) => ({ garmentId: id, sizeShown: 'M', liked: true, at: '2026-11-01T00:00:00.000Z' }))));
    await show({ products: tops(3), onOpenCheck });
    expect(screen.getByText('That’s everything in your size.')).toBeTruthy();
    expect(screen.queryByText('Nothing here comes in your size yet.')).toBeNull();
    await press('Check a link');
    expect(onOpenCheck).toHaveBeenCalledTimes(1);
  });
});

describe('when it’s built', () => {
  test('a save puts a heart on its photo and moves nothing', async () => {
    await show();
    const before = tiles().map((t) => t.props.accessibilityLabel);
    await act(async () => closet.toggle('edikted:2', 'M'));
    expect(tiles().map((t) => t.props.accessibilityLabel)).toEqual(before);
    expect(screen.getAllByTestId('wall-saved')).toHaveLength(1);
    expect(within(screen.getByRole('button', { name: 'Edikted Knit Top 2' })).getByTestId('wall-saved')).toBeTruthy();
  });

  test('a new size: fresh, from the top, with the new size on every tag and the word kept', async () => {
    const view = await show();
    expect(sizes()).toEqual(['M, for you']);
    await press('Tops');
    await scrollTo(5000);
    expect(isOn('Knit Top 1')).toBe(false);
    await view.rerender(element({ record: BIGGER, shop: shopBody(BIGGER) }));
    await settle();
    expect(isOn('Knit Top 1')).toBe(true);
    expect(sizes()).toHaveLength(1);
    expect(sizes()[0]).toMatch(/^L, for you/);
    expect(screen.getByRole('button', { name: 'Tops' })).toBeSelected();
  });

  test('while she’s elsewhere a new size builds nothing and keeps her place; on show again, it’s fresh', async () => {
    const view = await show();
    await scrollTo(5000);
    const before = tiles().map((t) => t.props.accessibilityLabel);
    mockBuild.mockClear();
    const bigger = { record: BIGGER, shop: shopBody(BIGGER) };
    await view.rerender(element({ active: false }));
    await view.rerender(element({ ...bigger, active: false }));
    await settle();
    expect(mockBuild).not.toHaveBeenCalled();
    expect(tiles().map((t) => t.props.accessibilityLabel)).toEqual(before);
    await view.rerender(element(bigger));
    expect(mockBuild).toHaveBeenCalledTimes(1);
    expect(isOn('Knit Top 1')).toBe(true);
    expect(sizes()).toHaveLength(1);
    expect(sizes()[0]).toMatch(/^L, for you/);
  });

  test('back with nothing changed: as she left it', async () => {
    const view = await show();
    await scrollTo(5000);
    const before = tiles().map((t) => t.props.accessibilityLabel);
    mockBuild.mockClear();
    await view.rerender(element({ active: false }));
    await view.rerender(element());
    expect(mockBuild).not.toHaveBeenCalled();
    expect(tiles().map((t) => t.props.accessibilityLabel)).toEqual(before);
  });

  test('a new key: fresh, from the top, with what she unsaved', async () => {
    Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify([{ garmentId: 'edikted:1', sizeShown: 'M', liked: true, at: '2026-11-01T00:00:00.000Z' }]));
    const view = await show();
    await scrollTo(5000);
    await act(async () => closet.unlike('edikted:1'));
    expect(isOn('Knit Top 2')).toBe(false);
    await view.rerender(element({ exploreKey: 1 }));
    await settle();
    expect(isOn('Knit Top 2')).toBe(true);
    await scrollTo(20000);
    // A pass now, so after the ones she hasn't seen.
    expect(isOn('Knit Top 1')).toBe(true);
  });
});

test('toTop goes to the first photo', async () => {
  const go = jest.spyOn(ScrollView.prototype, 'scrollTo');
  await show();
  await scrollTo(5000);
  go.mockClear();
  handle.current!.toTop();
  expect(go.mock.calls).toEqual([[expect.objectContaining({ y: 0 })]]);
  go.mockRestore();
});

describe('whose clothes', () => {
  test('a men’s body has the button at the wall’s top, and it leads back', async () => {
    const onCatalogueChange = jest.fn();
    await show({ record: MENS, catalogue: 'all', onCatalogueChange });
    const button = within(screen.getByTestId('wall-header')).getByRole('button', { name: 'Show: All' });
    expect(button).toHaveStyle({ minHeight: 44 });
    await fireEvent.press(button);
    expect(onCatalogueChange.mock.calls).toEqual([['matching']]);
  });

  test('a women’s body hasn’t', async () => {
    await show();
    expect(screen.queryByTestId('wall-header')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Show: / })).toBeNull();
  });
});

test('its words start clear of For you and Explore', async () => {
  await show();
  const [room] = screen.root!.queryAll((node) => node.props.style?.paddingTop === 101);
  expect(within(room!).getByRole('button', { name: 'Everything' })).toBeTruthy();
});
