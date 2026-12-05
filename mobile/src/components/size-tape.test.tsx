import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { labelRows, SizeTape } from './size-tape';

const marks = [
  { label: 'bust', at: 2.5 / 6 },
  { label: 'hips', at: 1 },
];

test('a button per size, the picked one selected, a line where each measurement falls', async () => {
  const onSelect = jest.fn();
  await render(<SizeTape brand="Edikted" sizes={['XS', 'S', 'M', 'L', 'XL', 'XXL']} selected="M" marks={marks} onSelect={onSelect} />);
  const tape = within(screen.getByLabelText('Where your bust and hips fall on Edikted’s sizes'));
  expect(tape.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL']);
  expect(tape.getByRole('button', { name: 'M' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getAllByTestId('tape-mark', { includeHiddenElements: true }).map((m) => m.props.style.at(-1).left)).toEqual(['41.67%', '100%']);
  await fireEvent.press(tape.getByRole('button', { name: 'L' }));
  expect(onSelect).toHaveBeenCalledWith('L');
});

test('one measurement "falls"; hips "fall"', async () => {
  await render(<SizeTape brand="Edikted" sizes={['S', 'M']} selected="M" marks={[{ label: 'bust', at: 0.5 }]} onSelect={jest.fn()} />);
  expect(screen.getByLabelText('Where your bust falls on Edikted’s sizes')).toBeTruthy();
});

test('labels close together stack; ones apart share a row', () => {
  const at = (...places: number[]) => places.map((place, i) => ({ label: ['bust', 'waist', 'hips'][i]!, at: place }));
  expect(labelRows(at(0.5, 0.5, 0.9))).toEqual([0, 1, 0]);
  expect(labelRows(at(0.5, 0.5, 0.5))).toEqual([0, 1, 2]);
});
