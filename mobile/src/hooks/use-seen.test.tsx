import { act, renderHook } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from './use-persistent-state';
import { useSeen } from './use-seen';

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

test('the pieces she has seen are kept in order, two at once too, by a function that never changes', async () => {
  const { result } = await renderHook(() => useSeen());
  const [, saw] = result.current;
  await act(async () => {
    saw('edikted:1');
    saw('alo:2');
  });
  expect(result.current[0]()).toEqual(['edikted:1', 'alo:2']);
  expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.seen)!)).toEqual(['edikted:1', 'alo:2']);
  expect(result.current[1]).toBe(saw);
});

test('a damaged list starts empty', async () => {
  Storage.setItemSync(STORAGE_KEYS.seen, '[1, {"id":');
  expect((await renderHook(() => useSeen())).result.current[0]()).toEqual([]);
});
