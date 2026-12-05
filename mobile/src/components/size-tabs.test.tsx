import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { SizeTabs } from './size-tabs';

const sizes = ['XS', 'S', 'M', 'L'];

test('a button per size in a Sizes group, the picked one selected', async () => {
  await render(<SizeTabs sizes={sizes} selected="M" soldOut={[]} onSelect={jest.fn()} />);
  const group = within(screen.getByLabelText('Sizes'));
  expect(group.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(sizes);
  expect(group.getByRole('button', { name: 'M' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(group.getByRole('button', { name: 'S' }).props.accessibilityState).toMatchObject({ selected: false });
});

test('a sold-out size can still be picked, and VoiceOver says it is sold out', async () => {
  const onSelect = jest.fn();
  await render(<SizeTabs sizes={sizes} selected="M" soldOut={['XS']} onSelect={onSelect} />);
  await fireEvent.press(screen.getByRole('button', { name: 'XS, sold out' }));
  expect(onSelect).toHaveBeenCalledWith('XS');
  expect(screen.getByText('XS').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ textDecorationLine: 'line-through' })]));
});
