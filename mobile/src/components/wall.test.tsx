import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { createRef, type ComponentProps } from 'react';
import { Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BrandProduct } from '@choudo/core/domain/links';
import { shopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, soldOutNote } from '@choudo/core/ui-logic/brandText';
import { BIG, blockHeight, photoHeight, WALL_GAP, wallBlocks } from '@choudo/core/ui-logic/wall';

import { bustMShop, fakeProduct } from '@/tests/fixtures/brand-products';
import { resetWindow } from '@/tests/window';
import { colors } from '@/theme';

import { tilePhotoWidth, Wall, type WallHandle } from './wall';

/** Every photo drawn, by piece. */
const mockDrawn = jest.fn();
jest.mock('./brand-photo', () => {
  const actual = jest.requireActual('./brand-photo');
  return {
    __esModule: true,
    ...actual,
    BrandPhoto: (props: { product: { id: string } }) => {
      mockDrawn(props.product.id);
      return actual.BrandPhoto(props);
    },
  };
});

const WIDTH = 390;
const HEIGHT = 844;
const setWindow = (width: number, fontScale = 1) => Dimensions.set({ window: { width, height: HEIGHT, scale: 3, fontScale } });

const upTo = (n: number) => Array.from({ length: n }, (_, i) => fakeProduct(i + 1));
const PIECES = upTo(30);
/** Only her bust: tops can be sized, nothing else. */
const topsOnly = shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } });

type WallProps = ComponentProps<typeof Wall>;
const element = (more: Partial<WallProps> = {}) => <Wall pieces={PIECES} shop={bustMShop} onOpen={jest.fn()} paddingBottom={90} {...more} />;
/** The list draws its rows a batch at a time. */
const settle = () => act(async () => jest.advanceTimersByTime(1000));
const contentHeight = (pieces: readonly BrandProduct[]) => wallBlocks(pieces).reduce((sum, b) => sum + blockHeight(b, WIDTH), 0) + 90;

/** The phone lays the list out; Jest doesn't. */
async function show(more: Partial<WallProps> = {}, headerHeight = 0) {
  const view = await render(element(more));
  const list = screen.getByTestId('wall');
  if (more.header) await fireEvent(screen.getByTestId('wall-header'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: headerHeight } } });
  await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: HEIGHT } } });
  await fireEvent(list, 'contentSizeChange', WIDTH, headerHeight + contentHeight(more.pieces ?? PIECES));
  await settle();
  return view;
}
async function scrollTo(y: number, height = contentHeight(PIECES)) {
  await fireEvent.scroll(screen.getByTestId('wall'), {
    nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: WIDTH, height }, layoutMeasurement: { width: WIDTH, height: HEIGHT } },
  });
  await settle();
}

const tile = (n: number) => screen.getByRole('button', { name: `Edikted Lace Top ${n}` });
const isOn = (n: number) => screen.queryByRole('button', { name: `Edikted Lace Top ${n}` }) !== null;
const said = (n: number) => tile(n).props.accessibilityValue.text as string;
const flat = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
const photoOf = (n: number) => within(tile(n)).getAllByLabelText(`Edikted Lace Top ${n}`).find((el) => el.props.contentFit)!;

beforeEach(() => {
  jest.useFakeTimers();
  mockDrawn.mockClear();
  setWindow(WIDTH);
});
afterEach(() => {
  jest.useRealTimers();
  resetWindow();
});

