import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { catalogueFor, GARMENTS, type Garment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { bodyModel, shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS, type Swipe } from '@choudo/core/ui-logic/state/stored';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCatalogue } from '@/hooks/use-catalogue';
import { useCloset } from '@/hooks/use-closet';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { bustBody, fakeProduct } from '@/tests/fixtures/brand-products';
import { done, forgetField, type } from '@/tests/typing';

import { ForYou, type ForYouProps } from './index';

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

type Handlers = Pick<ForYouProps, 'onOpenItem' | 'onOpenCheck' | 'onOpenYourSize' | 'onOpenSaved'>;

function Harness({ garments = matching, brandProducts = [top, dress], record: start = body, ...handlers }: Partial<ForYouProps> & Handlers) {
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
      feedKey={1}
      {...handlers}
    />
  );
}

async function show(more: Partial<ForYouProps> = {}, swipes: Swipe[] = []) {
  if (swipes.length) Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify(swipes));
  const handlers = { onOpenItem: jest.fn(), onOpenCheck: jest.fn(), onOpenYourSize: jest.fn(), onOpenSaved: jest.fn() };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <Harness {...handlers} {...more} />
    </SafeAreaProvider>,
  );
  return handlers;
}

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

test('brand products and garments, each with your size on its hang tag when there is one', async () => {
  await show();
  expect(grid().getByRole('button', { name: 'Edikted Lace Top 1' })).toBeTruthy();
  expect(grid().getByRole('button', { name: 'Edikted Slip Dress 2' })).toBeTruthy();
  expect(grid().getAllByLabelText('M, for you').length).toBeGreaterThanOrEqual(2);
  expect(cardOf(matching[0]!)).toBeTruthy();
});

test('the Dresses filter shows dresses only', async () => {
  await show();
  await press('Dresses');
  expect(grid().getByRole('button', { name: 'Edikted Slip Dress 2' })).toBeTruthy();
  expect(grid().queryByRole('button', { name: 'Edikted Lace Top 1' })).toBeNull();
  for (const g of matching) {
    if (g.category === 'onepiece') continue;
    expect(cardOf(g)).toBeNull();
  }
});

test('a filter shows only when it has something', async () => {
  await show({ garments: matching.filter((g) => g.category === 'top'), brandProducts: [top] });
  expect(screen.queryByRole('button', { name: 'Dresses' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Tops' })).toBeTruthy();
});

test('the heart saves in your size, then unsaves', async () => {
  await show();
  const heart = () => screen.getByRole('button', { name: 'Save Edikted Lace Top 1' });
  await act(() => fireEvent.press(heart()));
  expect(heart().props.accessibilityState).toMatchObject({ selected: true });
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: top.id, sizeShown: 'M', liked: true })]);
  await act(() => fireEvent.press(heart()));
  expect(heart().props.accessibilityState).toMatchObject({ selected: false });
  expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: top.id, liked: false })]);
  // Saving doesn't reshuffle the grid: it's still there.
  expect(grid().getByRole('button', { name: 'Edikted Lace Top 1' })).toBeTruthy();
});

test('without brand products (a store build): the catalogue garments only, no brand', async () => {
  await show({ brandProducts: [] });
  expect(cardOf(matching[0]!)).toBeTruthy();
  expect(screen.queryByText('Edikted')).toBeNull();
  expect(screen.queryByText(/Lace Top|Slip Dress/)).toBeNull();
});

test('tapping a card opens it', async () => {
  const { onOpenItem } = await show();
  await press('Edikted Lace Top 1');
  expect(onOpenItem).toHaveBeenCalledWith(top);
});

test('what the sizes rest on opens Your size; the link row opens Check a link', async () => {
  const { onOpenYourSize, onOpenCheck } = await show();
  await press('Sized from your measurements');
  expect(onOpenYourSize).toHaveBeenCalled();
  await press('Paste a link you found on TikTok or IG');
  expect(onOpenCheck).toHaveBeenCalled();
});

test('the Show toggle switches between your sizing and all garments', async () => {
  await show();
  await press('Show: Women’s & unisex');
  expect(read(STORAGE_KEYS.catalogue)).toBe('all');
});

test('24 cards, then Show more', async () => {
  const many: BrandProduct[] = Array.from({ length: 30 }, (_, i) => fakeProduct(100 + i));
  await show({ garments: [], brandProducts: many });
  expect(grid().getAllByRole('button', { name: /^Save / })).toHaveLength(24);
  await press('Show more');
  expect(grid().getAllByRole('button', { name: /^Save / })).toHaveLength(30);
  expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
});

test('a liked piece stays out of a new feed; the end says how many are saved', async () => {
  const at = '2026-11-01T00:00:00.000Z';
  const tees = matching.slice(0, 1);
  await show({ garments: tees, brandProducts: [top] }, [{ garmentId: top.id, sizeShown: 'M', liked: true, at }]);
  expect(grid().queryByRole('button', { name: 'Edikted Lace Top 1' })).toBeNull();
  expect(screen.getByRole('header', { name: 'No more garments' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show all garments' })).toBeTruthy();
  await press('See your 1 saved');
});

test('the end of the feed offers Saved only with something saved', async () => {
  const { onOpenSaved } = await show({ garments: matching.slice(0, 1), brandProducts: [] });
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

  test('it asks once over the pieces: the shop she wears is sized, garments show without a size', async () => {
    await show({ record: named, garments: matching.slice(0, 2), brandProducts: [top] });
    expect(question()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Sized from Edikted' })).toBeTruthy();
    expect(grid().getAllByLabelText(/, for you$/).map((tag) => tag.props.accessibilityLabel)).toEqual(['M, for you']);
    expect(screen.queryByTestId('feed-card-pending')).toBeNull();
    expect(cardOf(matching[0]!)!.props.accessibilityValue.text).toBe('');
  });

  test('nothing to ask when every piece is from the six shops', async () => {
    await show({ record: named, garments: [], brandProducts: [top] });
    expect(question()).toHaveLength(0);
  });

  test('her height fills the garments in where they stand', async () => {
    await show({ record: named, garments: matching.slice(0, 2), brandProducts: [top] });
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
    await show({ record: named, garments: matching.slice(0, 1), brandProducts: [] });
    await press(`Save ${matching[0]!.brand} ${matching[0]!.name}`);
    expect(read<Swipe[]>(STORAGE_KEYS.swipes)).toEqual([expect.objectContaining({ garmentId: matching[0]!.id, sizeShown: '', liked: true })]);
  });
});
