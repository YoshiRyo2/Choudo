import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import { inchesToCm, parseBodyChartLink, type BodyChartLink, type BrandProduct } from '@choudo/core/domain/links';
import { brandSizeLine } from '@choudo/core/ui-logic/itemText';

import { bustM, fakeProduct } from '@/tests/fixtures/brand-products';

import { BodyChartCard, type BodyChartCardProps } from './body-chart-card';
import Storage from 'expo-sqlite/kv-store';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';

jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));
const WebBrowser = jest.requireMock('expo-web-browser') as { openBrowserAsync: jest.Mock };

const PP_DRESS = 'https://us.princesspolly.com/products/lucky-one-lace-mini-dress-black';
const OLD_DRESS = 'https://edikted.com/products/old-lace-dress';
const TYPED: BodyInput = {
  heightCm: 165,
  weightKg: 58,
  bodyType: 'womens',
  overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) },
};
const inches = (bust: number, waist: number, hips: number): BodyInput => ({
  ...TYPED,
  overrides: { chestCm: inchesToCm(bust), waistCm: inchesToCm(waist), hipsCm: inchesToCm(hips) },
});
/** All in Edikted's M. */
const ALL_M = inches(34.5, 28, 37.5);
/** Edikted: bust and waist in M, hips between M and L. Princess Polly: all in US 6. */
const SPLIT = inches(35.4, 29, 38.8);

/** FAKE: made-up dresses, sized by the brands' real charts (as the website's tests). */
const dress = (n: number, more: Partial<BrandProduct> = {}): BrandProduct =>
  fakeProduct(n, {
    handle: `lace-dress-${n}`,
    title: `Lace Dress ${n}`,
    url: `https://edikted.com/products/lace-dress-${n}`,
    sizesInStock: ['S', 'M', 'L', 'XL'],
    kind: 'dress',
    ...more,
  });
const PP_SIZES = ['US 0', 'US 2', 'US 4', 'US 6'];
const polly = (n: number, more: Partial<BrandProduct> = {}) =>
  dress(n, { id: `princesspolly:${n}`, chartKey: 'princesspolly', title: `Polly Dress ${n}`, sizes: PP_SIZES, sizesInStock: PP_SIZES, ...more });

const linkOf = (url: string) => parseBodyChartLink(url) as BodyChartLink;

async function show(url: string, body: BodyInput = TYPED, more: Partial<BodyChartCardProps> = {}) {
  const props: BodyChartCardProps = {
    link: linkOf(url),
    model: estimateBody(body),
    candidates: [],
    testing: false,
    onOpenItem: jest.fn(),
    onOpenProduct: jest.fn(),
    onEditBody: jest.fn(),
    ...more,
  };
  await render(<BodyChartCard {...props} />);
  return props;
}

const card = () => within(screen.getByTestId('body-chart-result'));
const tabs = () => within(card().getByLabelText('Sizes')).getAllByRole('button');
const picked = () => tabs().find((t) => t.props.accessibilityState?.selected)!.props.accessibilityLabel;
const pick = (size: string) => fireEvent.press(within(card().getByLabelText('Sizes')).getByRole('button', { name: size }));
const tag = () => card().queryByLabelText(/, (your size|trying on)$/)?.props.accessibilityLabel;
const better = () => screen.queryByTestId('better-fits');
const tiles = () => within(better()!).getAllByRole('button');


/** "How did it fit?" is kept per launch and in storage: each test starts from neither. */
beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

