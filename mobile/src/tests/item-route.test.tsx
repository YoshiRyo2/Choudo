import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { View } from 'react-native';
import type { BrandProduct } from '@choudo/core/domain/links';
import { BODY_CHARTS } from '@choudo/core/domain/links/bodyCharts';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS, type Outfit, type Swipe } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { useBrandProducts } from '@/links/brand-feed';
import { bustBody } from '@/tests/fixtures/brand-products';

/** The item page as a route: opened from Saved and the drawings, Also fits you, Back, and ids it can't find. */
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

async function open(href = '/discover', record: BodyRecord = bustBody(87)) {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(record));
  await renderRouter(appDir, { initialUrl: href });
}

/** A card's brand at the start of its label: brand names can be more than one word ("Alo Yoga", "Oh Polly"). */
const BRAND_PREFIX = new RegExp(`^(?:${[...new Set(Object.values(BODY_CHARTS).map((c) => c.name))].join('|')}) `);

/** Saved, with a piece from Edikted in it (development has the generated products). */
async function openSaved() {
  const piece = (await renderHook(() => useBrandProducts())).result.current.find((p) => p.chartKey === 'edikted')!;
  Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify([{ garmentId: piece.id, sizeShown: 'M', liked: true, at: '2026-11-01T00:00:00.000Z' }]));
  await open('/closet');
  return piece;
}
const openPiece = (piece: BrandProduct) =>
  act(() => fireEvent.press(within(screen.getByTestId('closet')).getByRole('button', { name: `Edikted ${piece.title}` })));

// Jest's View measures nothing by itself, and a photo on Saved's wall opens once it's measured.
const measure = View.prototype.measureInWindow as unknown as jest.Mock<void, [(...rect: number[]) => void]>;
beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  mockDevTools = false;
  measure.mockImplementation((tell) => tell(0, 200, 390, 460));
});

afterEach(() => {
  measure.mockReset();
  g.__DEV__ = wasDev;
});

test('a saved piece opens its item page; Also fits you opens another; Back returns to Saved, not the first item', async () => {
  const piece = await openSaved();
  await openPiece(piece);
  expect(screen).toHavePathname(`/item/${piece.id}`);
  expect(screen.getByRole('header', { name: piece.title })).toBeTruthy();

  const other = screen.getAllByRole('button', { name: / for you$/ })[0]!;
  const otherName = other.props.accessibilityLabel.replace(BRAND_PREFIX, '').replace(/, \S+ for you$/, '');
  await act(() => fireEvent.press(other));
  expect(screen.getByRole('header', { name: otherName })).toBeTruthy();

  await press('Back');
  expect(screen).toHavePathname('/closet');
});

test('saving a drawing on its item page, then Back: the grid is as it was (not rebuilt), the heart filled', async () => {
  await open('/discover', { heightCm: 175, weightKg: 70, bodyType: 'mens' });
  const before = grid().getAllByRole('button', { name: /^Save / }).map((heart) => heart.props.accessibilityLabel);
  const label = before[0]!.replace(/^Save /, '');
  await press(label);
  expect(screen).toHavePathname(expect.stringMatching(/^\/item\//));
  await press(`Save ${label}`);
  await press('Back');
  expect(screen).toHavePathname('/discover');
  expect(grid().getAllByRole('button', { name: /^Save / }).map((heart) => heart.props.accessibilityLabel)).toEqual(before);
  expect(grid().getByRole('button', { name: `Save ${label}` }).props.accessibilityState).toMatchObject({ selected: true });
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
  const piece = await openSaved();
  await openPiece(piece);
  await press(/^Shop /);
  expect(screen.getByRole('header', { name: /^How did (the \S+|it) fit\?$/ })).toBeTruthy();
  await press('Too big');
  expect(read<{ productId: string; answer?: string }[]>(STORAGE_KEYS.fitFeedback)).toEqual([
    expect.objectContaining({ productId: expect.stringMatching(/^edikted:/), answer: 'too-big' }),
  ]);
  expect(screen.getByText(/was too big\.$/)).toBeTruthy();

  await press('Back');
  await openPiece(piece);
  expect(screen.getByText(/was too big\.$/)).toBeTruthy();
});
