import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { DeviceEventEmitter, TextInput, type TextInputInstance } from 'react-native';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { bodyModel, shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { defaultSize } from '@choudo/core/ui-logic/state/outfit';
import { EMPTY_OUTFIT, STORAGE_KEYS, type Folder, type SavedOutfit } from '@choudo/core/ui-logic/state/stored';

import ClosetRoute from '@/app/(tabs)/closet';
import ForYouRoute from '@/app/(tabs)/discover';
import RootLayout from '@/app/_layout';
import FitDetailsRoute from '@/app/fit-details';
import FittingRoomRoute from '@/app/fitting-room';
import FolderRoute from '@/app/folder/[id]';
import SaveOutfitRoute from '@/app/save-outfit';
import ShareOutfitRoute from '@/app/share-outfit';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { useRecord } from '@/hooks/use-record';
import { useBrandProducts } from '@/links/brand-feed';
import { scrollOn } from '@/utils/scroll-on';

import { done, field, forgetField, type } from './typing';

// Jest measures nothing, so this only hears what would be scrolled, and how far.
jest.mock('@/utils/scroll-on', () => ({ scrollOn: jest.fn() }));

/** Every screen that fits clothes to her, with only a size she wears stored: no height, no weight. */
const NAMED: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
const HEIGHT = 'Height, centimetres';
const at = '2026-11-01T00:00:00.000Z';
const tee = findGarment('gildan-5000')!;
const outfit: SavedOutfit = { ...EMPTY_OUTFIT, topId: 'gildan-18500', topSize: 'L', id: 'o1', name: 'Weekend', savedAt: at };
const work: Folder = { id: 'f1', name: 'Work', items: [{ kind: 'garment', id: tee.id }, { kind: 'outfit', id: 'o1' }] };
const empty: Folder = { id: 'f2', name: 'Empty', items: [] };
const Home = () => null;
const store = (key: string, value: unknown) => Storage.setItemSync(key, JSON.stringify(value));
const record = () => JSON.parse(Storage.getItemSync(STORAGE_KEYS.body)!) as BodyRecord;
const questions = () => screen.queryAllByRole('header', { name: 'How tall are you?' });
const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
const figure = () => screen.queryByLabelText(/^Mannequin, /);

async function open(initialUrl: string) {
  await renderRouter(
    {
      _layout: RootLayout,
      index: Home,
      discover: ForYouRoute,
      closet: ClosetRoute,
      'folder/[id]': FolderRoute,
      'fitting-room': FittingRoomRoute,
      'fit-details': FitDetailsRoute,
      'save-outfit': SaveOutfitRoute,
      'share-outfit': ShareOutfitRoute,
    },
    { initialUrl },
  );
}
/** For you, once she has gone from women's clothes to men's: only drawings, and no height for them. */
async function openMens() {
  const stored = await renderHook(() => useRecord());
  await open('/discover');
  await act(() => stored.result.current[1]({ bodyType: 'mens' }));
}
async function answer() {
  await type(HEIGHT, '165');
  await done();
}

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  forgetField();
  store(STORAGE_KEYS.body, NAMED);
  store(STORAGE_KEYS.units, 'metric');
  store(STORAGE_KEYS.outfits, [outfit]);
  store(STORAGE_KEYS.folders, [work, empty]);
  store(STORAGE_KEYS.swipes, [{ garmentId: tee.id, sizeShown: 'M', liked: true, at }]);
});

test('the drawings (men’s) say what the sizes rest on and ask once; Explore’s wall asks nothing', async () => {
  await openMens();
  expect(button('Add your size')).toBeTruthy();
  expect(questions()).toHaveLength(1);
  await press(/^Show: /);
  expect(screen.getByTestId('wall').props.automaticallyAdjustKeyboardInsets).toBeUndefined();
  expect(questions()).toHaveLength(0);
});

