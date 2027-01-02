import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { catalogueFor, GARMENTS } from '@choudo/core/domain/garments';
import { shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { STORAGE_KEYS, type Swipe } from '@choudo/core/ui-logic/state/stored';

import { useCloset } from '@/hooks/use-closet';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { useBrandProducts } from '@/links/brand-feed';
import { bustBody } from '@/tests/fixtures/brand-products';

/** For you's route: Explore, its ways out, and a store build without brand products. Her feed: her-feed-route.test.tsx. */
let mockDevTools = false;
jest.mock('@/utils/dev-tools', () => ({
  get DEV_TOOLS() {
    return mockDevTools;
  },
}));

const appDir = './src/app';
const BODY = bustBody(87);
/** The brands' products, all women's, are only shown to them with All. */
const MENS: BodyRecord = { heightCm: 175, weightKg: 70, bodyType: 'mens' };
const at = '2026-11-01T00:00:00.000Z';
const read = <T,>(key: string): T => JSON.parse(Storage.getItemSync(key)!) as T;
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
const grid = () => within(screen.getByTestId('for-you-grid'));
const g = globalThis as { __DEV__?: boolean };
const wasDev = g.__DEV__;

async function open(swipes: Swipe[] = [], body: BodyRecord = BODY) {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(body));
  if (swipes.length) Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify(swipes));
  await renderRouter(appDir, { initialUrl: '/discover' });
}

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  mockDevTools = false;
});

afterEach(() => {
  g.__DEV__ = wasDev;
});

test('in development, Explore is the wall of brand pieces, your size on each, and no drawings', async () => {
  await open();
  await press('Explore');
  const photos = within(screen.getByTestId('wall')).getAllByRole('button');
  expect(photos.length).toBeGreaterThan(0);
  for (const photo of photos) expect(photo.props.accessibilityValue.text).toMatch(/^[^,.]+, for you/);
  expect(screen.queryByTestId('for-you-grid')).toBeNull();
});

describe('a store build (flag off, no Test mode) has no For you: a link to it lands on Your size', () => {
  beforeEach(() => {
    g.__DEV__ = false;
  });

  test('from a cold start', async () => {
    await open();
    expect(screen).toHavePathname('/your-size');
    expect(screen.queryByTestId('for-you-grid')).toBeNull();
  });

  test('from another tab', async () => {
    Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
    await renderRouter(appDir, { initialUrl: '/closet' });
    await act(() => router.navigate('/discover'));
    expect(screen).toHavePathname('/your-size');
  });

  test('from a screen over the tabs', async () => {
    Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
    await renderRouter(appDir, { initialUrl: '/fitting-room' });
    await act(() => router.navigate('/discover'));
    expect(screen).toHavePathname('/your-size');
  });

  test('before there are sizes', async () => {
    await renderRouter(appDir, { initialUrl: '/discover' });
    expect(screen).toHavePathname('/your-size');
  });

  test('switching Test mode on in a fit-test build brings it back, and leaves her where she was', async () => {
    mockDevTools = true;
    Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
    Storage.setItemSync(STORAGE_KEYS.myShops, JSON.stringify(['edikted']));
    await renderRouter(appDir, { initialUrl: '/your-size' });
    await press('Add height, weight or bra size');
    await act(() => fireEvent(screen.getByRole('switch', { name: /^Test mode/ }), 'valueChange', true));
    await act(() => router.back());
    expect(screen).toHavePathname('/your-size');
    await act(() => router.navigate('/discover'));
    expect(screen).toHavePathname('/discover');
  });

  test('with Test mode on in a fit-test build, it opens', async () => {
    mockDevTools = true;
    Storage.setItemSync(STORAGE_KEYS.testMode, JSON.stringify(true));
    await open();
    expect(screen).toHavePathname('/discover');
    expect(screen.getByTestId('feed')).toBeTruthy();
  });
});

test('men’s: "Sized for …" opens Your size; the link row opens Check a link', async () => {
  await open([], MENS);
  await press(/^Sized for /);
  expect(screen).toHavePathname('/your-size');
  await act(() => router.navigate('/discover'));
  await press('Paste a link you found on TikTok or IG');
  expect(screen).toHavePathname('/check');
});

test('unsaving in Saved brings the piece back when For you is opened again', async () => {
  const closet = await renderHook(() => useCloset());
  const products = (await renderHook(() => useBrandProducts())).result.current;
  const product = products.find((p) => p.chartKey === 'edikted' && p.sizesInStock.includes(brandAnswer(p, shopBody(BODY)).size))!;
  /** On the wall, drawn or not. */
  const isOnWall = () => JSON.stringify(screen.getByTestId('wall').props.data).includes(JSON.stringify(product.id));
  await open([{ garmentId: product.id, sizeShown: 'M', liked: true, at }]);
  await press('Explore');
  expect(isOnWall()).toBe(false);

  await act(() => router.navigate('/closet'));
  await act(() => closet.result.current.unlike(product.id));
  await act(() => router.navigate('/discover'));
  expect(isOnWall()).toBe(true);
});

test('men’s: the drawings alone; Show all garments stores the scope and brings the wall, whose button leads back', async () => {
  const yours = catalogueFor(GARMENTS, 'mens', 'matching');
  await open(yours.map((m) => ({ garmentId: m.id, sizeShown: 'M', liked: true, at })), MENS);
  expect(screen.queryByTestId('for-you-switch')).toBeNull();
  expect(screen.getByRole('header', { name: 'No more garments' })).toBeTruthy();
  await press('Show all garments');
  expect(read(STORAGE_KEYS.catalogue)).toBe('all');
  expect(screen.getByRole('button', { name: 'Explore' })).toBeSelected();
  expect(screen.getByTestId('wall')).toBeTruthy();
  expect(screen.queryByTestId('for-you-grid')).toBeNull();
  await press('Show: All');
  expect(read(STORAGE_KEYS.catalogue)).toBe('matching');
  expect(grid()).toBeTruthy();
  expect(screen.queryByTestId('wall', { includeHiddenElements: true })).toBeNull();
});

test('at the end of everything, “See your N saved” opens Saved', async () => {
  const yours = catalogueFor(GARMENTS, 'mens', 'matching');
  await open(yours.map((m) => ({ garmentId: m.id, sizeShown: 'M', liked: true, at })), MENS);
  await press(`See your ${yours.length} saved`);
  expect(screen).toHavePathname('/closet');
});

test('For you is not drawn behind the Fitting room until it is first opened', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  expect(screen.queryByTestId('feed', { includeHiddenElements: true })).toBeNull();
  await act(() => router.navigate('/discover'));
  expect(screen.getByTestId('feed')).toBeTruthy();
});
