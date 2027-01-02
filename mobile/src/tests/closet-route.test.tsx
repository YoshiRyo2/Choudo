import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderHook, renderRouter, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Alert, View, type AlertButton } from 'react-native';
import { catalogueFor, findGarment, GARMENTS } from '@choudo/core/domain/garments';
import { buildFeed } from '@choudo/core/ui-logic/state/feed';
import { EMPTY_OUTFIT, STORAGE_KEYS, type Folder, type Outfit, type SavedOutfit } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { useBrandProducts } from '@/links/brand-feed';

const appDir = './src/app';
const matching = catalogueFor(GARMENTS, 'mens', 'matching');
const read = <T,>(key: string, fallback: T): T => {
  const raw = Storage.getItemSync(key);
  return raw === null ? fallback : (JSON.parse(raw) as T);
};
const press = (name: string) => act(() => fireEvent.press(screen.getByRole('button', { name })));
/** In the Closet only (the Fitting room, mounted behind it, has a Save outfit button too). */
const pressInCloset = (name: string) => act(() => fireEvent.press(within(screen.getByTestId('closet')).getByRole('button', { name })));
const go = (href: '/fitting-room' | '/discover' | '/closet') => act(() => router.navigate(href));

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 170, weightKg: 65, bodyType: 'mens' }));
});

test('the Closet draws nothing until it is first opened', async () => {
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  expect(screen.queryByText('Nothing on your rail yet')).toBeNull();
  await go('/closet');
  expect(screen.getByText('Nothing on your rail yet')).toBeTruthy();
});

test('saved in For you, it shows in Liked; unliked there, it is back in For you', async () => {
  const first = buildFeed(matching, [])[0]!;
  const inGrid = () => within(screen.getByTestId('for-you-grid'));
  await renderRouter(appDir, { initialUrl: '/discover' });
  await act(() => fireEvent.press(inGrid().getByRole('button', { name: `Save ${first.brand} ${first.name}` })));
  await go('/closet');
  // For you stays mounted behind: look in Saved.
  expect(within(screen.getByTestId('closet')).getByRole('button', { name: `${first.brand} ${first.name}` })).toBeTruthy();

  await pressInCloset(`Unlike ${first.brand} ${first.name}`);
  expect(screen.getByText('Nothing on your rail yet')).toBeTruthy();
  await go('/discover');
  expect(inGrid().getByRole('button', { name: `${first.brand} ${first.name}` })).toBeTruthy();
  expect(inGrid().getByRole('button', { name: `Save ${first.brand} ${first.name}` }).props.accessibilityState).toMatchObject({ selected: false });
});

describe('a saved brand piece', () => {
  // Jest's View measures nothing by itself.
  const measure = View.prototype.measureInWindow as unknown as jest.Mock<void, [(...rect: number[]) => void]>;
  beforeEach(() => measure.mockImplementation((tell) => tell(0, 200, 390, 460)));
  afterEach(() => measure.mockReset());

  const at = '2026-11-01T00:00:00.000Z';
  const photos = () => within(within(screen.getByTestId('closet')).getByTestId('wall')).getAllByRole('button', { name: /^Edikted / });

  test('opens its page, where the heart takes it out; Back is the same wall without it', async () => {
    const products = (await renderHook(() => useBrandProducts())).result.current.filter((p) => p.chartKey === 'edikted').slice(0, 3);
    const names = products.map((p) => `Edikted ${p.title}`);
    Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 87 } }));
    // Stored newest first.
    Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify(products.map((p) => ({ garmentId: p.id, sizeShown: 'M', liked: true, at }))));
    await renderRouter(appDir, { initialUrl: '/closet' });
    expect(photos().map((t) => t.props.accessibilityLabel)).toEqual(names);
    const wall = within(screen.getByTestId('closet')).getByTestId('wall');

    await act(() => fireEvent.press(photos()[1]!));
    expect(screen).toHavePathname(`/item/${products[1]!.id}`);
    expect(screen.getByRole('header', { name: products[1]!.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Shop / })).toBeTruthy();
    await press(`Save ${names[1]}`);
    await press('Back');
    expect(screen).toHavePathname('/closet');
    expect(photos().map((t) => t.props.accessibilityLabel)).toEqual([names[0], names[2]]);
    expect(within(screen.getByTestId('closet')).getByTestId('wall')).toBe(wall);
  });
});

test('a liked garment opens its item page', async () => {
  Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify([{ garmentId: 'gildan-5000', sizeShown: 'M', liked: true, at: '2026-11-01T00:00:00.000Z' }]));
  await renderRouter(appDir, { initialUrl: '/closet' });
  const tee = findGarment('gildan-5000')!;
  await pressInCloset(`${tee.brand} ${tee.name}`);
  expect(screen).toHavePathname('/item/gildan-5000');
});

test('the tab is titled Saved, and VoiceOver calls its switcher Saved section', async () => {
  await renderRouter(appDir, { initialUrl: '/closet' });
  expect(screen.getByRole('header', { name: 'Saved' })).toBeTruthy();
  expect(screen.getByLabelText('Saved section')).toBeTruthy();
  expect(screen.queryByLabelText('Closet section')).toBeNull();
});

