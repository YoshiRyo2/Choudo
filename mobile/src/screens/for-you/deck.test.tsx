import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { GestureHandlerRootView, State, type LegacyTapGesture as TapGesture } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { preferenceSpec } from '@choudo/core/domain/fit';
import type { BrandProduct } from '@choudo/core/domain/links';
import { GARMENTS, type Garment } from '@choudo/core/domain/garments';
import { bodyModel, shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS, type Swipe } from '@choudo/core/ui-logic/state/stored';

import { useCatalogue } from '@/hooks/use-catalogue';
import { useCloset } from '@/hooks/use-closet';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { bustBody, fakeProduct } from '@/tests/fixtures/brand-products';

import { DECK_ACTIONS_HEIGHT } from './deck';
import { ForYou, TAB_BAR_HEIGHT, type ForYouProps } from './index';

/** Reduce Motion, as the system reports it (Reanimated's test mode says off). */
let mockReduced = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduced };
});

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 83 } };
const body = bustBody(87);
const top = fakeProduct(1);
const dress = fakeProduct(2, { title: 'Slip Dress 2', kind: 'dress' });
const read = <T,>(key: string): T => JSON.parse(Storage.getItemSync(key)!) as T;
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
/** The card's fly-off (220 ms). */
const flyOff = () => act(() => jest.advanceTimersByTime(220));
const deck = () => within(screen.getByTestId('for-you-deck'));
const topCard = () => screen.queryByTestId('deck-top');

interface HarnessProps {
  brandProducts: readonly BrandProduct[];
  onOpenItem: ForYouProps['onOpenItem'];
  record?: BodyRecord;
  garments?: readonly Garment[];
}
function Harness({ brandProducts, onOpenItem, record = body, garments = [] }: HarnessProps) {
  const closet = useCloset();
  const [catalogue, setCatalogue] = useCatalogue();
  return (
    <ForYou
      catalogue={catalogue}
      onCatalogueChange={setCatalogue}
      model={bodyModel(record)}
      shop={shopBody(record)}
      record={record}
      onRecordChange={jest.fn()}
      preference={preferenceSpec(null, null)}
      units="imperial"
      closet={closet}
      garments={garments}
      brandProducts={brandProducts}
      feedKey={1}
      onOpenItem={onOpenItem}
      onOpenCheck={jest.fn()}
      onOpenYourSize={jest.fn()}
      onOpenSaved={jest.fn()}
    />
  );
}

async function show(brandProducts: readonly BrandProduct[] = [top, dress], record: BodyRecord = body, garments: readonly Garment[] = []) {
  const onOpenItem = jest.fn();
  const element = (
    <SafeAreaProvider initialMetrics={METRICS}>
      <GestureHandlerRootView>
        <Harness brandProducts={brandProducts} onOpenItem={onOpenItem} record={record} garments={garments} />
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
  await render(element);
  return {
    onOpenItem,
    remount: async () => {
      await screen.unmount();
      await render(element);
    },
  };
}

const swipeView = () => press('Swipe');

beforeEach(() => {
  jest.useFakeTimers();
  Storage.clearSync();
  forgetThisLaunch();
  mockReduced = false;
  jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

test('Grid is the default; Swipe shows one piece at a time, with the next peeking behind', async () => {
  await show();
  expect(screen.getByTestId('for-you-grid')).toBeTruthy();
  expect(screen.queryByTestId('for-you-deck')).toBeNull();
  await swipeView();
  expect(screen.queryByTestId('for-you-grid')).toBeNull();
  expect(topCard()!.props.accessibilityLabel).toBe('Edikted Lace Top 1');
  expect(deck().getByLabelText('M, for you')).toBeTruthy();
  expect(deck().getByText('Lace Top 1')).toBeTruthy();
  expect(deck().getByText('Fair.')).toBeTruthy();
  expect(screen.getByTestId('deck-next', { includeHiddenElements: true })).toBeTruthy();
});

test('Save records a like in the size shown, and the next piece comes up', async () => {
  await show();
  await swipeView();
  await press('Save');
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: top.id, sizeShown: 'M', liked: true })]);
  await flyOff();
  expect(topCard()!.props.accessibilityLabel).toBe('Edikted Slip Dress 2');
});

test('Pass records a pass', async () => {
  await show();
  await swipeView();
  await press('Pass');
  await flyOff();
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: top.id, liked: false })]);
  expect(topCard()!.props.accessibilityLabel).toBe('Edikted Slip Dress 2');
});

test('pressing Save twice quickly records one decision', async () => {
  await show();
  await swipeView();
  await press('Save');
  await press('Save');
  await flyOff();
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toHaveLength(1);
  expect(topCard()!.props.accessibilityLabel).toBe('Edikted Slip Dress 2');
});

