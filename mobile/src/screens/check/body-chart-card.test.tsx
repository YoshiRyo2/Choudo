import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import { inchesToCm, parseBodyChartLink, type BodyChartLink } from '@choudo/core/domain/links';

import { BodyChartCard } from './body-chart-card';

const PP_DRESS = 'https://us.princesspolly.com/products/lucky-one-lace-mini-dress-black';
const TYPED: BodyInput = {
  heightCm: 165,
  weightKg: 58,
  bodyType: 'womens',
  overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) },
};
const linkOf = (url: string) => parseBodyChartLink(url) as BodyChartLink;

async function show(url: string, body: BodyInput = TYPED) {
  const onOpenProduct = jest.fn();
  const onEditBody = jest.fn();
  await render(<BodyChartCard link={linkOf(url)} model={estimateBody(body)} onOpenProduct={onOpenProduct} onEditBody={onEditBody} />);
  return { onOpenProduct, onEditBody };
}

const answer = () => within(screen.getByTestId('body-chart-answer'));

test('the sizes the piece is sold in, the suggested one selected, your measurements under it', async () => {
  await show(PP_DRESS);
  const row = within(screen.getByTestId('body-chart-sizes'));
  for (const size of ['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12']) expect(row.getByText(size)).toBeTruthy();
  expect(row.queryByText('US 14')).toBeNull();
  expect(screen.getByTestId('body-chart-size-US 4').props.accessibilityLabel).toBe('US 4, bust, waist, hips');
  expect(screen.getByTestId('body-chart-size-US 4').props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByTestId('body-chart-size-US 2').props.accessibilityState).toEqual({ selected: false });
});

test('“Not a dress?” changes the kind, and the answer uses only what that kind needs', async () => {
  // Bust in US 4, hips in US 10: as a dress the hips decide; as a top only the bust counts.
  await show(PP_DRESS, { ...TYPED, overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(43) } });
  expect(answer().getByText('By Princess Polly’s chart, you’re a US 10')).toBeTruthy();
  expect(answer().getByText('Your hips are in their US 10, your bust and waist are both in their US 4, so US 10.')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Not a dress?' }));
  expect(screen.getByText('What kind of piece is it?')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Top' }));
  expect(answer().getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(answer().getByText('Your bust is in their US 4.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Not a top?' })).toBeTruthy();
});

test('bigger than a regular piece’s sizes: says so and points to the Curve range', async () => {
  await show(PP_DRESS, { ...TYPED, overrides: { chestCm: inchesToCm(45), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) } });
  expect(answer().getByText('Bigger than this piece’s largest size (US 12) by their chart.')).toBeTruthy();
  expect(answer().getByText('Their Curve range goes up to US 20.')).toBeTruthy();
});

test('Open at <brand> opens the cleaned link', async () => {
  const { onOpenProduct } = await show(`${PP_DRESS}?variant=4567&utm_source=ig`);
  await fireEvent.press(screen.getByRole('button', { name: 'Open at Princess Polly' }));
  expect(onOpenProduct).toHaveBeenCalledWith(PP_DRESS);
});
