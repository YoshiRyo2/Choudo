import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { State, type LegacyTapGesture as TapGesture } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { BODY_CHARTS } from '@choudo/core/domain/links/bodyCharts';
import { STORAGE_KEYS, type Outfit, type Swipe } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { useBrandProducts } from '@/links/brand-feed';
import { bustBody } from '@/tests/fixtures/brand-products';

/** The item page as a route: opened from For you, Also fits you, Back, and ids it can't find. */
let mockDevTools = false;
jest.mock('@/utils/dev-tools', () => ({
  get DEV_TOOLS() {
    return mockDevTools;
  },
}));
jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));

const appDir = './src/app';
const read = <T,>(key: string): T => JSON.parse(Storage.getItemSync(key)!) as T;
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
const grid = () => within(screen.getByTestId('for-you-grid'));
const g = globalThis as { __DEV__?: boolean };
const wasDev = g.__DEV__;

async function open(href = '/discover') {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(bustBody(87)));
  await renderRouter(appDir, { initialUrl: href });
}

/** A card's brand at the start of its label: brand names can be more than one word ("Alo Yoga", "Oh Polly"). */
const BRAND_PREFIX = new RegExp(`^(?:${[...new Set(Object.values(BODY_CHARTS).map((c) => c.name))].join('|')}) `);

/** The first Edikted card in the grid (development has the generated products). */
const firstBrandCard = () => grid().getAllByRole('button', { name: /^Edikted / }).find((b) => !b.props.accessibilityLabel.startsWith('Save'))!;

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  mockDevTools = false;
});

afterEach(() => {
  g.__DEV__ = wasDev;
});

test('a card opens its item page; Also fits you opens another; Back returns to For you, not the first item', async () => {
  await open();
  const card = firstBrandCard();
  const name = card.props.accessibilityLabel.replace(/^Edikted /, '');
  await act(() => fireEvent.press(card));
  expect(screen).toHavePathname(expect.stringMatching(/^\/item\//));
  expect(screen.getByRole('header', { name })).toBeTruthy();

  const other = screen.getAllByRole('button', { name: / for you$/ })[0]!;
  const otherName = other.props.accessibilityLabel.replace(BRAND_PREFIX, '').replace(/, \S+ for you$/, '');
  await act(() => fireEvent.press(other));
  expect(screen.getByRole('header', { name: otherName })).toBeTruthy();

  await press('Back');
  expect(screen).toHavePathname('/discover');
  expect(screen.getByTestId('for-you-grid')).toBeTruthy();
});

test('saving on the item page, then Back: For you is as it was (not rebuilt), the heart filled', async () => {
  await open();
  await press('Show more');
  const before = grid().getAllByRole('button', { name: /^Save / }).length;
  const card = firstBrandCard();
  const label = card.props.accessibilityLabel;
  await act(() => fireEvent.press(card));
  await press(`Save ${label}`);
  await press('Back');
  expect(screen).toHavePathname('/discover');
  expect(grid().getAllByRole('button', { name: /^Save / })).toHaveLength(before);
  expect(grid().getByRole('button', { name: `Save ${label}` }).props.accessibilityState).toMatchObject({ selected: true });
});

test('Back from an item opened in Swipe returns to Swipe, on the same card', async () => {
  await open();
  await press('Swipe');
  const top = screen.getByTestId('deck-top').props.accessibilityLabel;
  await act(async () => fireGestureHandler<TapGesture>(getByGestureTestId('swipe-tap'), [{ state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END }]));
  await act(() => jest.runOnlyPendingTimers());
  expect(screen).toHavePathname(expect.stringMatching(/^\/item\//));
  await press('Back');
  expect(screen).toHavePathname('/discover');
  expect(screen.getByTestId('deck-top').props.accessibilityLabel).toBe(top);
});

test('Save on the item page saves it in the size shown', async () => {
  const products = (await renderHook(() => useBrandProducts())).result.current;
  const product = products.find((p) => p.chartKey === 'edikted')!;
  await open(`/item/${encodeURIComponent(product.id)}`);
  await press(`Save Edikted ${product.title}`);
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: product.id, liked: true })]);
});

test('a garment: Try … in the fitting room wears it and opens the Fitting room', async () => {
  await open('/item/gildan-5000');
  await press(/^Try \S+ in the fitting room$/);
  expect(screen).toHavePathname('/fitting-room');
  expect(read<Outfit>(STORAGE_KEYS.outfit)).toMatchObject({ topId: 'gildan-5000' });
});

test('an id it can’t find goes back without crashing; on a cold start, home', async () => {
  await open();
  await act(() => router.push({ pathname: '/item/[id]', params: { id: 'nothing:1' } }));
  expect(screen).toHavePathname('/discover');
  await screen.unmount();
  forgetThisLaunch();
  await open('/item/nothing%3A1');
  expect(screen).toHavePathname('/discover');
});

test('a store build: a brand product’s page isn’t there (home is Your size)', async () => {
  g.__DEV__ = false;
  await open('/item/edikted%3A11261568417959');
  expect(screen).toHavePathname('/your-size');
});

test('Shop, then "How did it fit?": the answer is kept on the phone and shows again on the next visit', async () => {
  await open();
  await act(() => fireEvent.press(firstBrandCard()));
  await press(/^Shop /);
  expect(screen.getByRole('header', { name: /^How did (the \S+|it) fit\?$/ })).toBeTruthy();
  await press('Too big');
  expect(read<{ productId: string; answer?: string }[]>(STORAGE_KEYS.fitFeedback)).toEqual([
    expect.objectContaining({ productId: expect.stringMatching(/^edikted:/), answer: 'too-big' }),
  ]);
  expect(screen.getByText(/was too big\.$/)).toBeTruthy();

  await press('Back');
  await act(() => fireEvent.press(firstBrandCard()));
  expect(screen.getByText(/was too big\.$/)).toBeTruthy();
});
