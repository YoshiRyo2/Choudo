import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { estimateBody, type BodyModel } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment, GARMENTS, publicGarments, type Garment } from '@choudo/core/domain/garments';
import { sizeLine, verdictLine } from '@choudo/core/ui-logic/fitText';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { middleSize } from '@choudo/core/ui-logic/state/outfit';

import { AFFILIATE_PROGRAMS, type BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer, COMMISSION_LINE } from '@choudo/core/ui-logic/brandText';

import { bustM, bustMShop, fakeProduct } from '@/tests/fixtures/brand-products';

import { Liked } from './liked';

const preference = preferenceSpec(null, null);
const top = findGarment('gildan-5000')!;
const bottom = findGarment('fieldline-slim-chino')!;
const jacket = findGarment('port-authority-j317')!;
// Newest first, as likedIds gives them; one garment that has left the catalogue.
const LIKED = [jacket.id, 'garment-that-is-gone', bottom.id, top.id];

async function show(
  likedIds: string[],
  model: BodyModel = estimateBody({ heightCm: 170, weightKg: 65, bodyType: 'mens' }),
  garments: readonly Garment[] = GARMENTS,
  brandProducts: readonly BrandProduct[] = [],
) {
  const props = { onOpen: jest.fn(), onUnlike: jest.fn(), onFolders: jest.fn(), onOpenDiscover: jest.fn(), onCheckLink: jest.fn() };
  await render(
    <Liked askHeight={null} model={model} shop={bustMShop} preference={preference} garments={garments} brandProducts={brandProducts} likedIds={likedIds} folderCount={() => 0} {...props} />,
  );
  return props;
}
const tiles = () => screen.getAllByTestId(/^garment-tile-/).map((t) => t.props.accessibilityLabel);

test('nothing liked yet: the empty state sends you to Discover', async () => {
  const { onOpenDiscover } = await show([]);
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
  expect(screen.getByText('Tap the heart in For you, or swipe right, to keep a garment here.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Browse For you' }));
  expect(onOpenDiscover).toHaveBeenCalled();
});

test('liked garments newest first; one no longer in the catalogue is skipped', async () => {
  await show(LIKED);
  expect(tiles()).toEqual([jacket, bottom, top].map((g) => `${g.brand} ${g.name}`));
  expect(screen.getByText('All 3')).toBeTruthy();
});

test('the filters show one category, or say there are none', async () => {
  await show(LIKED);
  await fireEvent.press(screen.getByText('Bottoms'));
  expect(tiles()).toEqual([`${bottom.brand} ${bottom.name}`]);
  await fireEvent.press(screen.getByText('Dresses'));
  expect(screen.getByText('No liked dresses yet.')).toBeTruthy();
});

test('a store build: a liked sample (Fieldline) is skipped, the real ones stay', async () => {
  await show(LIKED, undefined, publicGarments(GARMENTS, { includeSamples: false }));
  expect(tiles()).toEqual([jacket, top].map((g) => `${g.brand} ${g.name}`));
  expect(screen.getByText('All 2')).toBeTruthy();
});

test('only samples liked: in a store build it is the empty state', async () => {
  await show([bottom.id], undefined, publicGarments(GARMENTS, { includeSamples: false }));
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
});

test('a category with no garments at all gets no filter', async () => {
  await show(LIKED, undefined, GARMENTS.filter((g) => g.category !== 'onepiece'));
  expect(screen.getByText('Bottoms')).toBeTruthy();
  expect(screen.queryByText('Dresses')).toBeNull();
});

test('the heart unlikes; Add to folder opens the picker', async () => {
  const { onUnlike, onFolders } = await show(LIKED);
  await fireEvent.press(screen.getByRole('button', { name: `Unlike ${top.brand} ${top.name}` }));
  expect(onUnlike).toHaveBeenCalledWith(top.id);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Add to folder' })[0]!);
  expect(onFolders).toHaveBeenCalledWith(jacket);
});

