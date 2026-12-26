import Storage from 'expo-sqlite/kv-store';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { kv, runMigrations } from './kv';

const body = JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' });

beforeEach(() => {
  Storage.clearSync();
});

test('reads back what it stores', () => {
  kv.setItem('a', '1');
  expect(kv.getItem('a')).toBe('1');
});

test('a removed key reads as null', () => {
  kv.setItem('a', '1');
  kv.removeItem('a');
  expect(kv.getItem('a')).toBeNull();
});

test('runMigrations moves an older body and pre-rename keys to the current ones, once per launch', () => {
  Storage.setItemSync('choudo.body.v2', body);
  Storage.setItemSync('nimbus.units.v1', '"metric"');
  runMigrations();
  expect(Storage.getItemSync(STORAGE_KEYS.body)).toBe(body);
  expect(Storage.getItemSync('choudo.body.v2')).toBeNull();
  expect(Storage.getItemSync(STORAGE_KEYS.units)).toBe('"metric"');
  expect(Storage.getItemSync('nimbus.units.v1')).toBeNull();

  Storage.setItemSync('choudo.body.v2', body);
  runMigrations();
  expect(Storage.getItemSync('choudo.body.v2')).toBe(body);
});
