import { estimateBody } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import { shopBody } from '@choudo/core/domain/sizes';
import { brandFeedCard, garmentFeedCard } from '@choudo/core/ui-logic/feedCard';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { bustMShop, fakeProduct } from '@/tests/fixtures/brand-products';
import { colors } from '@/theme';

import { FeedCard, feedCardValue } from './feed-card';

const product = fakeProduct(1);
const card = brandFeedCard(product, bustMShop);

async function show(more: Partial<Parameters<typeof FeedCard>[0]> = {}) {
  const onOpen = jest.fn();
  const onSave = jest.fn();
  await render(<FeedCard item={product} card={card} saved={false} onOpen={onOpen} onSave={onSave} height={240} {...more} />);
  return { onOpen, onSave };
}

test('a brand product: its photo, your size on the tag, brand and price, name, fit line and trust word', async () => {
  expect(card.tag).toBe('M');
  await show();
  // The photo is named as the card is: both say the brand and the name.
  expect(screen.getAllByLabelText('Edikted Lace Top 1').some((el) => el.props.contentFit === 'cover')).toBe(true);
  expect(screen.getByLabelText('M, for you')).toBeTruthy();
  expect(screen.getByText('Edikted')).toBeTruthy();
  expect(screen.getByText('$34.50')).toBeTruthy();
  expect(screen.getByText('Lace Top 1')).toBeTruthy();
  expect(screen.getByText(card.line)).toBeTruthy();
  expect(screen.getByText('Fair.').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ color: colors.fitWarn })]));
});

test('no tag when the card has none', async () => {
  await show({ card: { ...card, tag: null } });
  expect(screen.queryByLabelText(/for you$/)).toBeNull();
});

test('tapping the card opens it; the heart saves it', async () => {
  const { onOpen, onSave } = await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Edikted Lace Top 1' }));
  expect(onOpen).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Save Edikted Lace Top 1' }));
  expect(onSave).toHaveBeenCalled();
  expect(onOpen).toHaveBeenCalledTimes(1);
});

test('the heart says whether it is saved', async () => {
  await show({ saved: true });
  expect(screen.getByRole('button', { name: 'Save Edikted Lace Top 1' }).props.accessibilityState).toMatchObject({ selected: true });
});

test('a kind we can’t size yet: asks for what’s missing, with no tag or confidence word', async () => {
  const skirt = fakeProduct(2, { kind: 'bottoms' });
  const asking = brandFeedCard(skirt, shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } }));
  await show({ item: skirt, card: asking });
  expect(screen.getByText('Add your waist or hips')).toBeTruthy();
  expect(screen.queryByText(/^(Good|Fair|Rough guess)\.$/)).toBeNull();
  expect(screen.queryByTestId('feed-card-pending')).toBeNull();
  expect(screen.queryByLabelText(/for you$/)).toBeNull();
  expect(feedCardValue(asking)).toBe('$34.50 Add your waist or hips');
});

test('a catalogue garment: its drawing or photo, no price', async () => {
  const tee = findGarment('gildan-5000')!;
  const model = estimateBody({ heightCm: 175, weightKg: 70, bodyType: 'mens' });
  const teeCard = garmentFeedCard(tee, model, preferenceSpec(null, null));
  await render(<FeedCard item={tee} card={teeCard} saved={false} onOpen={jest.fn()} onSave={jest.fn()} height={240} />);
  expect(screen.getByRole('button', { name: `${tee.brand} ${tee.name}` })).toBeTruthy();
  expect(screen.queryByText(/\$/)).toBeNull();
});

test('a garment whose odds aren’t worked out yet: its name now, bars where the fit line will be', async () => {
  const tee = findGarment('gildan-5000')!;
  await render(<FeedCard item={tee} card={null} saved={false} onOpen={jest.fn()} onSave={jest.fn()} height={240} />);
  expect(screen.getByRole('button', { name: `${tee.brand} ${tee.name}` })).toBeTruthy();
  expect(screen.getByText(tee.name)).toBeTruthy();
  expect(screen.getByTestId('feed-card-pending')).toBeTruthy();
  expect(screen.queryByText(/^(Good|Fair|Rough guess)\.$/)).toBeNull();
  expect(screen.getByRole('button', { name: `Save ${tee.brand} ${tee.name}` })).toBeTruthy();
});
