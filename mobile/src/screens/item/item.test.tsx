import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { estimateBody } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import { outboundUrl } from '@choudo/core/domain/links';
import { verdictLine } from '@choudo/core/ui-logic/fitText';
import { brandSizeLine } from '@choudo/core/ui-logic/itemText';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';

import { bustBody, bustM, fakeProduct as product } from '@/tests/fixtures/brand-products';

import { ItemPage, type ItemPageProps } from './index';

jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));
const WebBrowser = jest.requireMock('expo-web-browser') as { openBrowserAsync: jest.Mock };

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const bust = (cm: number) => estimateBody(bustBody(cm));

async function show(more: Partial<ItemPageProps> = {}) {
  const props: ItemPageProps = {
    item: product(1),
    model: bustM,
    preference: preferenceSpec(null, null),
    units: 'metric',
    candidates: [],
    saved: false,
    onToggleSave: jest.fn(),
    onBack: jest.fn(),
    onOpen: jest.fn(),
    onTryOn: jest.fn(),
    onEditBody: jest.fn(),
    showOdds: false,
    showTape: false,
    fitFeedback: undefined,
    onShop: jest.fn(),
    onAnswerFit: jest.fn(),
    onChangeFit: jest.fn(),
    ...more,
  };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ItemPage {...props} />
    </SafeAreaProvider>,
  );
  return props;
}

const tag = () => screen.queryByLabelText(/, (your size|trying on)$/)?.props.accessibilityLabel;
const sizes = () => within(screen.getByLabelText('Sizes'));
const picked = () => sizes().getAllByRole('button').find((b) => b.props.accessibilityState?.selected)!.props.accessibilityLabel;
const pick = (size: string) => fireEvent.press(sizes().getByRole('button', { name: size }));
const shop = (name: string) => screen.getByRole('button', { name });

