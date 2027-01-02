import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { catalogueFor, GARMENTS } from '@choudo/core/domain/garments';
import type { BodyRecord } from '@choudo/core/domain/sizes';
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

test('in development, Explore: brand products and garments, the brand cards with your size on their tags', async () => {
  await open();
  await press('Explore');
  expect(grid().getAllByText('Edikted').length + grid().getAllByText('Princess Polly').length).toBeGreaterThan(0);
  expect(grid().getAllByLabelText(/, for you$/).length).toBeGreaterThan(0);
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

test('"Sized from …" opens Your size; the link row opens Check a link', async () => {
  await open();
  await press('Explore');
  await press(/^Sized from /);
  expect(screen).toHavePathname('/your-size');
  await act(() => router.navigate('/discover'));
  await press('Paste a link you found on TikTok or IG');
  expect(screen).toHavePathname('/check');
});

test('unsaving in Saved brings the piece back when For you is opened again', async () => {
  const closet = await renderHook(() => useCloset());
  const products = (await renderHook(() => useBrandProducts())).result.current;
  // The weekly data decides which Edikted product comes first. Edikted sells each colour as its own
  // product under the same title, so pick a top (the feed is filtered to Tops below) whose title no other
  // Edikted product has: its card's name is then one button, not two.
  const product = products.find(
    (p) =>
      p.chartKey === 'edikted' &&
      p.kind === 'top' &&
      products.filter((q) => q.chartKey === 'edikted' && q.title === p.title).length === 1,
  )!;
  await open([{ garmentId: product.id, sizeShown: 'M', liked: true, at }]);
  await press('Explore');
  expect(screen.queryByRole('button', { name: `Edikted ${product.title}` })).toBeNull();

  await act(() => router.navigate('/closet'));
  await act(() => closet.result.current.unlike(product.id));
  await act(() => router.navigate('/discover'));
  // A fresh feed: unsaved, it's back (as a pass, so after the pieces not seen yet).
  // Your size, drawn under it, has a Tops of its own.
  await act(() => fireEvent.press(within(screen.getByTestId('for-you-scroll')).getByRole('button', { name: 'Tops' })));
  while (screen.queryByRole('button', { name: 'Show more' })) await press('Show more');
  expect(screen.getByRole('button', { name: `Edikted ${product.title}` })).toBeTruthy();
});

test('Show all garments at the end of the feed stores the scope and starts a new feed', async () => {
  // A men's body: the brands' products, all women's, only join the feed with All.
  const yours = catalogueFor(GARMENTS, 'mens', 'matching');
  await open(yours.map((m) => ({ garmentId: m.id, sizeShown: 'M', liked: true, at })), { heightCm: 175, weightKg: 70, bodyType: 'mens' });
  expect(screen.getByRole('header', { name: 'No more garments' })).toBeTruthy();
  await press('Show all garments');
  expect(read(STORAGE_KEYS.catalogue)).toBe('all');
  const rest = catalogueFor(GARMENTS, 'mens', 'all').filter((m) => !yours.includes(m));
  const added = () => grid().queryByRole('button', { name: `${rest[0]!.brand} ${rest[0]!.name}` });
  while (!added() && screen.queryByRole('button', { name: 'Show more' })) await press('Show more');
  expect(added()).toBeTruthy();
});

test('at the end of everything, “See your N saved” opens Saved', async () => {
  const yours = catalogueFor(GARMENTS, 'mens', 'matching');
  await open(yours.map((m) => ({ garmentId: m.id, sizeShown: 'M', liked: true, at })), { heightCm: 175, weightKg: 70, bodyType: 'mens' });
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
