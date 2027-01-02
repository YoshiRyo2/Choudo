import Storage from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { act, cleanup, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, View } from 'react-native';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import { shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { STORAGE_KEYS, type Swipe } from '@choudo/core/ui-logic/state/stored';

import { useCloset } from '@/hooks/use-closet';
import { useMyShops } from '@/hooks/use-my-shops';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { useRecord } from '@/hooks/use-record';
import { useBrandProducts } from '@/links/brand-feed';
import { bustBody, bustMShop } from '@/tests/fixtures/brand-products';

// expo-router's testing library swaps Reanimated for a stand-in without the flight's easing; feed.test.tsx flies the real one.
jest.mock('@/screens/for-you/flying-tag', () => ({ FlyingTag: () => null }));

/** Every time the wall is drawn. */
const mockWall = jest.fn();
jest.mock('@/components/wall', () => {
  const actual = jest.requireActual('@/components/wall');
  return { ...actual, Wall: (props: object) => (mockWall(), actual.Wall(props)) };
});

/** What each photo that grew into the feed was given. */
const mockGrowing = jest.fn();
jest.mock('@/screens/for-you/growing-photo', () => {
  const actual = jest.requireActual('@/screens/for-you/growing-photo');
  return { ...actual, GrowingPhoto: (props: object) => (mockGrowing(props), actual.GrowingPhoto(props)) };
});

/** For you's feed as a route: what it opens on, and when it's a fresh one. */
const appDir = './src/app';
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await wait(50);
};
const go = async (href: '/discover' | '/check' | '/closet' | '/your-size') => {
  await act(async () => router.navigate(href));
  await wait(50);
};
const back = async () => {
  await act(async () => router.back());
  await wait(50);
};

let products: readonly BrandProduct[];
beforeAll(async () => {
  products = (await renderHook(() => useBrandProducts())).result.current;
});

async function open(href = '/discover', record: BodyRecord = bustBody(87), swipes: Swipe[] = []) {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(record));
  Storage.setItemSync(STORAGE_KEYS.myShops, JSON.stringify(['edikted']));
  if (swipes.length) Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify(swipes));
  await renderRouter(appDir, { initialUrl: href });
  await wait(50);
}

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  mockGrowing.mockClear();
  jest.useFakeTimers();
});
afterEach(async () => {
  // Let a tag still swinging stop, or Reanimated waits on a frame from this test's clock.
  await wait(20);
  await cleanup();
  jest.advanceTimersByTime(100);
});

const feed = () => within(screen.getByTestId('feed'));
/** The feed's pieces, in order. */
const order = () => (screen.getByTestId('feed').props.data as (BrandProduct | 'end')[]).flatMap((item) => (item === 'end' ? [] : [item]));
/** The slide VoiceOver has. */
const onShow = () => feed().getByTestId(/^slide-(?!photo$)/).props.testID.replace('slide-', '') as string;
const tag = () => feed().getByLabelText(/, for you$/).props.accessibilityLabel as string;
const scrollTo = async (index: number) => {
  const { height, width } = Dimensions.get('window');
  await fireEvent(screen.getByTestId('feed'), 'contentSizeChange', width, (order().length + 1) * height);
  await fireEvent.scroll(screen.getByTestId('feed'), {
    nativeEvent: { contentOffset: { x: 0, y: index * height }, contentSize: { width, height: (order().length + 1) * height }, layoutMeasurement: { width, height } },
  });
  await wait(100);
};
const brandOf = (p: BrandProduct) => BODY_CHARTS[p.chartKey].brand;
const at = '2026-11-01T00:00:00.000Z';

test('her shop first, all in her size, with one from another shop after every three', async () => {
  await open();
  expect(order().slice(0, 4).map(brandOf).map((b) => b === 'edikted')).toEqual([true, true, true, false]);
  expect(onShow()).toBe(order()[0]!.id);
  expect(tag()).toBe('M, for you');
});

test('away and back with nothing changed, or something saved in the feed: the same piece', async () => {
  await open();
  await scrollTo(1);
  const second = order()[1]!.id;
  await press('Save');
  await wait(1000);
  await go('/check');
  await go('/discover');
  expect(onShow()).toBe(second);
  expect(feed().getByRole('button', { name: 'Saved' })).toBeTruthy();
  await press('Explore');
  await press('For you');
  expect(onShow()).toBe(second);
});

test('nothing in her size: the feed’s button, and Explore’s, go to Check a link', async () => {
  const beyond: BodyRecord = { bodyType: 'womens', overrides: { chestCm: 150, waistCm: 140, hipsCm: 160 } };
  await open('/discover', beyond);
  expect(order()).toEqual([]);
  await press('Check a link');
  expect(screen).toHavePathname('/check');
  await go('/discover');
  await press('Explore');
  expect(screen.getByText('Nothing here comes in your size yet.')).toBeTruthy();
  await press('Check a link');
  expect(screen).toHavePathname('/check');
});

