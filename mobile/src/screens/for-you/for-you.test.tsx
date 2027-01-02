import Storage from 'expo-sqlite/kv-store';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { catalogueFor, GARMENTS, type Garment } from '@choudo/core/domain/garments';
import { bodyModel, shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS, type Swipe } from '@choudo/core/ui-logic/state/stored';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCatalogue } from '@/hooks/use-catalogue';
import { useCloset } from '@/hooks/use-closet';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { bustBody, fakeProduct } from '@/tests/fixtures/brand-products';
import { done, forgetField, type } from '@/tests/typing';
import { colors } from '@/theme';

import { ForYou, type ForYouProps, type ForYouView } from './index';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 83 } };
const body = bustBody(87);
const preference = preferenceSpec(null, null);
const top = fakeProduct(1);
const dress = fakeProduct(2, { title: 'Slip Dress 2', kind: 'dress' });
const matching = catalogueFor(GARMENTS, 'womens', 'matching');
const read = <T,>(key: string): T => JSON.parse(Storage.getItemSync(key)!) as T;
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
const grid = () => within(screen.getByTestId('for-you-grid'));
const cardOf = (g: Garment) => grid().queryByRole('button', { name: `${g.brand} ${g.name}` });
/** Where there's no feed: the drawings alone. */
const DRAWINGS: Partial<ForYouProps> = { brandProducts: [] };

type Handlers = Pick<ForYouProps, 'onOpenPiece' | 'onOpenItem' | 'onOpenCheck' | 'onOpenYourSize' | 'onOpenSaved' | 'onSeen' | 'onWhy' | 'onAskSize'>;

function Harness({ garments = matching, brandProducts = [top, dress], record: start = body, view: first = 'explore', ...handlers }: Partial<ForYouProps> & Handlers) {
  const [view, setView] = useState<ForYouView>(first);
  const [record, setRecord] = useState(start);
  const closet = useCloset();
  const [catalogue, setCatalogue] = useCatalogue();
  return (
    <ForYou
      catalogue={catalogue}
      onCatalogueChange={setCatalogue}
      model={bodyModel(record)}
      shop={shopBody(record)}
      record={record}
      onRecordChange={setRecord}
      preference={preference}
      units="imperial"
      closet={closet}
      garments={garments}
      brandProducts={brandProducts}
      feed={brandProducts.length > 0 ? { key: 1, pieces: brandProducts, products: brandProducts } : null}
      view={view}
      onView={setView}
      exploreKey={1}
      active
      {...handlers}
    />
  );
}

async function show(more: Partial<ForYouProps> = {}, swipes: Swipe[] = []) {
  if (swipes.length) Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify(swipes));
  const handlers = { onOpenPiece: jest.fn(), onOpenItem: jest.fn(), onOpenCheck: jest.fn(), onOpenYourSize: jest.fn(), onOpenSaved: jest.fn(), onSeen: jest.fn(), onWhy: jest.fn(), onAskSize: jest.fn() };
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <Harness {...handlers} {...more} />
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  return handlers;
}

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

