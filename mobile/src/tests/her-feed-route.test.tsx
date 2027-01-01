import Storage from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { act, cleanup, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { Dimensions, Keyboard } from 'react-native';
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

const mockCards = jest.fn();
jest.mock('@/screens/for-you/grid', () => {
  const actual = jest.requireActual('@/screens/for-you/grid');
  return { ...actual, Grid: (props: object) => (mockCards(), actual.Grid(props)) };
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

test('scrolling through the feed doesn’t draw Explore again behind it', async () => {
  await open();
  await press('Explore');
  await press('For you');
  mockCards.mockClear();
  for (const index of [1, 2, 3]) await scrollTo(index);
  expect(onShow()).toBe(order()[3]!.id);
  expect(mockCards).not.toHaveBeenCalled();
});

test('the number pad goes when she leaves Explore', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  await open();
  await press('Explore');
  dismiss.mockClear();
  await press('For you');
  expect(dismiss).toHaveBeenCalled();
  dismiss.mockRestore();
});

test('a height kept as she leaves Explore still makes a fresh feed', async () => {
  const record = await renderHook(() => useRecord());
  await open();
  const first = order()[0]!.id;
  await press('Explore');
  await press('For you');
  // Her field tells us a moment after the pad goes.
  await act(async () => record.result.current[1]({ ...bustBody(87), heightCm: 165, weightKg: 58 }));
  await wait(50);
  // What she had seen comes later now.
  expect(order()[0]!.id).not.toBe(first);
});
