import Storage from 'expo-sqlite/kv-store';
import { act, renderHook } from '@testing-library/react-native';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { useBody } from './use-body';
import { forgetThisLaunch } from './use-persistent-state';
import { NEW_RECORD, useRecord } from './use-record';
import { useWardrobe } from './use-wardrobe';

const EDIKTED_M = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' } as const;

const store = (record: BodyRecord) => Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(record));
const stored = () => JSON.parse(Storage.getItemSync(STORAGE_KEYS.body)!);

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

test('nothing stored is a new women’s record, the same object each time', async () => {
  const { result, rerender } = await renderHook(() => useRecord());
  expect(result.current[0]).toBe(NEW_RECORD);
  await rerender({});
  expect(result.current[0]).toBe(NEW_RECORD);
  expect(NEW_RECORD).toEqual({ bodyType: 'womens' });
});

test('a damaged record is a new one', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, '{"heightCm": "tall"');
  const { result } = await renderHook(() => useRecord());
  expect(result.current[0]).toBe(NEW_RECORD);
});

test('a new height and weight keep the sizes she wears', async () => {
  store({ bodyType: 'womens', heightCm: 165, weightKg: 59, worn: [EDIKTED_M], overrides: { inseamCm: 76 } });
  const { result } = await renderHook(() => useBody());
  await act(() => result.current[1]({ bodyType: 'womens', heightCm: 170, weightKg: 65 }));
  // The form shows the measurements, so leaving them out is emptying them; it never shows worn sizes.
  expect(stored()).toEqual({ bodyType: 'womens', heightCm: 170, weightKg: 65, worn: [EDIKTED_M] });
});

test('a worn size and a height give a body to fit, though no weight was typed', async () => {
  store({ bodyType: 'womens', heightCm: 165, worn: [EDIKTED_M] });
  const { result } = await renderHook(() => useWardrobe());
  expect(result.current.model).not.toBeNull();
  expect(result.current.body).toBeNull();
});

test('a worn size alone gives a shop body and no body to fit', async () => {
  store({ bodyType: 'womens', worn: [EDIKTED_M] });
  const { result } = await renderHook(() => useWardrobe());
  expect(result.current.model).toBeNull();
  expect(result.current.shop.parts.bust?.source).toBe('worn');
});

test('with nothing stored there are still women’s clothes to show', async () => {
  const { result } = await renderHook(() => useWardrobe());
  expect(result.current.record).toBe(NEW_RECORD);
  expect(result.current.shown.length).toBeGreaterThan(0);
  expect(result.current.shown.every((g) => g.sizing !== 'mens')).toBe(true);
});
