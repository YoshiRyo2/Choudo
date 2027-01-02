import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { estimateBody, type BodyModel } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment, GARMENTS, publicGarments, type Garment } from '@choudo/core/domain/garments';
import { sizeLine, verdictLine } from '@choudo/core/ui-logic/fitText';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { middleSize } from '@choudo/core/ui-logic/state/outfit';

import type { BrandProduct } from '@choudo/core/domain/links';
import { shopBody } from '@choudo/core/domain/sizes';

import { bustM, bustMShop, fakeProduct } from '@/tests/fixtures/brand-products';
import { resetWindow } from '@/tests/window';
import { TAB_BAR } from '@/utils/tab-bar';

import { Liked, type LikedProps } from './liked';

const preference = preferenceSpec(null, null);
const top = findGarment('gildan-5000')!;
const bottom = findGarment('fieldline-slim-chino')!;
const jacket = findGarment('port-authority-j317')!;
// Newest first, as likedIds gives them; one garment that has left the catalogue.
const LIKED = [jacket.id, 'garment-that-is-gone', bottom.id, top.id];

const WIDTH = 390;
const HEIGHT = 844;
const METRICS = { frame: { x: 0, y: 0, width: WIDTH, height: HEIGHT }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const element = (props: LikedProps) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <Liked {...props} />
  </SafeAreaProvider>
);

async function show(
  likedIds: string[],
  model: BodyModel = estimateBody({ heightCm: 170, weightKg: 65, bodyType: 'mens' }),
  garments: readonly Garment[] = GARMENTS,
  brandProducts: readonly BrandProduct[] = [],
  more: Partial<LikedProps> = {},
) {
  const calls = { onOpen: jest.fn(), onUnlike: jest.fn(), onFolders: jest.fn(), onOpenDiscover: jest.fn(), onCheckLink: jest.fn() };
  const props: LikedProps = { askHeight: null, model, shop: bustMShop, preference, garments, brandProducts, likedIds, folderCount: () => 0, ...calls, ...more };
  const view = await render(element(props));
  return { ...calls, again: (changed: Partial<LikedProps>) => view.rerender(element({ ...props, ...changed })) };
}
const tiles = () => screen.getAllByTestId(/^garment-tile-/).map((t) => t.props.accessibilityLabel);

test('nothing saved: the empty rail sends you to For you', async () => {
  const { onOpenDiscover } = await show([]);
  expect(screen.getByRole('header', { name: 'Nothing on your rail yet' })).toBeTruthy();
  expect(screen.getByText('Pull a tag in For you and it lands here.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Find something' }));
  expect(onOpenDiscover).toHaveBeenCalled();
});

test('nothing saved and no For you (a store build): Check a link', async () => {
  const { onCheckLink } = await show([], undefined, undefined, undefined, { onOpenDiscover: undefined });
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
  expect(screen.getByText('Paste a Uniqlo or Zara link, try it on, then save the outfit. You’ll find it under Outfits.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Check a link' }));
  expect(onCheckLink).toHaveBeenCalled();
});

test('liked garments newest first; one no longer in the catalogue is skipped', async () => {
  await show(LIKED);
  expect(tiles()).toEqual([jacket, bottom, top].map((g) => `${g.brand} ${g.name}`));
  expect(screen.getByText('All 3')).toBeTruthy();
});

test('the filters show one category, or say there are none', async () => {
  await show(LIKED);
  await fireEvent.press(screen.getByText('Bottoms'));
  expect(tiles()).toEqual([`${bottom.brand} ${bottom.name}`]);
  await fireEvent.press(screen.getByText('Dresses'));
  expect(screen.getByText('No liked dresses yet.')).toBeTruthy();
});

test('a store build: a liked sample (Fieldline) is skipped, the real ones stay', async () => {
  await show(LIKED, undefined, publicGarments(GARMENTS, { includeSamples: false }));
  expect(tiles()).toEqual([jacket, top].map((g) => `${g.brand} ${g.name}`));
  expect(screen.getByText('All 2')).toBeTruthy();
});

test('only samples liked: in a store build it is the empty state', async () => {
  await show([bottom.id], undefined, publicGarments(GARMENTS, { includeSamples: false }), [], { onOpenDiscover: undefined });
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
});

