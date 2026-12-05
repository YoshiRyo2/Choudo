import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { fonts } from '@/theme';

import { HangTag } from './hang-tag';

const flat = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

test('says the size and its note to VoiceOver: "M, your size"', async () => {
  await render(<HangTag size="M" note="your size" />);
  expect(screen.getByLabelText('M, your size')).toBeTruthy();
});

test('the note is "for you" unless given', async () => {
  await render(<HangTag size="S" />);
  expect(screen.getByLabelText('S, for you')).toBeTruthy();
});

test('card scale: a 20 pt Bodoni size, leaning left', async () => {
  await render(<HangTag size="M" />);
  expect(flat(screen.getByText('M'))).toMatchObject({ fontFamily: fonts.displayBold, fontSize: 20 });
  expect(flat(screen.getByLabelText('M, for you')).transform).toEqual([{ rotate: '-5deg' }]);
});

test('item scale: a 34 pt size, leaning right', async () => {
  await render(<HangTag size="M" note="trying on" scale="item" />);
  expect(flat(screen.getByText('M'))).toMatchObject({ fontFamily: fonts.displayBold, fontSize: 34 });
  expect(flat(screen.getByLabelText('M, trying on')).transform).toEqual([{ rotate: '4deg' }]);
});

test('decorative: hidden from VoiceOver (the screen says it in words)', async () => {
  await render(<HangTag size="?" note="your size" decorative testID="tag" />);
  expect(screen.queryByLabelText('?, your size')).toBeNull();
  expect(screen.getByTestId('tag', { includeHiddenElements: true })).toBeTruthy();
});

test('intro scale (Your size’s first run): semibold, a 12 pt note, no lean of its own', async () => {
  await render(<HangTag size="?" note="your size" scale="intro" />);
  expect(flat(screen.getByText('?'))).toMatchObject({ fontFamily: fonts.displaySemiBold, fontSize: 20 });
  expect(flat(screen.getByText('your size'))).toMatchObject({ fontFamily: fonts.textSemiBold, fontSize: 12 });
  expect(flat(screen.getByLabelText('?, your size')).transform).toBeUndefined();
});
