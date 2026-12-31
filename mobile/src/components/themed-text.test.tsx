import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { colors } from '@/theme';

import { ThemedText } from './themed-text';
import { Wordmark } from './wordmark';

const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);

test('body text in medium ink by default', async () => {
  await render(<ThemedText>Hi</ThemedText>);
  expect(styleOf('Hi')).toMatchObject({ fontFamily: 'HankenGrotesk_500Medium', fontSize: 16, color: colors.ink });
});

test('headline is Bodoni Moda at 36', async () => {
  await render(<ThemedText variant="headline">Big</ThemedText>);
  expect(styleOf('Big')).toMatchObject({ fontFamily: 'BodoniModa_500Medium', fontSize: 36 });
});

test('muted tone', async () => {
  await render(<ThemedText tone="muted">Quiet</ThemedText>);
  expect(styleOf('Quiet')).toMatchObject({ color: colors.muted });
});

test("the caller's style wins", async () => {
  await render(
    <ThemedText tone="muted" style={{ color: '#000000', fontSize: 20 }}>
      Mine
    </ThemedText>,
  );
  expect(styleOf('Mine')).toMatchObject({ color: '#000000', fontSize: 20, fontFamily: 'HankenGrotesk_500Medium' });
});

test('the wordmark is lowercase Bodoni Moda semibold', async () => {
  await render(<Wordmark />);
  expect(styleOf('choudo')).toMatchObject({ fontFamily: 'BodoniModa_600SemiBold' });
});
