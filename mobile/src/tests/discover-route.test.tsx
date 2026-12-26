import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { catalogueFor, GARMENTS, publicGarments } from '@choudo/core/domain/garments';
import { STORAGE_KEYS, type Swipe } from '@choudo/core/ui-logic/state/stored';

import { useCloset } from '@/hooks/use-closet';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { useBrandProducts } from '@/links/brand-feed';
import { bustBody } from '@/tests/fixtures/brand-products';

/** For you's route: the tab's feed, its header's ways out, and a store build without brand products. */
let mockDevTools = false;
jest.mock('@/utils/dev-tools', () => ({
  get DEV_TOOLS() {
    return mockDevTools;
  },
}));

const appDir = './src/app';
const BODY = bustBody(87);
const matching = catalogueFor(GARMENTS, 'womens', 'matching');
const at = '2026-11-01T00:00:00.000Z';
const read = <T,>(key: string): T => JSON.parse(Storage.getItemSync(key)!) as T;
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
const grid = () => within(screen.getByTestId('for-you-grid'));
const g = globalThis as { __DEV__?: boolean };
const wasDev = g.__DEV__;

async function open(swipes: Swipe[] = []) {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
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

test('in development: brand products and garments, the brand cards with your size on their tags', async () => {
  await open();
  expect(screen.getByRole('header', { name: 'For you' })).toBeTruthy();
  expect(grid().getAllByText('Edikted').length + grid().getAllByText('Princess Polly').length).toBeGreaterThan(0);
  expect(grid().getAllByLabelText(/, for you$/).length).toBeGreaterThan(0);
});

test('a store build (flag off, no Test mode): For you holds the catalogue garments and no brand product', async () => {
  g.__DEV__ = false;
  await open();
  expect(grid().getByRole('button', { name: `${matching[0]!.brand} ${matching[0]!.name}` })).toBeTruthy();
  expect(grid().queryByText(/Edikted|Princess Polly/)).toBeNull();
  expect(screen.queryByRole('button', { name: /^(Edikted|Princess Polly) / })).toBeNull();
});

test('"Sized from …" opens Your size; the link row opens Check a link', async () => {
  await open();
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
  g.__DEV__ = false;
  const shown = publicGarments(GARMENTS, { includeSamples: false });
  const yours = catalogueFor(shown, 'womens', 'matching');
  await open(yours.map((m) => ({ garmentId: m.id, sizeShown: 'M', liked: true, at })));
  expect(screen.getByRole('header', { name: 'No more garments' })).toBeTruthy();
  await press('Show all garments');
  expect(read(STORAGE_KEYS.catalogue)).toBe('all');
  const rest = catalogueFor(shown, 'womens', 'all').filter((m) => !yours.includes(m));
  expect(grid().getByRole('button', { name: `${rest[0]!.brand} ${rest[0]!.name}` })).toBeTruthy();
  while (screen.queryByRole('button', { name: 'Show more' })) await press('Show more');
  await press(`See your ${yours.length} saved`);
  expect(screen).toHavePathname('/closet');
});

test('For you is not drawn behind the Fitting room until it is first opened', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  expect(screen.queryByTestId('for-you-grid')).toBeNull();
  await act(() => router.navigate('/discover'));
  expect(screen.getByTestId('for-you-grid')).toBeTruthy();
});