describe('a piece in the catalogue', () => {
  test('Shop here is kept for the piece\'s item page to ask "How did it fit?", not asked on the card', async () => {
    const top = fakeProduct(1);
    await render(
      <BodyChartCard
        link={linkOf(top.url)}
        model={bustM}
        candidates={[top]}
        testing={false}
        onOpenItem={jest.fn()}
        onOpenProduct={jest.fn()}
        onEditBody={jest.fn()}
      />,
    );
    await fireEvent.press(card().getByRole('button', { name: 'Shop the M at Edikted' }));
    expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.fitFeedback)!)).toEqual([expect.objectContaining({ productId: top.id, size: 'M' })]);
    expect(card().queryByLabelText('How did the M fit?')).toBeNull();
  });

  test('the brand’s photo and credit, your size pinned to it, and a sentence for every size', async () => {
    const top = fakeProduct(1);
    await render(
      <BodyChartCard
        link={linkOf(top.url)}
        model={bustM}
        candidates={[fakeProduct(2), top]}
        testing={false}
        onOpenItem={jest.fn()}
        onOpenProduct={jest.fn()}
        onEditBody={jest.fn()}
      />,
    );
    expect(card().getByRole('header', { name: 'Lace Top 1' })).toBeTruthy();
    expect(card().getByLabelText('Edikted Lace Top 1')).toBeTruthy();
    expect(card().getByText('Photo: Edikted, shown unchanged')).toBeTruthy();
    expect(card().getByText('$34.50')).toBeTruthy();
    expect(picked()).toBe('M');
    expect(tag()).toBe('M, your size');
    expect(card().getByText(brandSizeLine(top, bustM, 'M'))).toBeTruthy();

    await fireEvent.press(card().getByRole('button', { name: 'Shop the M at Edikted' }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(expect.stringContaining('https://edikted.com/products/lace-top-1'));

    await pick('L');
    expect(tag()).toBe('L, trying on');
    expect(card().getByText(brandSizeLine(top, bustM, 'L'))).toBeTruthy();
    expect(card().getByRole('button', { name: 'Shop the L at Edikted' })).toBeTruthy();
  });

  test('a style code’s kind comes from the catalogue, so nothing is asked', async () => {
    const coded = dress(1, { handle: 's19743_burgundy' });
    await show('https://edikted.com/collections/mini-dresses/products/s19743_burgundy?variant=1', ALL_M, { candidates: [coded] });
    expect(card().queryByText('What kind of piece is it?')).toBeNull();
    expect(card().getByRole('button', { name: 'Not a dress?' })).toBeTruthy();
  });
});

describe('a piece that isn’t in the catalogue', () => {
  test('no photo or tag, tabs over the chart’s sizes with none sold out, and Open at <brand> to the pasted link', async () => {
    const props = await show(OLD_DRESS, SPLIT, { candidates: [polly(1)] });
    expect(card().queryByText(/^Photo:/)).toBeNull();
    expect(tag()).toBeUndefined();
    expect(tabs().map((t) => t.props.accessibilityLabel)).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    expect(picked()).toBe('L');
    await fireEvent.press(card().getByRole('button', { name: 'Open at Edikted' }));
    expect(props.onOpenProduct).toHaveBeenCalledWith(OLD_DRESS);
    // Other pieces may still fit better.
    expect(better()).not.toBeNull();
  });

  test('the sizes a Princess Polly dress is sold in, opening on yours', async () => {
    await show(PP_DRESS);
    expect(tabs().map((t) => t.props.accessibilityLabel)).toEqual(['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12']);
    expect(picked()).toBe('US 4');
  });

  test('bigger than a regular piece’s sizes: says so, points to the Curve range, and opens on the largest', async () => {
    await show(PP_DRESS, { ...TYPED, overrides: { chestCm: inchesToCm(45), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) } });
    expect(card().getByText('Bigger than this piece’s largest size (US 12) by their chart.')).toBeTruthy();
    expect(card().getByText('Their Curve range goes up to US 20.')).toBeTruthy();
    expect(picked()).toBe('US 12');
  });

  test('Open at <brand> opens the cleaned link', async () => {
    const props = await show(`${PP_DRESS}?variant=4567&utm_source=ig`);
    await fireEvent.press(card().getByRole('button', { name: 'Open at Princess Polly' }));
    expect(props.onOpenProduct).toHaveBeenCalledWith(PP_DRESS);
  });
});