describe('a fresh feed from the top', () => {
  /** A size up in everything. */
  const bigger: BodyRecord = { ...bustBody(95), overrides: { chestCm: 95, waistCm: 79, hipsCm: 101 } };
  test('after a new size, with it on the tags', async () => {
    const record = await renderHook(() => useRecord());
    await open();
    await scrollTo(1);
    const first = order()[0]!.id;
    await go('/your-size');
    await act(async () => record.result.current[1](bigger));
    await go('/discover');
    expect(onShow()).toBe(order()[0]!.id);
    // What she saw comes later now.
    expect(order()[0]!.id).not.toBe(first);
    const size = brandAnswer(order()[0]!, shopBody(bigger)).size;
    expect(size).not.toBe('M');
    expect(tag()).toBe(`${size}, for you`);
  });

  test('after another shop', async () => {
    const shops = await renderHook(() => useMyShops());
    await open();
    await go('/your-size');
    await act(async () => shops.result.current[1](['alo']));
    await go('/discover');
    expect(order().slice(0, 3).map(brandOf)).toEqual(['alo', 'alo', 'alo']);
  });

  test('after another shop, when she left from Explore', async () => {
    const shops = await renderHook(() => useMyShops());
    await open();
    await press('Explore');
    await go('/your-size');
    await act(async () => shops.result.current[1](['alo']));
    await go('/discover');
    expect(screen.queryByTestId('feed')).toBeNull();
    await press('For you');
    expect(order().slice(0, 3).map(brandOf)).toEqual(['alo', 'alo', 'alo']);
  });

  test('after one is unsaved in Saved', async () => {
    const closet = await renderHook(() => useCloset());
    const saved = products.find((p) => p.chartKey === 'edikted' && p.sizesInStock.includes(brandAnswer(p, bustMShop).size))!;
    await open('/discover', bustBody(87), [{ garmentId: saved.id, sizeShown: 'M', liked: true, at }]);
    expect(order().some((p) => p.id === saved.id)).toBe(false);
    await scrollTo(1);
    await go('/closet');
    await act(async () => closet.result.current.unlike(saved.id));
    await go('/discover');
    expect(order().some((p) => p.id === saved.id)).toBe(true);
    expect(onShow()).toBe(order()[0]!.id);
  });
});

describe('/discover?piece=', () => {
  const far = () => products.filter((p) => p.chartKey === 'edikted' && p.sizesInStock.includes(brandAnswer(p, bustMShop).size)).at(-1)!;

  test('opens on that piece, once', async () => {
    const piece = far();
    await open(`/discover?piece=${encodeURIComponent(piece.id)}`);
    expect(onShow()).toBe(piece.id);
    expect(mockGrowing).not.toHaveBeenCalled();
    expect(order().filter((p) => p.id === piece.id)).toHaveLength(1);
    const index = order().findIndex((p) => p.id === piece.id);
    await scrollTo(index + 1);
    const next = order()[index + 1]!.id;
    await go('/check');
    await go('/discover');
    expect(onShow()).toBe(next);
  });

  test('from Explore, it goes to the feed', async () => {
    await open();
    await press('Explore');
    await act(async () => router.navigate({ pathname: '/discover', params: { piece: far().id } }));
    await wait(50);
    expect(onShow()).toBe(far().id);
  });

  test('one we don’t have leaves the feed as it was', async () => {
    await open('/discover?piece=nothing%3A1');
    expect(onShow()).toBe(order()[0]!.id);
  });
});