test('a height typed over the drawings, then All at once: it’s kept, and the feed beside the wall goes by it', async () => {
  await openMens();
  await type(HEIGHT, '165');
  await type('Weight, kilograms', '58');
  await press(/^Show: /);
  expect(record()).toMatchObject({ heightCm: 165, weightKg: 58 });
  await press('For you');
  const pieces = (screen.getByTestId('feed').props.data as (BrandProduct | 'end')[]).filter((piece) => piece !== 'end');
  expect(pieces.length).toBeGreaterThan(0);
  expect(pieces.filter((piece) => !piece.sizesInStock.includes(brandAnswer(piece, shopBody(record())).size))).toEqual([]);
});

test('Saved: Liked asks over the garments; the answer goes in her record with what was there', async () => {
  await open('/closet');
  expect(questions()).toHaveLength(1);
  expect(screen.getByTestId(`garment-tile-${tee.id}`)).toBeTruthy();
  expect(screen.queryByTestId('tile-skeleton')).toBeNull();
  await answer();
  expect(questions()).toHaveLength(0);
  expect(record()).toEqual({ ...NAMED, heightCm: 165 });
});

describe('Saved: the height field and the number pad', () => {
  const scrolled = scrollOn as jest.Mock;
  /** The pad's top is at 561, its bar 44 over that, and 16 clear of the bar. */
  const CLEAR = 561 - 44 - 16;
  const FIELD = { y: 520, height: 24 };
  // Jest's has nothing focused.
  const Input = TextInput as { State: Pick<typeof TextInput.State, 'currentlyFocusedInput'> };
  const state = Input.State;
  const padIs = (event: 'keyboardDidShow' | 'keyboardDidHide') => act(() => void DeviceEventEmitter.emit(event, {}));
  const wall = () => screen.getByTestId('wall').props;
  const KEYBOARD = { automaticallyAdjustKeyboardInsets: true, keyboardShouldPersistTaps: 'handled', keyboardDismissMode: 'on-drag' };

  beforeEach(() => {
    jest.useFakeTimers();
    scrolled.mockClear();
    const input = { measureInWindow: (tell: (...rect: number[]) => void) => tell(0, FIELD.y, 100, FIELD.height) } as unknown as TextInputInstance;
    Input.State = { currentlyFocusedInput: () => input };
  });
  afterEach(() => {
    Input.State = state;
    jest.useRealTimers();
  });
  /** Saved with a brand's piece in it, so the drawing is under the wall. */
  async function openWall() {
    const piece = (await renderHook(() => useBrandProducts())).result.current[0]!;
    store(STORAGE_KEYS.swipes, [tee.id, piece.id].map((garmentId) => ({ garmentId, sizeShown: 'M', liked: true, at })));
    await open('/closet');
  }

  test('under the wall, a field the pad’s bar would cover is scrolled clear of it', async () => {
    await openWall();
    await type(HEIGHT, '165');
    await padIs('keyboardDidShow');
    expect(scrolled.mock.calls).toEqual([[expect.objectContaining({ scrollTo: expect.any(Function) }), FIELD.y + FIELD.height - CLEAR, true]]);
  });

  test('so is one over the drawings alone', async () => {
    await open('/closet');
    await type(HEIGHT, '165');
    await padIs('keyboardDidShow');
    expect(scrolled.mock.calls).toEqual([[expect.objectContaining({ scrollTo: expect.any(Function) }), FIELD.y + FIELD.height - CLEAR, true]]);
  });

  test('the wall makes room for the pad while it asks, and until the pad has gone', async () => {
    await openWall();
    expect(wall()).toMatchObject(KEYBOARD);
    await type(HEIGHT, '165');
    await padIs('keyboardDidShow');
    await done();
    expect(questions()).toHaveLength(0);
    // iOS takes the room back as the pad goes, but only if it's still told to.
    expect(wall()).toMatchObject(KEYBOARD);
    await padIs('keyboardDidHide');
    for (const prop of Object.keys(KEYBOARD)) expect(wall()[prop]).toBeUndefined();
  });
});