describe('a brand product: how did it fit?', () => {
  const shopped = { productId: 'edikted:1', size: 'M', shoppedAt: '2026-12-09T07:00:00.000Z' };

  test('asks nothing until Shop is tapped, and hears the size Shop named', async () => {
    const props = await show();
    expect(screen.queryByText('How did the M fit?')).toBeNull();
    fireEvent.press(shop('Shop the M at Edikted'));
    expect(props.onShop).toHaveBeenCalledWith('M');
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalled();
  });

  test('asks how the size fit, then shows the answer with Change', async () => {
    const props = await show({ fitFeedback: shopped });
    const question = screen.getByLabelText('How did the M fit?');
    expect(within(question).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Too small', 'Just right', 'Too big', 'Didn’t buy it']);
    expect(screen.getByText('Only you see your answer. It stays on this device.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Just right' }));
    expect(props.onAnswerFit).toHaveBeenCalledWith('just-right');
  });

  test('an answer shows in words, with Change', async () => {
    const props = await show({ fitFeedback: { ...shopped, answer: 'too-small', answeredAt: '2026-12-10T07:00:00.000Z' } });
    expect(screen.getByText('The M was too small.')).toBeTruthy();
    expect(screen.queryByText('How did the M fit?')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    expect(props.onChangeFit).toHaveBeenCalled();
  });
});

describe('a brand product', () => {
  test('opens on your size: its tag, why, how far to trust it, and where to buy it', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Lace Top 1' })).toBeTruthy();
    expect(picked()).toBe('M');
    expect(tag()).toBe('M, your size');
    expect(screen.getByText(brandSizeLine(product(1), bustM, 'M'))).toBeTruthy();
    expect(screen.getByText(/^Fair confidence/)).toBeTruthy();
    expect(screen.getByText('Photo: Edikted, shown unchanged')).toBeTruthy();
    expect(screen.getByText('$34.50')).toBeTruthy();
    expect(screen.getByText('Your measurements never leave your phone.')).toBeTruthy();
    expect(shop('Shop the M at Edikted')).toBeTruthy();
  });

  test('another size changes the tag, the sentence and the shop button', async () => {
    await show();
    await pick('S');
    expect(tag()).toBe('S, trying on');
    expect(screen.getByText('By their chart, S is too small for your bust.')).toBeTruthy();
    await fireEvent.press(shop('Shop the S at Edikted'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(outboundUrl(product(1)));
  });

  test('a sold-out size: Shop names no size', async () => {
    await show({ item: product(1, { sizesInStock: ['M', 'L'] }) });
    await pick('S, sold out');
    expect(shop('Shop at Edikted')).toBeTruthy();
  });

  test('bigger than it comes in: no tag, why no size is yours, opens on the largest', async () => {
    await show({ model: bust(104) });
    expect(tag()).toBeUndefined();
    expect(picked()).toBe('XL');
    expect(shop('Shop at Edikted')).toBeTruthy();
    expect(screen.getByText('Bigger than this piece’s largest size (XL) by their chart.')).toBeTruthy();
    await pick('S');
    expect(tag()).toBeUndefined();
  });

  test('your size sold out: still the one picked, said once', async () => {
    await show({ item: product(1, { sizesInStock: ['S'] }) });
    expect(picked()).toBe('M, sold out');
    expect(screen.getAllByText(/sold out when we last checked/i)).toHaveLength(1);
    expect(shop('Shop at Edikted')).toBeTruthy();
  });

  test('the measuring tape only in Test mode, and it picks sizes too', async () => {
    await show();
    expect(screen.queryByLabelText(/^Where your/)).toBeNull();
    await screen.unmount();
    await show({ showTape: true });
    await fireEvent.press(within(screen.getByLabelText('Where your bust falls on Edikted’s sizes')).getByRole('button', { name: 'S' }));
    expect(picked()).toBe('S');
  });

  test('up to three others in your size, each opening its own page', async () => {
    const { onOpen } = await show({ candidates: [1, 2, 3, 4, 5].map((n) => product(n)) });
    expect(screen.getByRole('header', { name: 'Also fits you' })).toBeTruthy();
    const others = screen.getAllByRole('button', { name: /^Edikted Lace Top \d, M for you$/ });
    expect(others.map((o) => o.props.accessibilityLabel)).toEqual(['Edikted Lace Top 2, M for you', 'Edikted Lace Top 3, M for you', 'Edikted Lace Top 4, M for you']);
    await fireEvent.press(others[0]!);
    expect(onOpen).toHaveBeenCalledWith(product(2));
  });

  test('no "Also fits you" without any', async () => {
    await show();
    expect(screen.queryByText('Also fits you')).toBeNull();
  });

  test('offers Your size when a measurement is missing', async () => {
    const { onEditBody } = await show({ item: product(1, { kind: 'dress' }) });
    await fireEvent.press(screen.getByRole('button', { name: 'Add your measurement' }));
    expect(onEditBody).toHaveBeenCalledTimes(1);
  });

  test('Back and Save', async () => {
    const { onBack, onToggleSave } = await show({ saved: true });
    const save = screen.getByRole('button', { name: 'Save Edikted Lace Top 1' });
    expect(save.props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(save);
    expect(onToggleSave).toHaveBeenCalledWith('M');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('a catalogue garment', () => {
  const garment = findGarment('gildan-5000')!;
  const model = estimateBody({ heightCm: 175, weightKg: 70, bodyType: 'mens' });
  const odds = garmentOdds(model, garment, preferenceSpec(null, null));
  /** FitReadout's headline for a size ("… in 3XL" may follow it). */
  const headline = (size: string) => screen.getByRole('header', { name: new RegExp(`^${verdictLine(odds, size, garment).headline.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });

  test('opens on the recommended size, with its whole fit, and tries on the picked one', async () => {
    const { onTryOn } = await show({ item: garment, model });
    expect(screen.getByRole('header', { name: garment.name })).toBeTruthy();
    const yours = picked();
    expect(yours).toBe(odds.recommended);
    expect(tag()).toBe(`${yours}, your size`);
    expect(headline(yours)).toBeTruthy();
    expect(screen.queryByText(/^Photo:/)).toBeNull();
    await pick('3XL');
    expect(tag()).toBe('3XL, trying on');
    expect(headline('3XL')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try 3XL in the fitting room' }));
    expect(onTryOn).toHaveBeenCalledWith(garment, '3XL');
  });
});
