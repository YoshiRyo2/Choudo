import Storage from 'expo-sqlite/kv-store';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';

// Each tab's root screen, and the Fitting room, mount without crashing in the new look.
const appDir = './src/app';

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 165, weightKg: 60, bodyType: 'womens' }));
  Storage.setItemSync(STORAGE_KEYS.myShops, JSON.stringify(['edikted', 'alo', 'ohpolly']));
});

test.each([
  ['/check', 'Check a link'],
  ['/closet', 'Saved'],
  ['/your-size', 'Your size, shop by shop.'],
] as const)('%s mounts with its title', async (href, title) => {
  await renderRouter(appDir, { initialUrl: href });
  expect(screen).toHavePathname(href);
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
});

test('/discover (For you) mounts once opened', async () => {
  await renderRouter(appDir, { initialUrl: '/check' });
  await act(() => router.navigate('/discover'));
  expect(screen).toHavePathname('/discover');
  expect(screen.getByRole('header', { name: 'For you' })).toBeTruthy();
  expect(screen.getByTestId('for-you-grid')).toBeTruthy();
});

test('the Fitting room mounts, pushed over the tabs', async () => {
  await renderRouter(appDir, { initialUrl: '/check' });
  await act(() => router.push('/fitting-room'));
  expect(screen.getByTestId('stage')).toBeTruthy();
  expect(screen.getByTestId('fitting-room-back')).toBeTruthy();
});