test('a category with no garments at all gets no filter', async () => {
  await show(LIKED, undefined, GARMENTS.filter((g) => g.category !== 'onepiece'));
  expect(screen.getByText('Bottoms')).toBeTruthy();
  expect(screen.queryByText('Dresses')).toBeNull();
});

test('the heart unlikes; Add to folder opens the picker', async () => {
  const { onUnlike, onFolders } = await show(LIKED);
  await fireEvent.press(screen.getByRole('button', { name: `Unlike ${top.brand} ${top.name}` }));
  expect(onUnlike).toHaveBeenCalledWith(top.id);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Add to folder' })[0]!);
  expect(onFolders).toHaveBeenCalledWith(jacket);
});

describe('tiles fill in one at a time', () => {
  // A body no other test uses: nothing cached.
  const model = estimateBody({ heightCm: 173, weightKg: 71, bodyType: 'mens' });
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('a skeleton until its odds are in, then the size line and verdict', async () => {
    await show([top.id, bottom.id], model);
    expect(screen.getAllByTestId('tile-skeleton')).toHaveLength(2);
    await act(() => jest.advanceTimersToNextTimer());
    expect(screen.getAllByTestId('tile-skeleton')).toHaveLength(1);
    const odds = garmentOdds(model, top, preference);
    const size = odds.recommended ?? middleSize(top);
    expect(screen.getByText(sizeLine(size, odds.recommended !== null))).toBeTruthy();
    expect(screen.getAllByText(verdictLine(odds, size, top).headline).length).toBeGreaterThan(0);
    await act(() => jest.advanceTimersToNextTimer());
    expect(screen.queryAllByTestId('tile-skeleton')).toHaveLength(0);
  });

  test('tapping a tile before its odds are in still opens it', async () => {
    const fresh = estimateBody({ heightCm: 166, weightKg: 61, bodyType: 'mens' });
    const { onOpen } = await show([bottom.id], fresh);
    expect(screen.getAllByTestId('tile-skeleton')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: `${bottom.brand} ${bottom.name}` }));
    expect(onOpen).toHaveBeenCalledWith(bottom);
  });
});

test('drawings alone: the list of tiles, with no wall and no heading, the height question over them', async () => {
  await show(LIKED, undefined, undefined, [fakeProduct(1)], { askHeight: <Text>How tall are you?</Text> });
  expect(screen.queryByTestId('wall')).toBeNull();
  expect(screen.queryByText('Basics')).toBeNull();
  expect(screen.getByText('How tall are you?')).toBeTruthy();
});

