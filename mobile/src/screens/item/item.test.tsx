import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { estimateBody } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import { outboundUrl } from '@choudo/core/domain/links';
import { shopBody } from '@choudo/core/domain/sizes';
import { verdictLine } from '@choudo/core/ui-logic/fitText';
import { brandSizeLine } from '@choudo/core/ui-logic/itemText';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';

import { bustBody, bustM, bustMShop, fakeProduct as product } from '@/tests/fixtures/brand-products';

import { ItemPage, type ItemPageProps } from './index';
import Storage from 'expo-sqlite/kv-store';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';

jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));
const WebBrowser = jest.requireMock('expo-web-browser') as { openBrowserAsync: jest.Mock };

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
/** What the page takes for a body: the fit engine's model, and what a brand's chart goes by. */
const bust = (cm: number) => ({ model: estimateBody(bustBody(cm)), shop: shopBody(bustBody(cm)) });

async function show(more: Partial<ItemPageProps> = {}) {
  const props: ItemPageProps = {
    item: product(1),
    model: bustM,
    shop: bustMShop,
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


/** "How did it fit?" is kept per launch and in storage: each test starts from neither. */
beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

describe('a brand product: how did it fit?', () => {
  const question = () => screen.queryByLabelText('How did the M fit?');

  test('asks nothing until Shop is tapped, then asks how the size Shop named fit', async () => {
    await show();
    expect(question()).toBeNull();
    await fireEvent.press(shop('Shop the M at Edikted'));
    expect(within(question()!).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Too small', 'Just right', 'Too big', 'Didn’t buy it']);
    expect(screen.getByText('Only you see your answer. It stays on this device.')).toBeTruthy();
  });

  test('an answer shows in words with Change, is kept on the phone, and Change asks again', async () => {
    await show();
    await fireEvent.press(shop('Shop the M at Edikted'));
    await fireEvent.press(screen.getByRole('button', { name: 'Too small' }));
    expect(screen.getByText('The M was too small.')).toBeTruthy();
    expect(question()).toBeNull();
    expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.fitFeedback)!)).toEqual([
      expect.objectContaining({ productId: 'edikted:1', size: 'M', answer: 'too-small' }),
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    expect(question()).toBeTruthy();
  });
});

describe('a brand product', () => {
  test('opens on your size: its tag, why, how far to trust it, and where to buy it', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Lace Top 1' })).toBeTruthy();
    expect(picked()).toBe('M');
    expect(tag()).toBe('M, your size');
    expect(screen.getByText(brandSizeLine(product(1), bustMShop, 'M'))).toBeTruthy();
    expect(screen.getByText('Fair confidence, from your measurements.')).toBeTruthy();
    expect(screen.getByText('Based on Edikted’s body chart, not this piece’s own measurements.')).toBeTruthy();
    expect(screen.getByText('Photo: Edikted, shown unchanged')).toBeTruthy();
    expect(screen.getByText('$34.50')).toBeTruthy();
    expect(screen.getByText('Your measurements never leave your device.')).toBeTruthy();
    expect(shop('Shop the M at Edikted')).toBeTruthy();
  });

  test('a kind we can’t size yet: asks for what’s missing, with no size, sizes or suggestions; Shop still works', async () => {
    const skirt = (n: number) => product(n, { kind: 'bottoms' });
    await show({ item: skirt(1), shop: shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } }), candidates: [skirt(2)] });
    expect(screen.getByText('Add your waist or hips')).toBeTruthy();
    expect(tag()).toBeUndefined();
    expect(screen.queryByLabelText('Sizes')).toBeNull();
    expect(screen.queryByText(/confidence|Rough guess|Based on|for you$|fits you/)).toBeNull();
    expect(shop('Shop at Edikted')).toBeTruthy();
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
    await show({ ...bust(104) });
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
