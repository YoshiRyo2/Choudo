import Storage from 'expo-sqlite/kv-store';
import { renderRouter, screen } from 'expo-router/testing-library';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';

/** Where the app opens: For you when it has brand products to show, otherwise Your size. */
let mockDevTools = false;
jest.mock('@/utils/dev-tools', () => ({
  get DEV_TOOLS() {
    return mockDevTools;
  },
}));

const appDir = './src/app';
const g = globalThis as { __DEV__?: boolean };
const wasDev = g.__DEV__;

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  mockDevTools = false;
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 165, weightKg: 59, bodyType: 'womens' }));
});

afterEach(() => {
  g.__DEV__ = wasDev;
});

test('with brand products (development), the app opens on For you', async () => {
  g.__DEV__ = true;
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/discover');
});

test('a store build with the flag off opens on Your size', async () => {
  g.__DEV__ = false;
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/your-size');
});