describe('the sheets over it', () => {
  test('Why opens over the piece; closed, it’s still on show, resting', async () => {
    await open();
    await scrollTo(1);
    const second = order()[1]!;
    await press(/Why M\?$/);
    expect(screen).toHavePathname(`/why/${second.id}`);
    for (let i = 0; i < 6; i++) await wait(300);
    await back();
    expect(screen).toHavePathname('/discover');
    expect(onShow()).toBe(second.id);
    expect(feed().getByLabelText(/^Edikted /).props.accessibilityValue.text).toMatch(/^photo 1 of /);
  });

  test('a piece under Also fits you is the one on show', async () => {
    await open();
    await press(/Why M\?$/);
    const other = screen.getAllByRole('button', { name: / for you$/ })[0]!;
    const label = other.props.accessibilityLabel as string;
    await fireEvent.press(other);
    await wait(50);
    expect(screen).toHavePathname('/discover');
    const shown = order().find((p) => p.id === onShow())!;
    expect(label).toContain(shown.title);
    expect(order()[1]!.id).toBe(shown.id);
    expect(mockGrowing).not.toHaveBeenCalled();
  });

  test('so it is when she also answers in the sheet', async () => {
    const record = await renderHook(() => useRecord());
    await open();
    await press(/Why M\?$/);
    await act(async () => record.result.current[1]({ ...bustBody(87), heightCm: 170 }));
    const other = screen.getAllByRole('button', { name: / for you$/ })[0]!;
    const label = other.props.accessibilityLabel as string;
    await fireEvent.press(other);
    await wait(50);
    expect(label).toContain(order().find((p) => p.id === onShow())!.title);
  });

  test('from the sheet to Your size and back: what she changed there starts a fresh feed', async () => {
    const closet = await renderHook(() => useCloset());
    await open();
    await scrollTo(1);
    const second = order()[1]!;
    await press(/Why M\?$/);
    await act(async () => router.dismissTo('/your-size'));
    await wait(50);
    await act(async () => closet.result.current.toggle(second.id, 'M'));
    await go('/discover');
    expect(onShow()).toBe(order()[0]!.id);
    expect(order().some((p) => p.id === second.id)).toBe(false);
  });

  test('her answer about a piece sizes it, and it’s still the one on show', async () => {
    const bustOnly: BodyRecord = { bodyType: 'womens', overrides: { chestCm: 87 } };
    const pants = products.find((p) => p.chartKey === 'edikted' && p.kind === 'bottoms' && p.sizesInStock.includes('M'))!;
    await open(`/discover?piece=${encodeURIComponent(pants.id)}`, bustOnly);
    await press(/What do you wear for bottoms\?$/);
    expect(screen).toHavePathname('/shop/edikted');
    await press('M, bottoms');
    await back();
    expect(onShow()).toBe(pants.id);
    expect(tag()).toBe('M, for you');
  });
});

test('pressing the For you tab while in Explore goes back to the feed, on the same piece', async () => {
  await open();
  await scrollTo(1);
  const second = order()[1]!.id;
  await press('Explore');
  expect(screen.queryByTestId('feed')).toBeNull();
  // The native bar, as it tells us about a tab pressed again.
  const bar = screen.root!.queryAll((node) => 'onTabSelected' in node.props)[0]!;
  await act(async () => bar.props.onTabSelected({ nativeEvent: { selectedScreenKey: 'discover', provenance: 1, actionOrigin: 'user' } }));
  await wait(50);
  expect(onShow()).toBe(second);
});

