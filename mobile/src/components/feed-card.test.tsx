import { estimateBody } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import { garmentFeedCard } from '@choudo/core/ui-logic/feedCard';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { colors } from '@/theme';

import { FeedCard, feedCardValue } from './feed-card';

const tee = findGarment('gildan-5000')!;
const name = `${tee.brand} ${tee.name}`;
const card = garmentFeedCard(tee, estimateBody({ heightCm: 175, weightKg: 70, bodyType: 'mens' }), preferenceSpec(null, null));

async function show(more: Partial<Parameters<typeof FeedCard>[0]> = {}) {
  const onOpen = jest.fn();
  const onSave = jest.fn();
  await render(<FeedCard item={tee} card={card} saved={false} onOpen={onOpen} onSave={onSave} height={240} {...more} />);
  return { onOpen, onSave };
}

test('a drawing: your size on the tag, brand, name, fit line and trust word, no price', async () => {
  await show({ card: { ...card, tag: 'M', trust: 'fair' } });
  expect(screen.getByLabelText('M, for you')).toBeTruthy();
  expect(screen.getByText(tee.brand)).toBeTruthy();
  expect(screen.getByText(tee.name)).toBeTruthy();
  expect(screen.getByText(card.line)).toBeTruthy();
  expect(screen.getByText('Fair.')).toHaveStyle({ color: colors.fitWarn });
  expect(screen.queryByText(/\$/)).toBeNull();
});

test('VoiceOver reads the size, the fit line and how far to trust it', () => {
  expect(feedCardValue({ ...card, tag: 'M', line: 'Fits well', trust: 'good' })).toBe('M, for you. Fits well Good.');
});

test('no tag when the card has none', async () => {
  await show({ card: { ...card, tag: null } });
  expect(screen.queryByLabelText(/for you$/)).toBeNull();
});

test('tapping the card opens it; the heart saves it', async () => {
  const { onOpen, onSave } = await show();
  await fireEvent.press(screen.getByRole('button', { name }));
  expect(onOpen).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: `Save ${name}` }));
  expect(onSave).toHaveBeenCalled();
  expect(onOpen).toHaveBeenCalledTimes(1);
});

test('the heart says whether it is saved', async () => {
  await show({ saved: true });
  expect(screen.getByRole('button', { name: `Save ${name}` }).props.accessibilityState).toMatchObject({ selected: true });
});

test('a garment whose odds aren’t worked out yet: its name now, bars where the fit line will be', async () => {
  await show({ card: null });
  expect(screen.getByRole('button', { name })).toBeTruthy();
  expect(screen.getByText(tee.name)).toBeTruthy();
  expect(screen.getByTestId('feed-card-pending')).toBeTruthy();
  expect(screen.queryByText(/^(Good|Fair|Rough guess)\.$/)).toBeNull();
  expect(screen.getByRole('button', { name: `Save ${name}` })).toBeTruthy();
});