describe('the feed and Explore', () => {
  beforeEach(() => void jest.useFakeTimers());
  afterEach(async () => {
    // Let a tag still swinging stop, or Reanimated waits on a frame from this test's clock.
    await act(async () => jest.advanceTimersByTime(20));
    await cleanup();
    jest.advanceTimersByTime(100);
    jest.useRealTimers();
  });
  const word = (name: string) => screen.getByRole('button', { name });

  test('it opens on the feed, with the two words on solid plum', async () => {
    await show({ view: 'feed' });
    expect(screen.getByTestId('feed')).toBeTruthy();
    expect(screen.queryByTestId('wall', { includeHiddenElements: true })).toBeNull();
    expect(word('For you')).toBeSelected();
    expect(word('Explore')).not.toBeSelected();
    expect(word('For you')).toHaveStyle({ minHeight: 44 });
    expect(screen.getByTestId('for-you-switch')).toHaveStyle({ backgroundColor: colors.bg });
  });

  test('Explore is the wall, and nothing of the drawings’ grid; the feed waits behind it', async () => {
    await show({ view: 'feed' });
    await press('Explore');
    expect(word('Explore')).toBeSelected();
    expect(word('Everything')).toBeSelected();
    expect(word('Edikted Lace Top 1')).toBeTruthy();
    expect(word('Edikted Slip Dress 2')).toBeTruthy();
    expect(screen.queryByTestId('for-you-grid')).toBeNull();
    expect(screen.queryByText(matching[0]!.name)).toBeNull();
    for (const gone of ['All', 'Paste a link you found on TikTok or IG', /^Sized from/, /^Show/, /^Save /]) expect(screen.queryByRole('button', { name: gone })).toBeNull();
    expect(screen.queryByRole('header', { name: 'How tall are you?' })).toBeNull();
    // Still mounted, out of VoiceOver's way.
    expect(screen.queryByTestId('feed')).toBeNull();
    expect(screen.getByTestId('feed', { includeHiddenElements: true })).toBeTruthy();
    await press('For you');
    expect(screen.getByTestId('feed')).toBeTruthy();
    expect(screen.queryByTestId('wall')).toBeNull();
    expect(screen.getByTestId('wall', { includeHiddenElements: true })).toBeTruthy();
  });

  test('pressing Explore while on it goes to the top; coming to it doesn’t', async () => {
    const go = jest.spyOn(ScrollView.prototype, 'scrollTo');
    await show({ view: 'feed' });
    await press('Explore');
    await press('For you');
    await press('Explore');
    expect(go).not.toHaveBeenCalled();
    await press('Explore');
    expect(go.mock.calls).toEqual([[expect.objectContaining({ y: 0 })]]);
    go.mockRestore();
  });

  test('a tap on the status bar never scrolls the wall from behind the feed', async () => {
    const wall = () => screen.getByTestId('wall', { includeHiddenElements: true }).props.scrollsToTop;
    await show();
    expect(wall()).toBe(true);
    await press('For you');
    expect(wall()).toBe(false);
  });

  test('nor while For you isn’t on screen', async () => {
    await show({ active: false });
    expect(screen.getByTestId('wall').props.scrollsToTop).toBe(false);
  });

  test('the wall has the pieces the feed is built from', async () => {
    await show({ feed: { key: 1, pieces: [top], products: [top] }, brandProducts: [top, dress] });
    expect(word('Edikted Lace Top 1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edikted Slip Dress 2' })).toBeNull();
  });

  test('the piece on show is seen when she goes to Explore', async () => {
    const { onSeen } = await show({ view: 'feed' });
    await press('Explore');
    expect(onSeen.mock.calls).toEqual([[top.id]]);
  });

  test('no drawings in the feed', async () => {
    await show({ view: 'feed' });
    expect(screen.queryByText(matching[0]!.name, { includeHiddenElements: true })).toBeNull();
  });

  test('with no brand products at all: the grid alone, and no switch', async () => {
    await show({ view: 'feed', brandProducts: [] });
    expect(cardOf(matching[0]!)).toBeTruthy();
    expect(screen.getByRole('header', { name: 'For you' })).toBeTruthy();
    expect(screen.queryByTestId('for-you-switch')).toBeNull();
  });
});

test('tapping a photo on the wall tells which piece, and where it is', async () => {
  // Jest's View measures nothing by itself.
  const measure = View.prototype.measureInWindow as unknown as jest.Mock<void, [(...rect: number[]) => void]>;
  measure.mockImplementation((tell) => tell(0, 145, 390, 437));
  const { onOpenPiece, onOpenItem } = await show();
  await press('Edikted Lace Top 1');
  expect(onOpenPiece.mock.calls).toEqual([[top, { x: 0, y: 145, width: 390, height: 437 }]]);
  expect(onOpenItem).not.toHaveBeenCalled();
  measure.mockReset();
});

test('the Jackets filter shows jackets only', async () => {
  await show(DRAWINGS);
  await press('Jackets');
  expect(matching.some((g) => g.category === 'outer')).toBe(true);
  for (const g of matching) if (g.category !== 'outer') expect(cardOf(g)).toBeNull();
  expect(cardOf(matching.find((g) => g.category === 'outer')!)).toBeTruthy();
});

test('a filter shows only when it has something', async () => {
  await show({ garments: matching.filter((g) => g.category === 'top'), ...DRAWINGS });
  expect(screen.queryByRole('button', { name: 'Dresses' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Tops' })).toBeTruthy();
});

test('the heart saves a drawing, then unsaves', async () => {
  await show(DRAWINGS);
  const first = matching[0]!;
  const name = `Save ${first.brand} ${first.name}`;
  const heart = () => screen.getByRole('button', { name });
  await press(name);
  expect(heart().props.accessibilityState).toMatchObject({ selected: true });
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: first.id, liked: true })]);
  await press(name);
  expect(heart().props.accessibilityState).toMatchObject({ selected: false });
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: first.id, liked: false })]);
  // Saving doesn't reshuffle the grid: it's still there.
  expect(cardOf(first)).toBeTruthy();
});

