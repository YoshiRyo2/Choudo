import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { bustMShop, fakeProduct } from '@/tests/fixtures/brand-products';

import { BetterFits } from './better-fits';

const top = fakeProduct(1);

test('each piece with its photo, brand, name and your size; a tap opens it', async () => {
  const onOpenItem = jest.fn();
  await render(<BetterFits items={[top]} kind="top" shop={bustMShop} onOpenItem={onOpenItem} />);
  expect(screen.getByRole('header', { name: 'These fit you better' })).toBeTruthy();
  const tile = screen.getByRole('button', { name: 'Edikted Lace Top 1, M for you' });
  expect(within(tile).getByLabelText('Edikted Lace Top 1')).toBeTruthy();
  expect(within(tile).getByText('Edikted')).toBeTruthy();
  expect(within(tile).getByText('Lace Top 1')).toBeTruthy();
  expect(within(tile).getByText('M for you')).toBeTruthy();
  await fireEvent.press(tile);
  expect(onOpenItem).toHaveBeenCalledWith(top);
});

test.each([
  ['top', 'tops'],
  ['dress', 'dresses'],
  ['bottoms', 'bottoms'],
] as const)('%s: similar %s', async (kind, plural) => {
  await render(<BetterFits items={[top]} kind={kind} shop={bustMShop} onOpenItem={jest.fn()} />);
  expect(screen.getByText(`Similar ${plural} where your measurements land in one size`)).toBeTruthy();
});
