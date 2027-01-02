import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { colors, fonts } from '@/theme';

import { Words } from './words';

const OPTIONS = [
  { value: 'all', label: 'Everything' },
  { value: 'dress', label: 'Dresses' },
  { value: 'under50', label: 'Under $50' },
] as const;

async function show() {
  const onChange = jest.fn();
  await render(<Words label="Filter" value="dress" options={OPTIONS} onChange={onChange} />);
  return onChange;
}
const flat = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
const word = (name: string) => screen.getByRole('button', { name });

test('one button a word, 44 pt tall, the chosen one selected', async () => {
  await show();
  expect(screen.getAllByRole('button')).toHaveLength(3);
  expect(OPTIONS.map(({ label }) => word(label).props.accessibilityState.selected)).toEqual([false, true, false]);
  for (const { label } of OPTIONS) expect(flat(word(label))).toMatchObject({ minHeight: 44, minWidth: 44 });
});

test('pressing another word chooses it; pressing the chosen one does nothing', async () => {
  const onChange = await show();
  await fireEvent.press(word('Dresses'));
  expect(onChange).not.toHaveBeenCalled();
  await fireEvent.press(word('Under $50'));
  expect(onChange.mock.calls).toEqual([['under50']]);
});

test('big words: the chosen one in ink, the others muted', async () => {
  await show();
  expect(flat(screen.getByText('Dresses'))).toMatchObject({ fontFamily: fonts.display, fontSize: 27, color: colors.ink });
  expect(flat(screen.getByText('Everything'))).toMatchObject({ fontFamily: fonts.display, fontSize: 27, color: colors.muted });
});
