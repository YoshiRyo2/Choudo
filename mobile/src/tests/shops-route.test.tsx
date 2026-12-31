import Storage from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';

const appDir = './src/app';
const HERS: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
const store = (key: string, value: unknown) => Storage.setItemSync(key, JSON.stringify(value));
const shops = () => JSON.parse(Storage.getItemSync(STORAGE_KEYS.myShops) ?? 'null') as string[] | null;
const press = (name: string) => act(() => fireEvent.press(screen.getByRole('button', { name })));

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

test('her shops with her size at each; a tap saves, Done goes back', async () => {
  store(STORAGE_KEYS.body, HERS);
  store(STORAGE_KEYS.myShops, ['edikted']);
  await renderRouter(appDir, { initialUrl: '/your-size' });
  await act(() => router.push('/shops'));
  expect(screen.getByRole('header', { name: 'Your shops' })).toBeTruthy();
  expect(screen.getByText('Tap to add or remove. The small letters are your size.')).toBeTruthy();
  await press('Alo Yoga, S');
  expect(shops()).toEqual(['edikted', 'alo']);
  await press('Edikted, M');
  expect(shops()).toEqual(['alo']);
  await press('Done');
  expect(screen).toHavePathname('/your-size');
});

test('the sizes are for the clothes she was looking at', async () => {
  store(STORAGE_KEYS.body, { ...HERS, worn: [...HERS.worn!, { shop: 'edikted', kind: 'bottoms', size: 'S', fit: 'right' }] });
  store(STORAGE_KEYS.myShops, ['edikted']);
  await renderRouter(appDir, { initialUrl: '/shops?kind=bottoms' });
  expect(screen.getByRole('button', { name: 'Edikted, S' })).toBeTruthy();
});

test('without sizes it leads to Your size', async () => {
  await renderRouter(appDir, { initialUrl: '/shops' });
  expect(screen).toHavePathname('/your-size');
});

test('men’s clothes have no shops to pick', async () => {
  store(STORAGE_KEYS.body, { bodyType: 'mens', heightCm: 175, weightKg: 70 });
  await renderRouter(appDir, { initialUrl: '/shops' });
  expect(screen.queryByRole('header', { name: 'Your shops' })).toBeNull();
});
