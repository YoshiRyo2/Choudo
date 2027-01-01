import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import type { PieceKind } from '@choudo/core/domain/links';
import type { BodyRecord, WornSize } from '@choudo/core/domain/sizes';

import { resetWindow, setTextSize } from '@/tests/window';

import { ShopSheet } from '.';

jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: jest.fn(() => Promise.resolve()) }));

const M_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
let current: BodyRecord;
const onRemove = jest.fn();

function Sheet({ start, first }: { start: BodyRecord; first: PieceKind }) {
  const [record, setRecord] = useState(start);
  current = record;
  return <ShopSheet shop="edikted" first={first} record={record} onChange={setRecord} onRemove={onRemove} />;
}
const open = (worn: WornSize[] = [], first: PieceKind = 'top') =>
  render(<Sheet start={{ bodyType: 'womens', ...(worn.length > 0 && { worn }) }} first={first} />);
const button = (name: string) => screen.getByRole('button', { name });
const tap = (name: string) => fireEvent.press(button(name));
const picked = (name: string) => button(name).props.accessibilityState.selected;
const fits = () => screen.queryAllByRole('button', { name: /^Fits / }).map((b) => b.props.accessibilityLabel);

beforeEach(() => {
  jest.clearAllMocks();
  setTextSize(1);
});
afterEach(resetWindow);

test.each([
  ['top', ['Tops', 'Bottoms', 'Dresses']],
  ['bottoms', ['Bottoms', 'Tops', 'Dresses']],
] as const)('opened for %s, that comes first', async (first, order) => {
  await open([], first);
  expect(screen.getByRole('header', { name: 'What do you wear at Edikted?' })).toBeTruthy();
  expect(screen.getAllByText(/^(Tops|Bottoms|Dresses)$/).map((t) => t.props.children)).toEqual(order);
});

test('a size saves as just right, with one light tap, then asks how it fits; again takes it back', async () => {
  await open();
  expect(fits()).toEqual([]);
  await tap('M, tops');
  expect(current.worn).toEqual([M_TOP]);
  expect(jest.mocked(Haptics.impactAsync).mock.calls).toEqual([['light']]);
  expect(fits()).toEqual(['Fits just right, tops', 'Fits a bit tight, tops', 'Fits a bit loose, tops']);
  expect([picked('M, tops'), picked('Fits just right, tops')]).toEqual([true, true]);
  await tap('Fits a bit tight, tops');
  expect(current.worn).toEqual([{ ...M_TOP, fit: 'tight' }]);
  await tap('M, tops');
  expect([current, fits()]).toEqual([{ bodyType: 'womens' }, []]);
  expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
});

test('each kind keeps its own', async () => {
  await open([M_TOP]);
  await tap('S, bottoms');
  expect(current.worn).toEqual([M_TOP, { ...M_TOP, kind: 'bottoms', size: 'S' }]);
  expect(picked('M, tops')).toBe(true);
});

test('Remove from your shops removes only the shop: her sizes there are kept', async () => {
  await open([M_TOP]);
  await tap('Remove from your shops');
  expect(onRemove).toHaveBeenCalledTimes(1);
  expect(current.worn).toEqual([M_TOP]);
});
