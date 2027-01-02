import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { resetWindow, setTextSize } from '@/tests/window';
import { colors, fonts } from '@/theme';

import { HangTag, tagTextScale } from './hang-tag';
import { TagShape } from './tag-shape';

beforeEach(() => setTextSize(1));
afterEach(resetWindow);

const flat = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

test('says the size and its note to VoiceOver: "M, your size"', async () => {
  await render(<HangTag size="M" note="your size" />);
  expect(screen.getByLabelText('M, your size')).toBeTruthy();
});

test('the note is "for you" unless given', async () => {
  await render(<HangTag size="S" />);
  expect(screen.getByLabelText('S, for you')).toBeTruthy();
});

test.each(['card', 'item', 'feed', 'rail'] as const)('%s scale still reads "M, for you"', async (scale) => {
  await render(<HangTag size="M" scale={scale} />);
  expect(screen.getByLabelText('M, for you')).toBeTruthy();
});

test('longer sizes are set smaller, to fit the tag', () => {
  expect(['M', 'XL', '2XL', 'US 4'].map(tagTextScale)).toEqual([1, 0.82, 0.82, 0.62]);
});

test.each([
  ['card', 44, 9, '-5deg'],
  ['item', 70, 11, '4deg'],
] as const)('%s scale: %i pt wide, its note %i pt, leaning', async (scale, width, note, tilt) => {
  await render(<HangTag size="M" scale={scale} />);
  expect(flat(screen.getByLabelText('M, for you'))).toMatchObject({ width, transform: [{ rotate: tilt }] });
  expect(flat(screen.getByText('M'))).toMatchObject({ fontFamily: fonts.displayBold, fontSize: 0.51 * width, color: colors.dark });
  expect(flat(screen.getByText('for you'))).toMatchObject({ fontFamily: fonts.textBold, fontSize: note, color: colors.dark });
});

test('rail scale: 108 pt wide, hanging straight', async () => {
  await render(<HangTag size="US 4" scale="rail" />);
  expect(flat(screen.getByLabelText('US 4, for you'))).toMatchObject({ width: 108, height: (108 * 650) / 480 });
  expect(flat(screen.getByLabelText('US 4, for you')).transform).toBeUndefined();
  expect(flat(screen.getByText('US 4')).fontSize).toBeCloseTo(0.51 * 108 * 0.62);
});

test('feed scale: 86 pt wide, its note 12 pt, hanging straight from its string', async () => {
  await render(<HangTag size="M" scale="feed" />);
  expect(flat(screen.getByLabelText('M, for you')).width).toBe(86);
  expect(flat(screen.getByLabelText('M, for you')).transform).toBeUndefined();
  expect(flat(screen.getByText('for you')).fontSize).toBe(12);
});

test('wall scale: 36 pt wide, hanging straight, the size alone', async () => {
  await render(<HangTag size="M" scale="wall" note="" />);
  expect(flat(screen.getByLabelText('M')).width).toBe(36);
  expect(flat(screen.getByLabelText('M')).transform).toBeUndefined();
  expect(screen.getAllByText(/^/)).toHaveLength(1);
});

test('large text: the whole tag grows with it, up to 1.3 times', async () => {
  setTextSize(3);
  await render(<HangTag size="M" scale="rail" />);
  expect(flat(screen.getByLabelText('M, for you')).width).toBeCloseTo(108 * 1.3);
});

test('the back has the letter, the front doesn’t', async () => {
  const front = await render(<TagShape width={108} />);
  expect(front.queryByTestId('tag-letter')).toBeNull();
  const back = await render(<TagShape width={108} back />);
  expect(back.getByTestId('tag-letter')).toBeTruthy();
});
