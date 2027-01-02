import Storage from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import type { BrandProduct } from '@choudo/core/domain/links';
import { shopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, brandTrust } from '@choudo/core/ui-logic/brandText';
import { brandSizeLine } from '@choudo/core/ui-logic/itemText';
import { alsoFits } from '@choudo/core/ui-logic/state/feed';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { useBrandProducts } from '@/links/brand-feed';
import { bustBody, bustMShop } from '@/tests/fixtures/brand-products';

/** Why this size, a sheet over the feed: `/why/<id>`. */
const appDir = './src/app';
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
const sizes = () => within(screen.getByLabelText('Sizes'));
const why = (id: string) => ({ pathname: '/why/[id]', params: { id } }) as const;

/** A real one (development has them) in her size, with others like it. */
let piece: BrandProduct;
let others: BrandProduct[];
beforeAll(async () => {
  const products = (await renderHook(() => useBrandProducts())).result.current;
  piece = products.find((p) => p.chartKey === 'edikted' && p.sizesInStock.includes(brandAnswer(p, bustMShop).size) && alsoFits(p, products, bustMShop).length > 0)!;
  others = alsoFits(piece, products, bustMShop);
});

async function open(href = '/discover') {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(bustBody(87)));
  await renderRouter(appDir, { initialUrl: href });
}

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

test('the piece, every size with hers picked, why, how sure, and Shop', async () => {
  await open();
  await act(() => router.push(why(piece.id)));
  const { size } = brandAnswer(piece, bustMShop);
  expect(screen.getByRole('header', { name: piece.title })).toBeTruthy();
  expect(sizes().getAllByRole('button')).toHaveLength(piece.sizes.length);
  expect(sizes().getByRole('button', { name: `Size ${size}` })).toBeSelected();
  expect(screen.getByText(brandSizeLine(piece, bustMShop, size))).toBeTruthy();
  expect(screen.getByText(new RegExp(`^${brandTrust(piece, bustMShop)!.lead}`))).toBeTruthy();
  expect(screen.getByRole('button', { name: `Shop the ${size} at Edikted` })).toBeTruthy();
});

test('another size says how that one fits', async () => {
  await open();
  await act(() => router.push(why(piece.id)));
  const other = piece.sizes.find((s) => s !== brandAnswer(piece, bustMShop).size)!;
  await act(() => fireEvent.press(sizes().getByRole('button', { name: new RegExp(`^Size ${other}(,|$)`) })));
  expect(screen.getByText(brandSizeLine(piece, bustMShop, other))).toBeTruthy();
});

test('a piece under Also fits you closes the sheet and goes to the feed, with nothing stacked', async () => {
  await open();
  await act(() => router.push(why(piece.id)));
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: / for you$/ })[0]!));
  expect(screen).toHavePathname('/discover');
  expect(screen).toHaveSearchParams({ piece: others[0]!.id });
  expect(router.canDismiss()).toBe(false);
});

test('an id we don’t have closes the sheet, or goes home from a cold start', async () => {
  await open();
  await act(() => router.push(why('nothing:1')));
  expect(screen).toHavePathname('/discover');
  await screen.unmount();
  forgetThisLaunch();
  await open('/why/nothing%3A1');
  expect(screen).toHavePathname('/discover');
});

test('before there are sizes it leads to Your size', async () => {
  await renderRouter(appDir, { initialUrl: `/why/${encodeURIComponent(piece.id)}` });
  expect(screen).toHavePathname('/your-size');
});

test('a kind we can’t size asks for what it needs, in the sheet', async () => {
  const products = (await renderHook(() => useBrandProducts())).result.current;
  const bustOnly = { bodyType: 'womens' as const, overrides: { chestCm: 87 } };
  const pants = products.find((p) => p.kind === 'bottoms' && brandAnswer(p, shopBody(bustOnly)).need)!;
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(bustOnly));
  await renderRouter(appDir, { initialUrl: '/discover' });
  await act(() => router.push(why(pants.id)));
  expect(screen.getByLabelText(/^Hips, /)).toBeTruthy();
  expect(screen.queryByLabelText('Sizes')).toBeNull();
});