describe('a tile', () => {
  test('is one button: brand and name, then her size; only the size shows', async () => {
    await show({ pieces: upTo(7) });
    expect(screen.getAllByRole('button')).toHaveLength(7);
    expect(said(1)).toBe('M, for you');
    expect(screen.getAllByText(/./).map((t) => t.props.children)).toEqual(Array(7).fill('M'));
  });

  test('its tag hangs 14 pt in, on 12 pt of string', async () => {
    await show({ pieces: upTo(1) });
    const hung = screen.getByTestId('wall-tag');
    expect(flat(hung)).toMatchObject({ top: 0, left: 14 });
    const [string] = hung.queryAll((node) => flat(node)?.backgroundColor === colors.string);
    expect(flat(string!)).toMatchObject({ top: 0, height: 12 });
  });

  test('one we can’t size hangs the tag’s back, and says what’s missing', async () => {
    const skirt = fakeProduct(1, { kind: 'bottoms' });
    await show({ pieces: [skirt], shop: topsOnly });
    expect(within(tile(1)).getByTestId('tag-letter')).toBeTruthy();
    expect(said(1)).toBe(brandAnswer(skirt, topsOnly).headline);
    expect(screen.queryByText(/./)).toBeNull();
  });

  test('sold out in her size: no tag, and a solid label that says so', async () => {
    await show({ pieces: [fakeProduct(1, { sizesInStock: ['S', 'L'] })] });
    expect(screen.queryByTestId('wall-tag')).toBeNull();
    expect(screen.getByText('Sold out in M')).toBeTruthy();
    expect(flat(screen.getByTestId('sold-out')).backgroundColor).toBe(colors.bg);
    expect(said(1)).toContain(soldOutNote('M'));
  });

  test('not made in her size: no tag and no label, and its note is read', async () => {
    const piece = fakeProduct(1, { sizes: ['S', 'L'], sizesInStock: ['S', 'L'] });
    await show({ pieces: [piece] });
    expect(screen.queryByTestId('wall-tag')).toBeNull();
    expect(screen.queryByText(/./)).toBeNull();
    expect(said(1)).toMatch(/This piece doesn’t come in M\.$/);
  });

  test('no longer listed: nobody knows its sizes, so no tag and no label', async () => {
    await show({ pieces: [fakeProduct(1, { sizesInStock: [], unlisted: true })] });
    expect(screen.queryByTestId('wall-tag')).toBeNull();
    expect(screen.queryByText(/./)).toBeNull();
  });

  test('a saved one has the filled heart, and says so last', async () => {
    await show({ pieces: upTo(3), saved: ['edikted:2'] });
    expect(screen.getAllByTestId('wall-saved')).toHaveLength(1);
    expect(within(tile(2)).getByTestId('wall-saved')).toBeTruthy();
    expect(said(2)).toBe('M, for you. Saved');
    expect(said(1)).toBe('M, for you');
  });

  test('its photo is cropped near the top, and only as wide as it needs', async () => {
    await show({ pieces: upTo(3) });
    expect(photoOf(1).props.source[0].uri).toMatch(/width=900$/);
    expect(photoOf(2).props.source[0].uri).toMatch(/width=500$/);
    expect(photoOf(1).props.contentPosition).toEqual({ top: '12%', left: '50%' });
  });

  test('its photo is kept in memory, for the one that grows from it', async () => {
    await show({ pieces: upTo(3) });
    for (const n of [1, 2, 3]) expect(photoOf(n).props.cachePolicy).toBe('memory-disk');
  });

  test('large text: the label wraps, and never past the shortest tile', async () => {
    setWindow(320, 3);
    await show({ pieces: [fakeProduct(1, { sizesInStock: ['S'] })] });
    const label = screen.getByText('Sold out in M');
    expect(label.props.numberOfLines).toBeUndefined();
    expect(label.props.maxFontSizeMultiplier).toBe(2);
    expect(flat(screen.getByTestId('sold-out')).height).toBeUndefined();
  });
});

test.each([320, 375, 390, 393, 402, 430, 440])('%i pt wide: the columns end level, and fill the height the list was told', async (width) => {
  setWindow(width);
  const pieces = upTo(14);
  await show({ pieces });
  wallBlocks(pieces).forEach((block, n) => {
    const column = (side: readonly { item: BrandProduct }[]) =>
      side.reduce((sum, { item }) => sum + (flat(screen.getByRole('button', { name: `Edikted ${item.title}` })).height as number) + WALL_GAP, 0);
    const small = blockHeight(block, width) - photoHeight(BIG, width) - WALL_GAP;
    expect([n, column(block.left), column(block.right)]).toEqual([n, small, small]);
  });
});