describe('These fit you better', () => {
  test('measurements in different sizes: up to four dresses that fit in one; a tile opens its page', async () => {
    const props = await show(OLD_DRESS, SPLIT, { candidates: [dress(9), ...[1, 2, 3, 4, 5].map((n) => polly(n))] });
    expect(within(better()!).getByRole('header', { name: 'These fit you better' })).toBeTruthy();
    expect(within(better()!).getByText('Similar dresses where your measurements land in one size')).toBeTruthy();
    expect(tiles()).toHaveLength(4);
    expect(within(tiles()[0]!).getByText('US 6 for you')).toBeTruthy();
    await fireEvent.press(tiles()[1]!);
    expect(props.onOpenItem).toHaveBeenCalledWith(polly(2));
  });

  test('not when your measurements are all in one size', async () => {
    await show(OLD_DRESS, ALL_M, { candidates: [polly(1), dress(2)] });
    expect(better()).toBeNull();
    expect(screen.queryByText('These fit you better')).toBeNull();
  });

  test('not when no other piece fits in one size', async () => {
    await show(OLD_DRESS, SPLIT, { candidates: [dress(2)] });
    expect(screen.queryByText('These fit you better')).toBeNull();
  });

  test('not without candidates (a store build without the brand feed)', async () => {
    await show(OLD_DRESS, SPLIT, { candidates: [] });
    expect(screen.queryByText('These fit you better')).toBeNull();
  });

  test('another kind: the size, its sentence and these all follow it, from your size for that kind', async () => {
    const model = estimateBody(inches(30.8, 23.8, 33.8));
    const pasted = dress(1);
    // Edikted: bust and waist below XS, hips in it. Princess Polly: all in US 0.
    await show(pasted.url, inches(30.8, 23.8, 33.8), { candidates: [pasted, polly(1), polly(2, { kind: 'top', title: 'Polly Top' })] });
    expect(card().getByText(/^Your hips are in their XS, /)).toBeTruthy();
    expect(tiles().map((t) => t.props.accessibilityLabel)).toEqual([expect.stringContaining('Polly Dress 1')]);
    await pick('L');

    await fireEvent.press(card().getByRole('button', { name: 'Not a dress?' }));
    await fireEvent.press(card().getByRole('button', { name: 'Top' }));
    expect(picked()).toBe('XS, sold out');
    expect(card().getByText(brandSizeLine({ ...pasted, kind: 'top' }, model, 'XS'))).toBeTruthy();
    expect(card().getByText(/^Your bust is below their smallest size\./)).toBeTruthy();
    expect(tiles().map((t) => t.props.accessibilityLabel)).toEqual([expect.stringContaining('Polly Top')]);
    expect(within(better()!).getByText('Similar tops where your measurements land in one size')).toBeTruthy();
  });
});

test('“Not a dress?” changes the kind, and the answer uses only what that kind needs', async () => {
  // Bust in US 4, hips in US 10: as a dress the hips decide; as a top only the bust counts.
  await show(PP_DRESS, { ...TYPED, overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(43) } });
  expect(card().getByText('By Princess Polly’s chart, you’re a US 10')).toBeTruthy();
  expect(picked()).toBe('US 10');

  await fireEvent.press(card().getByRole('button', { name: 'Not a dress?' }));
  expect(card().getByText('What kind of piece is it?')).toBeTruthy();
  await fireEvent.press(card().getByRole('button', { name: 'Top' }));
  expect(card().getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(picked()).toBe('US 4');
  expect(card().getByRole('button', { name: 'Not a top?' })).toBeTruthy();
});

const TAPE = 'Where your bust, waist and hips fall on Princess Polly’s sizes';

test('no measuring tape outside Test mode', async () => {
  await show(PP_DRESS);
  expect(screen.queryByLabelText(TAPE)).toBeNull();
});

test('the measuring tape in Test mode', async () => {
  await show(PP_DRESS, TYPED, { testing: true });
  expect(screen.getByLabelText(TAPE)).toBeTruthy();
});
