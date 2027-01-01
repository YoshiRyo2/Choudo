import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { colors } from '@/theme';
import { resetWindow, setTextSize } from '@/tests/window';

import { SizePills } from './size-pills';

const sizes = (count: number, picked?: string) => Array.from({ length: count }, (_, i) => ({ size: `US ${i}`, label: String(i), picked: picked === `US ${i}` }));
const rows = () => screen.getAllByTestId('size-row').map((row) => within(row).getAllByRole('button').length);
const pill = (name: string) => screen.getByRole('button', { name });

beforeEach(() => setTextSize(1));
afterEach(resetWindow);

test.each([
  [5, [5]],
  [8, [4, 4]],
  [11, [6, 5]],
])('%i sizes sit in rows, each as wide as the next', async (count, expected) => {
  await render(<SizePills label="Your top size" sizes={sizes(count)} onPick={() => {}} />);
  expect(rows()).toEqual(expected);
});

test('large text: three to a row', async () => {
  setTextSize(1.6);
  await render(<SizePills label="Your top size" sizes={sizes(11)} onPick={() => {}} />);
  expect(rows()).toEqual([3, 3, 3, 2]);
});

test('each is 52 high; a tap says which, and whether it was hers', async () => {
  const onPick = jest.fn();
  await render(<SizePills label="Your top size" sizes={sizes(5, 'US 2')} onPick={onPick} />);
  expect(StyleSheet.flatten(pill('1').props.style)).toMatchObject({ minHeight: 52 });
  expect(pill('2').props.accessibilityState).toMatchObject({ selected: true });
  expect(pill('1').props.accessibilityState).toMatchObject({ selected: false });
  await fireEvent.press(pill('1'));
  await fireEvent.press(pill('2'));
  expect(onPick.mock.calls).toEqual([['US 1', false], ['US 2', true]]);
});

test('a size never breaks onto two lines', async () => {
  await render(<SizePills label="Your top size" sizes={sizes(5)} onPick={() => {}} />);
  expect(screen.getByText('1').props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
});

test('the picked one is a brand fill with dark text', async () => {
  await render(<SizePills label="Your top size" sizes={sizes(5, 'US 2')} onPick={() => {}} />);
  expect(StyleSheet.flatten(pill('2').props.style)).toMatchObject({ backgroundColor: colors.brand, borderColor: colors.brand });
  expect(StyleSheet.flatten(screen.getByText('2').props.style).color).toBe(colors.dark);
});

test('with a kind, each says it, so two groups on one screen are told apart', async () => {
  await render(<SizePills label="Tops" kind="top" sizes={sizes(2)} onPick={() => {}} />);
  expect(pill('1, tops')).toHaveTextContent('1');
});