test('tapping the card opens the piece', async () => {
  const { onOpenItem } = await show();
  await swipeView();
  await act(async () => fireGestureHandler<TapGesture>(getByGestureTestId('swipe-tap'), [{ state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END }]));
  // The gesture hands the tap to React on the next tick.
  await act(() => jest.runOnlyPendingTimers());
  expect(onOpenItem).toHaveBeenCalledWith(top);
});

test('after the last card: the end of the feed, Saved counted; Grid still shows every piece', async () => {
  await show();
  await swipeView();
  await press('Save');
  await flyOff();
  await press('Pass');
  await flyOff();
  expect(topCard()).toBeNull();
  expect(screen.getByRole('header', { name: 'No more garments' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'See your 1 saved' })).toBeTruthy();
  await press('Grid');
  const grid = within(screen.getByTestId('for-you-grid'));
  expect(grid.getByRole('button', { name: 'Edikted Lace Top 1' })).toBeTruthy();
  expect(grid.getByRole('button', { name: 'Edikted Slip Dress 2' })).toBeTruthy();
});

test('saved in Swipe, unsaved in Grid: it doesn’t come back to the deck, and the heart shows unsaved', async () => {
  await show();
  await swipeView();
  await press('Save');
  await flyOff();
  await press('Grid');
  await press('Save Edikted Lace Top 1');
  expect(screen.getByRole('button', { name: 'Save Edikted Lace Top 1' }).props.accessibilityState).toMatchObject({ selected: false });
  await swipeView();
  expect(topCard()!.props.accessibilityLabel).toBe('Edikted Slip Dress 2');
  await press('Pass');
  await flyOff();
  expect(topCard()).toBeNull();
});

test('under Reduce Motion, Save swaps the card at once and VoiceOver hears the next piece', async () => {
  mockReduced = true;
  await show();
  await swipeView();
  await press('Save');
  expect(topCard()!.props.accessibilityLabel).toBe('Edikted Slip Dress 2');
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Edikted Slip Dress 2');
});

test('the switch is remembered on the device', async () => {
  const { remount } = await show();
  await swipeView();
  expect(read('choudo.forYou.view')).toBe('swipe');
  forgetThisLaunch();
  await remount();
  expect(screen.getByTestId('for-you-deck')).toBeTruthy();
});

describe('the deck fits on one screen, Save and Pass in reach', () => {
  const flat = (style: unknown) => StyleSheet.flatten(style as never) as { height: number };
  /** iPhone SE: 375 × 667, a 20 pt status bar, no home indicator. */
  const SE = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };

  test('in Swipe the header is compact: no link row, no Show toggle (Grid keeps them)', async () => {
    await show();
    expect(screen.getByRole('button', { name: 'Paste a link you found on TikTok or IG' })).toBeTruthy();
    await swipeView();
    expect(screen.queryByRole('button', { name: 'Paste a link you found on TikTok or IG' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Show: / })).toBeNull();
  });

  test('on an iPhone SE the photo shrinks so the card and its buttons fit above the tab bar', async () => {
    await render(
      <SafeAreaProvider initialMetrics={SE}>
        <GestureHandlerRootView>
          <Harness brandProducts={[top, dress]} onOpenItem={jest.fn()} />
        </GestureHandlerRootView>
      </SafeAreaProvider>,
    );
    await swipeView();
    const head = 150;
    await act(() => fireEvent(screen.getByTestId('for-you-scroll'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 667 } } }));
    await act(() => fireEvent(screen.getByTestId('for-you-head'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: head } } }));
    const visible = 667 - SE.insets.top - TAB_BAR_HEIGHT - head;
    expect(flat(screen.getByTestId('deck-stack').props.style).height + DECK_ACTIONS_HEIGHT).toBeLessThanOrEqual(visible);
  });
});

test('without a height: the question sits between the header and the card, which keeps its height', async () => {
  const named: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
  const tee = GARMENTS.find((g) => g.id === 'gildan-5000')!;
  await show([], named, [tee]);
  await swipeView();
  expect(screen.getAllByRole('header', { name: 'How tall are you?' })).toHaveLength(1);
  expect(within(screen.getByTestId('for-you-head')).queryByRole('header', { name: 'How tall are you?' })).toBeNull();
  expect(topCard()!.props.accessibilityLabel).toBe(`${tee.brand} ${tee.name}`);
  expect(deck().queryByLabelText(/, for you$/)).toBeNull();
  await press('Save');
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: tee.id, sizeShown: '', liked: true })]);
});