test('without brand products (a store build): the catalogue garments only, no brand', async () => {
  await show({ brandProducts: [] });
  expect(cardOf(matching[0]!)).toBeTruthy();
  expect(screen.queryByText('Edikted')).toBeNull();
  expect(screen.queryByText(/Lace Top|Slip Dress/)).toBeNull();
});

test('tapping a card opens it', async () => {
  const { onOpenItem } = await show(DRAWINGS);
  await press(`${matching[0]!.brand} ${matching[0]!.name}`);
  expect(onOpenItem).toHaveBeenCalledWith(matching[0]);
});

test('what the sizes rest on opens Your size; the link row opens Check a link', async () => {
  const { onOpenYourSize, onOpenCheck } = await show(DRAWINGS);
  await press('Sized from your measurements');
  expect(onOpenYourSize).toHaveBeenCalled();
  await press('Paste a link you found on TikTok or IG');
  expect(onOpenCheck).toHaveBeenCalled();
});

test('the Show toggle switches between your sizing and all garments', async () => {
  await show(DRAWINGS);
  await press('Show: Women’s & unisex');
  expect(read(STORAGE_KEYS.catalogue)).toBe('all');
});

test('24 cards, then Show more', async () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ ...matching[0]!, id: `tee-${i}`, name: `Tee ${i}` }));
  await show({ ...DRAWINGS, garments: many });
  expect(grid().getAllByRole('button', { name: /^Save / })).toHaveLength(24);
  await press('Show more');
  expect(grid().getAllByRole('button', { name: /^Save / })).toHaveLength(30);
  expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
});

test('a liked piece stays out of a new feed; the end says how many are saved', async () => {
  const at = '2026-11-01T00:00:00.000Z';
  const [liked, other] = matching;
  await show({ ...DRAWINGS, garments: [liked!, other!] }, [{ garmentId: liked!.id, sizeShown: 'M', liked: true, at }]);
  expect(cardOf(liked!)).toBeNull();
  expect(cardOf(other!)).toBeTruthy();
  expect(screen.getByRole('header', { name: 'No more garments' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show all garments' })).toBeTruthy();
  await press('See your 1 saved');
});

test('the end of the feed offers Saved only with something saved', async () => {
  const { onOpenSaved } = await show({ garments: matching.slice(0, 1), ...DRAWINGS });
  expect(screen.getByRole('header', { name: 'No more garments' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^See your/ })).toBeNull();
  await act(() => fireEvent.press(screen.getByRole('button', { name: `Save ${matching[0]!.brand} ${matching[0]!.name}` })));
  await press('See your 1 saved');
  expect(onOpenSaved).toHaveBeenCalled();
});

describe('without a height', () => {
  const named: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
  const question = () => screen.queryAllByRole('header', { name: 'How tall are you?' });
  const names = () => grid().getAllByRole('button', { name: /^(?!Save )/ }).map((card) => card.props.accessibilityLabel);
  beforeEach(() => {
    jest.useFakeTimers();
    forgetField();
  });
  afterEach(() => jest.useRealTimers());

  test('it asks once over the drawings, which show without a size', async () => {
    await show({ ...DRAWINGS, record: named, garments: matching.slice(0, 2) });
    expect(question()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Sized from Edikted' })).toBeTruthy();
    expect(grid().queryByLabelText(/, for you$/)).toBeNull();
    expect(screen.queryByTestId('feed-card-pending')).toBeNull();
    expect(cardOf(matching[0]!)!.props.accessibilityValue.text).toBe('');
  });

  test('nothing to ask with no drawings', async () => {
    await show({ ...DRAWINGS, record: named, garments: [] });
    expect(question()).toHaveLength(0);
  });

  test('her height fills the garments in where they stand', async () => {
    await show({ ...DRAWINGS, record: named, garments: matching.slice(0, 2) });
    const before = names();
    await type('Feet', '5');
    await type('Inches', '5');
    await done();
    await act(() => jest.runOnlyPendingTimers());
    await act(() => jest.runOnlyPendingTimers());
    expect(question()).toHaveLength(0);
    expect(names()).toEqual(before);
    expect(cardOf(matching[0]!)!.props.accessibilityValue.text).not.toBe('');
  });

  test('a garment saved before then keeps no size', async () => {
    await show({ ...DRAWINGS, record: named, garments: matching.slice(0, 1) });
    await press(`Save ${matching[0]!.brand} ${matching[0]!.name}`);
    expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: matching[0]!.id, sizeShown: '', liked: true })]);
  });
});