describe('saved brand pieces', () => {
  // Jest's View measures nothing by itself.
  const measure = View.prototype.measureInWindow as unknown as jest.Mock<void, [(...rect: number[]) => void]>;
  // A drawing's odds would fill in after the test: keep the clock still.
  beforeEach(() => {
    jest.useFakeTimers();
    Dimensions.set({ window: { width: WIDTH, height: HEIGHT, scale: 3, fontScale: 1 } });
  });
  afterEach(() => {
    measure.mockReset();
    jest.useRealTimers();
    resetWindow();
  });

  const lace = fakeProduct(1);
  const dress = fakeProduct(2, { title: 'Slip Dress 2', kind: 'dress' });
  const jeans = fakeProduct(3, { title: 'Wide Jeans 3', kind: 'bottoms' });
  const PRODUCTS = [lace, dress, jeans];
  const womens = (ids: string[], more: Partial<LikedProps> = {}, products: readonly BrandProduct[] = PRODUCTS) => show(ids, bustM, GARMENTS, products, more);

  const wall = () => within(screen.getByTestId('wall'));
  const photos = () => wall().queryAllByRole('button', { name: /^Edikted / });
  const names = () => photos().map((t) => t.props.accessibilityLabel);
  const photo = (name: string) => wall().getByRole('button', { name: `Edikted ${name}` });
  const words = () => within(screen.getByLabelText('Show')).getAllByRole('button').map((w) => within(w).getByText(/./).props.children);
  const choose = (name: string) => fireEvent.press(within(screen.getByLabelText('Show')).getByRole('button', { name }));
  const drawings = () => screen.queryAllByTestId(/^garment-tile-/).map((t) => t.props.accessibilityLabel);
  const settle = () => act(async () => jest.advanceTimersByTime(1000));

  test('are a wall, the newest first and across the whole width', async () => {
    await womens([dress.id, lace.id, jeans.id]);
    expect(names()).toEqual(['Edikted Slip Dress 2', 'Edikted Lace Top 1', 'Edikted Wide Jeans 3']);
    expect(StyleSheet.flatten(photo('Slip Dress 2').props.style)).toMatchObject({ width: WIDTH });
    expect(within(photo('Lace Top 1')).getByText('M')).toBeTruthy();
    // Each is saved: a heart on every one would say nothing.
    expect(screen.queryByTestId('wall-saved')).toBeNull();
    expect(screen.queryByText('Basics')).toBeNull();
  });

  test('tapping one opens it', async () => {
    const { onOpen } = await womens([lace.id, dress.id]);
    measure.mockImplementation((tell) => tell(0, 200, WIDTH, 460));
    await fireEvent.press(photo('Slip Dress 2'));
    expect(onOpen.mock.calls).toEqual([[dress]]);
  });

  test('one sold out in her size stays, and says so; so does one we can’t size, with the tag’s back', async () => {
    const gone = fakeProduct(4, { sizesInStock: ['S'] });
    await womens([gone.id, jeans.id], { shop: shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } }) }, [gone, jeans]);
    expect(within(photo('Lace Top 4')).getByText('Sold out in M')).toBeTruthy();
    expect(within(photo('Lace Top 4')).queryByTestId('wall-tag')).toBeNull();
    expect(within(photo('Wide Jeans 3')).getByTestId('tag-letter')).toBeTruthy();
    expect(within(photo('Wide Jeans 3')).queryByText(/./)).toBeNull();
  });

  test('one no longer in the generated file is skipped, never a crash', async () => {
    await womens(['edikted:gone', lace.id]);
    expect(names()).toEqual(['Edikted Lace Top 1']);
    expect(words()).toEqual(['All 1', 'Tops']);
  });

  test('none shown (a store build): skipped, and the drawings are the list', async () => {
    await womens([lace.id, top.id], {}, []);
    expect(tiles()).toEqual([`${top.brand} ${top.name}`]);
    expect(screen.queryByTestId('wall')).toBeNull();
  });

  describe('with drawings', () => {
    test('the drawings come after the wall, under Basics, with their folder button and heart', async () => {
      const { onOpen, onFolders, onUnlike } = await womens([top.id, lace.id, jacket.id]);
      expect(names()).toEqual(['Edikted Lace Top 1']);
      expect(wall().getByRole('header', { name: 'Basics' })).toBeTruthy();
      expect(drawings()).toEqual([top, jacket].map((g) => `${g.brand} ${g.name}`));

      await fireEvent.press(screen.getByTestId(`garment-tile-${top.id}`));
      expect(onOpen.mock.calls).toEqual([[top]]);
      await fireEvent.press(screen.getAllByRole('button', { name: 'Add to folder' })[1]!);
      expect(onFolders.mock.calls).toEqual([[jacket]]);
      await fireEvent.press(screen.getByRole('button', { name: `Unlike ${top.brand} ${top.name}` }));
      expect(onUnlike.mock.calls).toEqual([[top.id]]);
    });

    test('their size fills in', async () => {
      await womens([lace.id, top.id]);
      await settle();
      const odds = garmentOdds(bustM, top, preference);
      expect(screen.getByText(sizeLine(odds.recommended ?? middleSize(top), odds.recommended !== null))).toBeTruthy();
    });

    test('the height question is over the drawings, and only there', async () => {
      const askHeight = <Text>How tall are you?</Text>;
      const { again } = await womens([lace.id, top.id], { askHeight });
      const said = wall().getAllByText(/^(Basics|How tall are you\?|Gildan)$/).map((t) => t.props.children);
      expect(said).toEqual(['Basics', 'How tall are you?', top.brand]);
      await again({ askHeight, likedIds: [lace.id] });
      expect(screen.queryByText('How tall are you?')).toBeNull();
    });

    test('the wall makes room for the number pad only while a drawing waits for her height', async () => {
      const { again } = await womens([lace.id, top.id], { asking: false });
      const room = () => screen.getByTestId('wall').props.automaticallyAdjustKeyboardInsets;
      expect(room()).toBeUndefined();
      await again({ asking: true });
      expect(room()).toBe(true);
      await again({ asking: true, likedIds: [lace.id] });
      expect(room()).toBeUndefined();
    });
  });

  describe('the words', () => {
    test('All and how many, then the kinds in them, drawings too', async () => {
      await womens([lace.id, dress.id, jacket.id]);
      expect(words()).toEqual(['All 3', 'Tops', 'Jackets', 'Dresses']);
      expect(screen.getByRole('button', { name: 'All 3' })).toBeSelected();
    });

    test('one shows its kind, on the wall and under Basics', async () => {
      await womens([lace.id, dress.id, top.id, jacket.id]);
      await choose('Tops');
      expect(names()).toEqual(['Edikted Lace Top 1']);
      expect(drawings()).toEqual([`${top.brand} ${top.name}`]);
      await choose('Dresses');
      await settle();
      expect(names()).toEqual(['Edikted Slip Dress 2']);
      expect(drawings()).toEqual([]);
      expect(screen.queryByText('Basics')).toBeNull();
    });

    test('one with drawings alone shows them under Basics, and the others are still there', async () => {
      await womens([lace.id, jacket.id]);
      await choose('Jackets');
      expect(names()).toEqual([]);
      expect(screen.getByText('Basics')).toBeTruthy();
      expect(drawings()).toEqual([`${jacket.brand} ${jacket.name}`]);
      await choose('All 2');
      await settle();
      expect(names()).toEqual(['Edikted Lace Top 1']);
    });

    test('one with nothing left goes back to All, and stays there', async () => {
      const { again } = await womens([lace.id, dress.id]);
      await choose('Dresses');
      await again({ likedIds: [lace.id] });
      await settle();
      expect(words()).toEqual(['All 1', 'Tops']);
      expect(screen.getByRole('button', { name: 'All 1' })).toBeSelected();
      expect(names()).toEqual(['Edikted Lace Top 1']);
      await again({ likedIds: [dress.id, lace.id] });
      expect(screen.getByRole('button', { name: 'All 2' })).toBeSelected();
    });
  });

  test('one taken out while she’s far down: the wall stays where she was', async () => {
    const many = Array.from({ length: 40 }, (_, i) => fakeProduct(i + 1));
    const ids = many.map((p) => p.id);
    const { again } = await womens(ids, {}, many);
    const list = screen.getByTestId('wall');
    await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: HEIGHT } } });
    await fireEvent(list, 'contentSizeChange', WIDTH, 12000);
    await fireEvent.scroll(list, { nativeEvent: { contentOffset: { x: 0, y: 6000 }, contentSize: { width: WIDTH, height: 12000 }, layoutMeasurement: { width: WIDTH, height: HEIGHT } } });
    await settle();
    const before = names();
    expect(before).not.toContain('Edikted Lace Top 1');
    const out = before[3]!;
    await again({ likedIds: ids.filter((id) => `Edikted ${many.find((p) => p.id === id)!.title}` !== out) });
    await settle();
    expect(names()).not.toContain(out);
    expect(names()).not.toContain('Edikted Lace Top 1');
    expect(names()).toContain(before[0]);
  });

  test('a tap on the status bar scrolls it only while it’s on screen', async () => {
    const { again } = await womens([lace.id]);
    expect(screen.getByTestId('wall').props.scrollsToTop).toBe(true);
    await again({ active: false });
    expect(screen.getByTestId('wall').props.scrollsToTop).toBe(false);
  });

  test('the wall runs to the foot of the screen, its end clear of the tab bar', async () => {
    await womens([lace.id]);
    expect(StyleSheet.flatten(screen.getByTestId('saved-wall').props.style)).toMatchObject({ marginBottom: -34 });
    expect(StyleSheet.flatten(screen.getByTestId('wall').props.contentContainerStyle).paddingBottom).toBeGreaterThan(TAB_BAR);
  });
});