test('Find something goes to For you', async () => {
  await renderRouter(appDir, { initialUrl: '/closet' });
  await press('Find something');
  expect(screen).toHavePathname('/discover');
});

describe('a store build, with no For you', () => {
  const g = globalThis as { __DEV__?: boolean };
  const wasDev = g.__DEV__;
  beforeEach(() => {
    g.__DEV__ = false;
  });
  afterEach(() => {
    g.__DEV__ = wasDev;
  });

  test('an empty Saved offers Check a link instead, and never mentions For you', async () => {
    await renderRouter(appDir, { initialUrl: '/closet' });
    expect(screen.getByText('Nothing liked yet')).toBeTruthy();
    expect(screen.queryByText(/For you/)).toBeNull();
    await pressInCloset('Check a link');
    expect(screen).toHavePathname('/check');
  });
});

describe('Outfits', () => {
  const saved: SavedOutfit = { ...EMPTY_OUTFIT, topId: 'gildan-5000', topSize: 'S', id: 'o1', name: 'Weekend', savedAt: '2026-11-01T00:00:00.000Z' };
  const showOutfits = async () => {
    await renderRouter(appDir, { initialUrl: '/closet' });
    await act(() => fireEvent.press(screen.getByText('Outfits')));
  };

  test('Save outfit saves what is on as the next Outfit N', async () => {
    await showOutfits();
    await pressInCloset('Save outfit');
    expect(read<SavedOutfit[]>(STORAGE_KEYS.outfits, []).map((o) => o.name)).toEqual(['Outfit 1']);
    expect(screen.getByRole('header', { name: 'Outfit 1' })).toBeTruthy();
  });

  test('Open wears the outfit and lands on the Fitting room', async () => {
    Storage.setItemSync(STORAGE_KEYS.outfits, JSON.stringify([saved]));
    Storage.setItemSync(STORAGE_KEYS.outfit, JSON.stringify({ ...EMPTY_OUTFIT, topId: 'gildan-5000', topSize: 'L' }));
    await showOutfits();
    await press('Open');
    expect(screen).toHavePathname('/fitting-room');
    expect(read<Outfit>(STORAGE_KEYS.outfit, EMPTY_OUTFIT)).toMatchObject({ topId: 'gildan-5000', topSize: 'S' });
    // Back from the Fitting room returns to Saved.
    await act(() => fireEvent.press(screen.getByTestId('fitting-room-back')));
    expect(screen).toHavePathname('/closet');
  });

  test('Delete asks first, then the outfit is gone, from its folder too', async () => {
    Storage.setItemSync(STORAGE_KEYS.outfits, JSON.stringify([saved]));
    Storage.setItemSync(STORAGE_KEYS.folders, JSON.stringify([{ id: 'f1', name: 'Work', items: [{ kind: 'outfit', id: 'o1' }] }] satisfies Folder[]));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons?: AlertButton[]) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await showOutfits();
    await press('Delete');
    expect(alert).toHaveBeenCalledWith('Delete “Weekend”?', undefined, expect.any(Array));
    expect(read<SavedOutfit[]>(STORAGE_KEYS.outfits, [])).toEqual([]);
    expect(read<Folder[]>(STORAGE_KEYS.folders, [])[0]!.items).toEqual([]);
    expect(screen.queryByRole('header', { name: 'Weekend' })).toBeNull();
    alert.mockRestore();
  });

  test('Share opens the share sheet for that outfit', async () => {
    Storage.setItemSync(STORAGE_KEYS.outfits, JSON.stringify([saved]));
    await showOutfits();
    await press('Share');
    expect(screen).toHavePathname('/share-outfit');
    expect(screen).toHaveSearchParams({ id: 'o1' });
  });
});

test('Folders: New folder, then open it', async () => {
  await renderRouter(appDir, { initialUrl: '/closet' });
  await act(() => fireEvent.press(screen.getByText('Folders')));
  await act(() => fireEvent.changeText(screen.getByLabelText('New folder'), 'Work'));
  await press('Create');
  const [work] = read<Folder[]>(STORAGE_KEYS.folders, []);
  expect(work?.name).toBe('Work');
  await press('Work, Empty');
  expect(screen).toHavePathname(`/folder/${work!.id}`);
});

test('Add to folder on a liked garment opens the folder picker for it', async () => {
  const first = buildFeed(matching, [])[0]!;
  Storage.setItemSync(STORAGE_KEYS.swipes, JSON.stringify([{ garmentId: first.id, sizeShown: 'M', liked: true, at: '2026-11-01T00:00:00.000Z' }]));
  await renderRouter(appDir, { initialUrl: '/closet' });
  await press('Add to folder');
  expect(screen).toHavePathname('/folder-picker');
  expect(screen).toHaveSearchParams({ kind: 'garment', id: first.id, title: first.name });
});

test('About opens the About sheet', async () => {
  await renderRouter(appDir, { initialUrl: '/closet' });
  await press('About');
  expect(screen).toHavePathname('/about');
});