describe('Explore', () => {
  // Jest's View measures nothing by itself, so a tile pressed says nothing either.
  const measure = View.prototype.measureInWindow as unknown as jest.Mock<void, [(...rect: number[]) => void]>;
  beforeEach(() => void measure.mockImplementation((tell) => tell(0, 145, 390, 437)));
  afterEach(() => void measure.mockReset());

  const wall = () => screen.getByTestId('wall');
  type Block = { big: BrandProduct; left: { item: BrandProduct }[]; right: { item: BrandProduct }[]; last: BrandProduct | null };
  /** The wall's pieces, drawn or not. */
  const onWall = () => (wall().props.data as Block[]).flatMap((b) => [b.big, ...b.left.map((p) => p.item), ...b.right.map((p) => p.item), ...(b.last ? [b.last] : [])]);
  const tiles = () => within(wall()).getAllByRole('button');
  const titles = () => tiles().map((t) => t.props.accessibilityLabel as string);
  /** The sizes said on the photos drawn, and what they should be: a wall at its top draws its first pieces. */
  const sizesOn = () => tiles().map((t) => (t.props.accessibilityValue.text as string).split(',')[0]);
  const sizesFor = (record: BodyRecord) => onWall().slice(0, tiles().length).map((p) => brandAnswer(p, shopBody(record)).size);
  /** Your size, drawn under it, has a Dresses of its own. */
  const words = () => within(screen.getByLabelText('Show'));
  const pressWord = async (name: string) => {
    await fireEvent.press(words().getByRole('button', { name }));
    await wait(50);
  };
  const scrollWall = async (y: number) => {
    const { width, height } = Dimensions.get('window');
    await fireEvent(wall(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
    await fireEvent(wall(), 'contentSizeChange', width, 100000);
    await fireEvent.scroll(wall(), { nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width, height: 100000 }, layoutMeasurement: { width, height } } });
    await wait(1000);
  };
  const tap = async (index: number) => {
    const label = titles()[index]!;
    await fireEvent.press(tiles()[index]!);
    await wait(50);
    return label;
  };

  test('a photo opens in the feed, which goes on as it was; Explore is where she left it', async () => {
    await open();
    const before = order();
    await press('Explore');
    await pressWord('Dresses');
    await scrollWall(6000);
    const there = titles();
    const label = await tap(2);
    expect(screen).toHavePathname('/discover');
    const shown = order().find((p) => p.id === onShow())!;
    expect(label).toBe(`${BODY_CHARTS[shown.chartKey].name} ${shown.title}`);
    expect(shown.kind).toBe('dress');
    await scrollTo(2);
    expect(onShow()).toBe(before.filter((p) => p.id !== shown.id)[1]!.id);
    await press('Explore');
    expect(words().getByRole('button', { name: 'Dresses' })).toBeSelected();
    expect(titles()).toEqual(there);
  });

  test('the photo she taps grows from where it is', async () => {
    await open();
    await press('Explore');
    expect(mockGrowing).not.toHaveBeenCalled();
    await tap(2);
    expect(mockGrowing).toHaveBeenCalled();
    for (const [props] of mockGrowing.mock.calls) {
      expect(props.product.id).toBe(onShow());
      expect(props.from).toEqual({ x: 0, y: 145, width: 390, height: 437 });
    }
  });

  test('VoiceOver goes to the piece she taps, and only then', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    focus.mockClear();
    /** The phone's list goes to the piece and draws it; Jest's has to be told. */
    const arrive = (is: (p: BrandProduct) => boolean) => scrollTo(order().findIndex(is));
    const piece = products.at(-1)!;
    await open();
    await press('Explore');
    await act(async () => router.navigate({ pathname: '/discover', params: { piece: piece.id } }));
    await wait(50);
    await arrive((p) => p.id === piece.id);
    expect(onShow()).toBe(piece.id);
    await press('Explore');
    await press('For you');
    expect(focus).not.toHaveBeenCalled();
    await press('Explore');
    const label = await tap(2);
    await arrive((p) => `${BODY_CHARTS[p.chartKey].name} ${p.title}` === label);
    expect(focus.mock.calls.map(([at]) => (at as unknown as { props: { accessibilityLabel: string } }).props.accessibilityLabel)).toEqual([label]);
    focus.mockRestore();
  });

  test('a save in the feed puts a heart on its photo and moves nothing', async () => {
    await open();
    await press('Explore');
    const before = titles();
    expect(within(wall()).queryByTestId('wall-saved')).toBeNull();
    await tap(1);
    await press('Save');
    await wait(1000);
    await press('Explore');
    expect(titles()).toEqual(before);
    expect(within(tiles()[1]!).getByTestId('wall-saved')).toBeTruthy();
    await go('/check');
    await go('/discover');
    expect(titles()).toEqual(before);
  });

  test('after a new size: a fresh wall from the top, with the new tags', async () => {
    const record = await renderHook(() => useRecord());
    await open();
    await press('Explore');
    const before = sizesFor(bustBody(87));
    expect(sizesOn()).toEqual(before);
    await scrollWall(6000);
    const bigger: BodyRecord = { ...bustBody(95), overrides: { chestCm: 95, waistCm: 79, hipsCm: 101 } };
    await go('/your-size');
    await act(async () => record.result.current[1](bigger));
    await go('/discover');
    const first = onWall()[0]!;
    expect(titles()[0]).toBe(`${BODY_CHARTS[first.chartKey].name} ${first.title}`);
    expect(sizesOn()).toEqual(sizesFor(bigger));
    expect(sizesOn()).not.toEqual(before);
  });

  test('a piece opened from it isn’t put in front of a later fresh feed', async () => {
    const record = await renderHook(() => useRecord());
    const asked = products.filter((p) => p.chartKey === 'edikted' && p.sizesInStock.includes(brandAnswer(p, bustMShop).size)).at(-1)!;
    await open(`/discover?piece=${encodeURIComponent(asked.id)}`);
    await press('Explore');
    await tap(3);
    // The phone's list goes there; Jest's stays.
    await scrollTo(2);
    const opened = onShow();
    await act(async () => router.push('/about'));
    await wait(50);
    await act(async () => record.result.current[1]({ ...bustBody(87), heightCm: 170 }));
    await back();
    expect(screen).toHavePathname('/discover');
    expect([opened, asked.id]).not.toContain(order()[0]!.id);
    expect(onShow()).toBe(order()[0]!.id);
  });

  test('scrolling through the feed doesn’t draw it again behind', async () => {
    await open();
    await press('Explore');
    await press('For you');
    mockWall.mockClear();
    for (const index of [1, 2, 3]) await scrollTo(index);
    expect(onShow()).toBe(order()[3]!.id);
    expect(mockWall).not.toHaveBeenCalled();
  });
});
