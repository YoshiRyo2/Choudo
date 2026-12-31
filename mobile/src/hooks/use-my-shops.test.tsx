import { act, renderHook } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { useMyShops } from './use-my-shops';
import { forgetThisLaunch } from './use-persistent-state';

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

const shops = async () => (await renderHook(() => useMyShops())).result;

test('null until she is asked, then what she picked, kept for the next launch', async () => {
  const result = await shops();
  expect(result.current[0]).toBeNull();
  await act(async () => result.current[1](['alo', 'edikted']));
  expect(result.current[0]).toEqual(['alo', 'edikted']);
  forgetThisLaunch();
  expect((await shops()).current[0]).toEqual(['alo', 'edikted']);
});

test('a shop this version doesn’t know is skipped; a damaged list reads as never asked', async () => {
  Storage.setItemSync(STORAGE_KEYS.myShops, JSON.stringify(['gone', 'alo']));
  expect((await shops()).current[0]).toEqual(['alo']);
  Storage.setItemSync(STORAGE_KEYS.myShops, '{"alo":');
  expect((await shops()).current[0]).toBeNull();
});