describe('a long wall', () => {
  test('only the blocks near the screen hold photos', async () => {
    await show();
    expect(isOn(1)).toBe(true);
    expect(isOn(30)).toBe(false);
    await scrollTo(contentHeight(PIECES) - HEIGHT);
    expect(isOn(30)).toBe(true);
    expect(isOn(1)).toBe(false);
  });

  test('a header moves the blocks down by its height', async () => {
    const tall = 3000;
    await show({ header: <Text>Saved</Text> }, tall);
    await scrollTo(tall, tall + contentHeight(PIECES));
    expect(isOn(1)).toBe(true);
    expect(isOn(22)).toBe(false);
  });

  test('the header grows while she’s far down (larger text): the blocks move down with it', async () => {
    await show({ header: <Text>Saved</Text> }, 100);
    await scrollTo(contentHeight(PIECES) - HEIGHT, 100 + contentHeight(PIECES));
    expect(isOn(30)).toBe(true);
    const grown = 6000;
    await fireEvent(screen.getByTestId('wall-header'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: grown } } });
    await fireEvent(screen.getByTestId('wall'), 'contentSizeChange', WIDTH, grown + contentHeight(PIECES));
    await scrollTo(grown, grown + contentHeight(PIECES));
    expect(isOn(1)).toBe(true);
    expect(isOn(30)).toBe(false);
  });

  test('the header and the footer are drawn', async () => {
    await show({ pieces: upTo(2), header: <Text>Words</Text>, footer: <Text>The end</Text> }, 50);
    expect(screen.getByText('Words')).toBeTruthy();
    expect(screen.getByText('The end')).toBeTruthy();
  });

  test('other pieces, far down the wall: theirs are the photos drawn', async () => {
    const others = Array.from({ length: 44 }, (_, i) => fakeProduct(i + 101));
    const view = await show();
    const far = contentHeight(PIECES) - HEIGHT;
    await scrollTo(far);
    await view.rerender(element({ pieces: others }));
    await settle();
    expect(isOn(30)).toBe(false);
    expect(isOn(101)).toBe(false);
    // The new piece in the same place.
    const index = wallBlocks(others).findIndex((_, i, blocks) => blocks.slice(0, i + 1).reduce((sum, b) => sum + blockHeight(b, WIDTH), 0) > far);
    const there = wallBlocks(others)[index]!.big;
    expect(screen.getByRole('button', { name: `Edikted ${there.title}` })).toBeTruthy();
  });

  test('fewer pieces, far down the wall: the phone moves up to them, and they’re drawn', async () => {
    const view = await show();
    await scrollTo(contentHeight(PIECES) - HEIGHT);
    const few = [fakeProduct(101), fakeProduct(102)];
    await view.rerender(element({ pieces: few }));
    await scrollTo(0, contentHeight(few));
    expect(isOn(30)).toBe(false);
    expect([isOn(101), isOn(102)]).toEqual([true, true]);
  });

  test('toTop goes back to the first photo', async () => {
    const go = jest.spyOn(ScrollView.prototype, 'scrollTo');
    const ref = createRef<WallHandle>();
    await show({ ref });
    await scrollTo(3000);
    go.mockClear();
    ref.current!.toTop();
    expect(go.mock.calls).toEqual([[expect.objectContaining({ y: 0, animated: false })]]);
    go.mockRestore();
  });
});

describe('opening a piece', () => {
  // Jest's View measures nothing by itself.
  const measure = View.prototype.measureInWindow as unknown as jest.Mock<void, [(...rect: number[]) => void]>;
  afterEach(() => measure.mockReset());

  const openFrom = async (rect: [number, number, number, number]) => {
    const onOpen = jest.fn();
    await show({ pieces: upTo(3), onOpen });
    measure.mockImplementation((tell) => tell(...rect));
    await fireEvent.press(tile(2));
    return onOpen;
  };

  test('tells which, and where its photo is in the window', async () => {
    const onOpen = await openFrom([197, 300, 193, 261]);
    expect(onOpen.mock.calls).toEqual([[fakeProduct(2), { x: 197, y: 300, width: 193, height: 261 }]]);
  });

  test('a photo that can’t be measured: no place', async () => {
    const onOpen = await openFrom([0, 0, 0, 0]);
    expect(onOpen.mock.calls).toEqual([[fakeProduct(2), null]]);
  });
});

describe('drawing again', () => {
  test('with the same props, no tile is', async () => {
    const view = await show();
    mockDrawn.mockClear();
    await view.rerender(element());
    await settle();
    expect(mockDrawn).not.toHaveBeenCalled();
  });

  test('after a save, only its own tile is', async () => {
    const view = await show({ saved: [] });
    mockDrawn.mockClear();
    await view.rerender(element({ saved: ['edikted:3'] }));
    await settle();
    expect(mockDrawn.mock.calls).toEqual([['edikted:3']]);
  });
});

test('the photo a tile asks for, from where it is', () => {
  expect(tilePhotoWidth({ width: 390 }, 390)).toBe(900);
  expect(tilePhotoWidth({ width: 193 }, 390)).toBe(500);
});
