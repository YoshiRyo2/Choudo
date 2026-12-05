import Storage from 'expo-sqlite/kv-store';
import { renderHook } from '@testing-library/react-native';
import generated from '@choudo/core/domain/links/brandProducts.generated.json';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';

import { BRAND_FEED_IN_APP, useBrandProducts } from './brand-feed';

/** A store build has no DEV_TOOLS (so no Test mode switch); the fit-test build does. */
let mockDevTools = false;
jest.mock('@/utils/dev-tools', () => ({
  get DEV_TOOLS() {
    return mockDevTools;
  },
}));

const g = globalThis as { __DEV__?: boolean };
const wasDev = g.__DEV__;

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  g.__DEV__ = false;
  mockDevTools = false;
});

afterEach(() => {
  g.__DEV__ = wasDev;
});

test('the app’s brand products are off until affiliate approval', () => {
  expect(BRAND_FEED_IN_APP).toBe(false);
});

test('a store build (no __DEV__, no Test mode, flag off) shows no brand product', async () => {
  const { result } = await renderHook(() => useBrandProducts());
  expect(result.current).toEqual([]);
});

test('Test mode in the fit-test build shows the generated products, Shopify photos only', async () => {
  mockDevTools = true;
  Storage.setItemSync(STORAGE_KEYS.testMode, 'true');
  const { result } = await renderHook(() => useBrandProducts());
  expect(result.current.length).toBeGreaterThan(0);
  expect(result.current.length).toBeLessThanOrEqual(generated.products.length);
  expect(result.current.every((p) => p.photos.length > 0 && p.photos.every((u) => u.startsWith('https://cdn.shopify.com/')))).toBe(true);
});

test('Test mode stored in a store build (no switch there) still shows none', async () => {
  Storage.setItemSync(STORAGE_KEYS.testMode, 'true');
  const { result } = await renderHook(() => useBrandProducts());
  expect(result.current).toEqual([]);
});

test('development shows them, the same list each render', async () => {
  g.__DEV__ = true;
  const { result, rerender } = await renderHook(() => useBrandProducts());
  const first = result.current;
  expect(first.length).toBeGreaterThan(0);
  await rerender({});
  expect(result.current).toBe(first);
});