describe('tiles fill in one at a time', () => {
  // A body no other test uses: nothing cached.
  const model = estimateBody({ heightCm: 173, weightKg: 71, bodyType: 'mens' });
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('a skeleton until its odds are in, then the size line and verdict', async () => {
    await show([top.id, bottom.id], model);
    expect(screen.getAllByTestId('tile-skeleton')).toHaveLength(2);
    await act(() => jest.advanceTimersToNextTimer());
    expect(screen.getAllByTestId('tile-skeleton')).toHaveLength(1);
    const odds = garmentOdds(model, top, preference);
    const size = odds.recommended ?? middleSize(top);
    expect(screen.getByText(sizeLine(size, odds.recommended !== null))).toBeTruthy();
    expect(screen.getAllByText(verdictLine(odds, size, top).headline).length).toBeGreaterThan(0);
    await act(() => jest.advanceTimersToNextTimer());
    expect(screen.queryAllByTestId('tile-skeleton')).toHaveLength(0);
  });

  test('tapping a tile before its odds are in still opens it', async () => {
    const fresh = estimateBody({ heightCm: 166, weightKg: 61, bodyType: 'mens' });
    const { onOpen } = await show([bottom.id], fresh);
    expect(screen.getAllByTestId('tile-skeleton')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: `${bottom.brand} ${bottom.name}` }));
    expect(onOpen).toHaveBeenCalledWith(bottom);
  });
});

describe('liked brand products', () => {
  // A garment tile's odds would fill in after the test: keep the clock still.
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const lace = fakeProduct(1);
  const dress = fakeProduct(2, { title: 'Slip Dress 2', kind: 'dress' });
  const womens = (ids: string[], products: readonly BrandProduct[] = [lace, dress]) =>
    show(ids, bustM, GARMENTS.filter((g) => g.category !== 'onepiece'), products);

  test('one shows with its photo, your size by the brand’s chart, its own Shop, and opens its item page', async () => {
    const { onOpen } = await womens([lace.id, top.id]);
    expect(tiles()).toEqual(['Edikted Lace Top 1', `${top.brand} ${top.name}`]);
    expect(screen.getAllByLabelText('Edikted Lace Top 1').some((el) => el.props.contentFit === 'cover')).toBe(true);
    expect(screen.getByText(brandAnswer(lace, bustMShop).headline)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Shop at Edikted' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add to folder' })).toHaveLength(1);
    await fireEvent.press(screen.getByTestId(`garment-tile-${lace.id}`));
    expect(onOpen).toHaveBeenCalledWith(lace);
  });

  describe('the commission line', () => {
    const polly = fakeProduct(3, { chartKey: 'princesspolly-letters' });
    afterEach(() => {
      AFFILIATE_PROGRAMS.edikted = null;
    });

    test('no brand has an affiliate program: nothing says commission', async () => {
      await womens([lace.id, polly.id], [lace, polly]);
      expect(screen.getAllByRole('button', { name: /^Shop at/ })).toHaveLength(2);
      expect(screen.queryByText(COMMISSION_LINE)).toBeNull();
    });

    test('under the Shop whose link carries a tag, and only there', async () => {
      // FAKE: made-up ids.
      AFFILIATE_PROGRAMS.edikted = { network: 'awin', publisherId: '1', advertiserId: '2' };
      await womens([polly.id], [lace, polly]);
      expect(screen.queryByText(COMMISSION_LINE)).toBeNull();
      await screen.unmount();
      await womens([lace.id, polly.id], [lace, polly]);
      expect(screen.getAllByText(COMMISSION_LINE)).toHaveLength(1);
    });
  });

  test('the heart unlikes it', async () => {
    const { onUnlike } = await womens([lace.id]);
    await fireEvent.press(screen.getByRole('button', { name: 'Unlike Edikted Lace Top 1' }));
    expect(onUnlike).toHaveBeenCalledWith(lace.id);
  });

  test('a liked product no longer in the generated file is skipped, never a crash', async () => {
    await womens(['edikted:gone', lace.id]);
    expect(tiles()).toEqual(['Edikted Lace Top 1']);
    expect(screen.getByText('All 1')).toBeTruthy();
  });

  test('a liked brand dress brings the Dresses filter, even with no dress in the catalogue', async () => {
    await womens([dress.id, top.id]);
    await fireEvent.press(screen.getByText('Dresses'));
    expect(tiles()).toEqual(['Edikted Slip Dress 2']);
  });

  test('none shown (a store build): a liked one is skipped', async () => {
    await womens([lace.id, top.id], []);
    expect(tiles()).toEqual([`${top.brand} ${top.name}`]);
  });
});