test('Saved: Outfits asks once in place of the figures; what needs a figure waits', async () => {
  await open('/closet');
  await press('Outfits');
  expect(questions()).toHaveLength(1);
  expect(figure()).toBeNull();
  expect(screen.getByText('Weekend')).toBeTruthy();
  for (const name of ['Open', 'In 1 folder', 'Delete']) expect(button(name)).toBeTruthy();
  expect(button('Share')).toBeNull();
  expect(button('Save outfit')).toBeNull();
  await answer();
  expect(figure()).toBeTruthy();
  expect(button('Share')).toBeTruthy();
  expect(button('Save outfit')).toBeTruthy();
});

test('Saved: Outfits with none saved, and Folders, ask nothing', async () => {
  store(STORAGE_KEYS.outfits, []);
  await open('/closet');
  await press('Outfits');
  expect(screen.getByText(/^No saved outfits yet/)).toBeTruthy();
  expect(questions()).toHaveLength(0);
  await press('Folders');
  expect(questions()).toHaveLength(0);
});

test('a folder asks once at the top, with no figures; a garment in it opens its details with no size made up', async () => {
  await open('/folder/f1');
  expect(questions()).toHaveLength(1);
  expect(screen.getByText('Weekend')).toBeTruthy();
  expect(figure()).toBeNull();
  await press(`${tee.brand} ${tee.name}`);
  expect(screen).toHavePathname('/fit-details');
  expect(screen.getByRole('header', { name: tee.name })).toBeTruthy();
});

test('a folder: her height brings the figures', async () => {
  await open('/folder/f1');
  await answer();
  expect(questions()).toHaveLength(0);
  expect(figure()).toBeTruthy();
});

test('an empty folder asks nothing', async () => {
  await open('/folder/f2');
  expect(screen.getByText(/^Nothing here yet/)).toBeTruthy();
  expect(questions()).toHaveLength(0);
});

test('the Fitting room: the way back, the units, Your size and the question; then the room', async () => {
  await open('/fitting-room');
  expect(screen.getByTestId('fitting-room-back')).toBeTruthy();
  expect(button('cm')).toBeTruthy();
  expect(button('Your size')).toBeTruthy();
  expect(questions()).toHaveLength(1);
  expect(figure()).toBeNull();
  expect(screen.queryByTestId('carousel-track')).toBeNull();
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(button('Save outfit')).toBeNull();
  await answer();
  expect(questions()).toHaveLength(0);
  expect(figure()).toBeTruthy();
  expect(screen.getByTestId('carousel-track')).toBeTruthy();
  expect(button('Save outfit')).toBeTruthy();
});

test('Fit details with no size: the question, then the size suggested for her', async () => {
  const larger: BodyRecord = { ...NAMED, worn: [{ ...NAMED.worn![0]!, size: 'XL' }] };
  store(STORAGE_KEYS.body, larger);
  await open(`/fit-details?garmentId=${tee.id}&from=browse`);
  expect(screen.getByRole('header', { name: tee.name })).toBeTruthy();
  expect(questions()).toHaveLength(1);
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(button(/in the fitting room$/)).toBeNull();
  await answer();
  const size = defaultSize(bodyModel({ ...larger, heightCm: 165 })!, tee, preferenceSpec(null, null));
  expect(size).not.toBe(tee.sizes[0]!.label);
  expect(button(`Try ${size} in the fitting room`)).toBeTruthy();
});

test('Fit details of a garment that’s gone still closes', async () => {
  await open('/fit-details?garmentId=nothing&from=browse');
  expect(screen).toHavePathname('/');
});

test.each(['/save-outfit', '/share-outfit?id=o1'])('%s has no figure to show: it closes', async (url) => {
  await open(url);
  expect(screen).toHavePathname('/');
});

test('Test mode: a weight worked back isn’t recorded; the panel asks for both first', async () => {
  store(STORAGE_KEYS.body, { ...NAMED, heightCm: 165 });
  store(STORAGE_KEYS.testMode, true);
  await open('/fitting-room');
  expect(figure()).toBeTruthy();
  expect(questions()).toHaveLength(1);
  expect(screen.queryByText('Test mode')).toBeNull();
  await type('Weight, kilograms', '60');
  await done();
  expect(questions()).toHaveLength(0);
  expect(screen.getByText('Test mode')).toBeTruthy();
  expect(record()).toEqual({ ...NAMED, heightCm: 165, weightKg: 60 });
});
