import Storage from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within, type RenderRouterResult } from 'expo-router/testing-library';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { nodes, type Node } from '@/components/mannequin/svg-tree';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';

import { done, enter, field, forgetField, text, type, wait } from './typing';

/** The way in: a first visit opens on Your size, which is the tab itself, and the tab bar comes with her first sizes. */
const appDir = './src/app';
const g = globalThis as { __DEV__?: boolean };
const wasDev = g.__DEV__;

const FIRST = 'Where do you shop?';
const ASKED = 'What do you wear at Edikted?';
const MEASURES = 'What are your measurements?';
const SIZED = 'One you. Two labels.';
const MENS = 'Your height, weight and measurements.';
const NAMED: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
const SHOPS = ['edikted', 'alo'];
const HERS: BodyRecord = { heightCm: 165, weightKg: 59, bodyType: 'womens' };
const HIS: BodyRecord = { heightCm: 175, weightKg: 70, bodyType: 'mens' };

const store = (record: BodyRecord) => Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(record));
const storeShops = (shops: readonly string[] = SHOPS) => Storage.setItemSync(STORAGE_KEYS.myShops, JSON.stringify(shops));
const storedShops = () => JSON.parse(Storage.getItemSync(STORAGE_KEYS.myShops) ?? 'null') as string[] | null;
const stored = () => JSON.parse(Storage.getItemSync(STORAGE_KEYS.body) ?? 'null') as BodyRecord | null;
const open = (initialUrl: string) => renderRouter(appDir, { initialUrl });
const title = (name: string) => screen.queryByRole('header', { name });
const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
const backs = () => screen.queryAllByTestId('tag-letter', { includeHiddenElements: true }).length;
/** As closing the app and opening it again does. */
async function relaunch(url = '/') {
  await screen.unmount();
  forgetThisLaunch();
  await open(url);
}
/** The rail's buttons: her shops' tags, then Add a shop. */
const tags = () => within(screen.getByTestId('rail')).getAllByRole('button').map((b) => b.props.accessibilityLabel);
const barHidden = () => nodes(screen.toJSON() as unknown as Node, 'RNSTabsHostIOS')[0]!.props.tabBarHidden === true;
/** The root stack's route names: one (tabs), never a second copy stacked over a pushed screen. */
const rootRoutes = () => {
  const root = (screen as unknown as RenderRouterResult).getRouterState()!.routes[0]!.state as { routes: { name: string }[] };
  return root.routes.map((r) => r.name);
};

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  forgetField();
  Storage.setItemSync(STORAGE_KEYS.units, JSON.stringify('metric'));
});
afterEach(() => {
  g.__DEV__ = wasDev;
});

describe('no sizes yet', () => {
  test.each(['/', '/body', '/check', '/discover', '/closet', '/item/gildan-5000', '/folder/x', '/fitting-room', '/fit-details?garmentId=gildan-5000', '/fit-reference'])(
    '%s leads to the first look, with no tab bar',
    async (url) => {
      await open(url);
      expect(screen).toHavePathname('/your-size');
      expect(title(FIRST)).toBeTruthy();
      expect(barHidden()).toBe(true);
    },
  );

  test('a damaged record is a first visit; a height alone isn’t sizes', async () => {
    Storage.setItemSync(STORAGE_KEYS.body, '{"heightCm": "tall"');
    await open('/');
    expect(title(FIRST)).toBeTruthy();
    await screen.unmount();
    forgetThisLaunch();
    store({ bodyType: 'womens', heightCm: 165 });
    await open('/');
    expect(screen).toHavePathname('/your-size');
    expect(title(FIRST)).toBeTruthy();
  });

  test('two shops, one size: her sizes and the tab bar on the same page', async () => {
    await open('/');
    await press('Edikted');
    await press('Alo Yoga');
    await press('Continue with 2 shops');
    expect(title(ASKED)).toBeTruthy();
    expect(barHidden()).toBe(true);
    await press('M, tops');
    await press('Show my sizes');
    expect(title(SIZED)).toBeTruthy();
    expect(barHidden()).toBe(false);
    expect(screen).toHavePathname('/your-size');
    expect(rootRoutes()).toEqual(['(tabs)']);
    expect([stored(), storedShops()]).toEqual([NAMED, SHOPS]);
    // Mounted again, it would be a later visit, with About.
    expect(button('About Choudo')).toBeNull();
    await relaunch('/your-size');
    expect(title(SIZED)).toBeTruthy();
    expect(button('About Choudo')).toBeTruthy();
  });

  test('closed halfway: her shops are kept, the unconfirmed size isn’t', async () => {
    await open('/');
    await press('Edikted');
    await press('Continue with 1 shop');
    await press('M, tops');
    await relaunch();
    expect(title(ASKED)).toBeTruthy();
    expect(button('M, tops')!.props.accessibilityState.selected).toBe(false);
    expect(stored()).toBeNull();
  });

  test('closed on the first question: nothing kept, and it’s asked again', async () => {
    await open('/');
    await press('Edikted');
    expect(button('Pick at least one')).toBeNull();
    await relaunch();
    expect(title(FIRST)).toBeTruthy();
    expect(button('Pick at least one')).toBeTruthy();
    expect(storedShops()).toBeNull();
  });

  test('no shop of hers: measurements, then three to start with', async () => {
    await open('/');
    await press('I don’t shop at any of these');
    expect([!!title(MEASURES), storedShops()]).toEqual([true, []]);
    await type('Bust, centimetres', '87');
    await press('Show my sizes');
    expect(tags()).toEqual(['Edikted, M, for you', 'Princess Polly, US 4, for you', 'Alo Yoga, S, for you', 'Add a shop']);
    expect(stored()).toEqual({ bodyType: 'womens', overrides: { chestCm: 87 } });
    expect(storedShops()).toEqual(['edikted', 'princesspolly', 'alo']);
  });

  test('height and weight on the way: back to her sizes, not the question', async () => {
    await open('/');
    await press('I don’t shop at any of these');
    await press('Use height and weight');
    expect(screen).toHavePathname('/height');
    expect(title('Use your height and weight.')).toBeTruthy();
    await type('Height, centimetres', '165');
    await type('Weight, kilograms', '59');
    await done();
    // It stays as she opened it: nothing more to fill in appears under her.
    expect(title('Use your height and weight.')).toBeTruthy();
    await press('See my sizes');
    expect(screen).toHavePathname('/your-size');
    expect(tags()).toHaveLength(4);
    expect(barHidden()).toBe(false);
    expect(stored()).toEqual({ bodyType: 'womens', heightCm: 165, weightKg: 59 });
    expect(storedShops()).toHaveLength(3);
  });

  test('a new man: the form over it, then as the tab', async () => {
    await open('/');
    await press('I don’t shop at any of these');
    await press('Use height and weight');
    await press('Shop men’s clothes');
    expect(screen).toHavePathname('/mens');
    expect(rootRoutes()).toEqual(['(tabs)', 'mens']);
    await type('Height, centimetres', '175');
    await type('Weight, kilograms', '70');
    await done();
    expect(stored()).toBeNull();
    await press('Save');
    expect(screen).toHavePathname('/your-size');
    expect(rootRoutes()).toEqual(['(tabs)']);
    expect(title(MENS)).toBeTruthy();
    expect(text('Height, centimetres')).toBe('175');
    expect(barHidden()).toBe(false);
    expect(stored()).toEqual({ bodyType: 'mens', heightCm: 175, weightKg: 70 });
  });

  test('back to women’s clothes from his form, with what was typed', async () => {
    await open('/');
    await press('I don’t shop at any of these');
    await press('Use height and weight');
    await press('Shop men’s clothes');
    await type('Height, centimetres', '175');
    await done();
    await press('Shop women’s clothes');
    expect(screen).toHavePathname('/your-size');
    expect(title(MEASURES)).toBeTruthy();
    expect(stored()).toEqual({ bodyType: 'womens', heightCm: 175 });
  });
});

describe('sizes from before', () => {
  test('asked only where she shops, once, with the tab bar', async () => {
    store(NAMED);
    await open('/your-size');
    expect(title(FIRST)).toBeTruthy();
    expect(barHidden()).toBe(false);
    // Closed on that question, she's asked again.
    await relaunch('/your-size');
    expect(title(FIRST)).toBeTruthy();
    await press('Alo Yoga');
    await press('Continue with 1 shop');
    expect(tags()).toEqual(['Alo Yoga, S, for you', 'Add a shop']);
    expect([stored(), storedShops()]).toEqual([NAMED, ['alo']]);
    await relaunch('/your-size');
    expect(title('You’re an S at Alo Yoga.')).toBeTruthy();
  });

  test('none of those shops: three to start with, never an empty page', async () => {
    store(NAMED);
    await open('/your-size');
    await press('I don’t shop at any of these');
    expect(tags()).toHaveLength(4);
    expect([stored(), storedShops()]).toEqual([NAMED, ['edikted', 'princesspolly', 'alo']]);
  });

  test('a damaged list is asked for again; a shop this version doesn’t have is skipped', async () => {
    store(NAMED);
    Storage.setItemSync(STORAGE_KEYS.myShops, '{"edikted"');
    await open('/your-size');
    expect(title(FIRST)).toBeTruthy();
    storeShops(['gone', 'alo']);
    await relaunch('/your-size');
    expect(tags()).toEqual(['Alo Yoga, S, for you', 'Add a shop']);
  });

  test('a man is never asked', async () => {
    store(HIS);
    await open('/your-size');
    expect([!!title(MENS), !!title(FIRST)]).toEqual([true, false]);
  });
});

describe('a link opened while the app is running', () => {
  test.each(['/', '/body', '/check', '/item/gildan-5000', '/folder/x', '/fitting-room', '/fit-details?garmentId=gildan-5000', '/fit-reference'])(
    'no sizes, %s: the question she was on, with what she typed, and nothing under it',
    async (url) => {
      storeShops([]);
      await open('/');
      await enter('Bust, centimetres');
      await act(() => fireEvent.changeText(field('Bust, centimetres'), '8'));
      await act(() => router.navigate(url as '/'));
      expect(screen).toHavePathname('/your-size');
      expect(rootRoutes()).toEqual(['(tabs)']);
      expect(title(MEASURES)).toBeTruthy();
      expect(text('Bust, centimetres')).toBe('8');
    },
  );

  test('no sizes, with the height page open: back to the first look', async () => {
    await open('/');
    await press('I don’t shop at any of these');
    await press('Use height and weight');
    await act(() => router.navigate('/fitting-room'));
    expect(screen).toHavePathname('/your-size');
    expect(rootRoutes()).toEqual(['(tabs)']);
  });

  test.each([
    ['/', '/discover'],
    ['/body', '/your-size'],
  ])('with sizes, %s: %s, in the tabs already there', async (url, page) => {
    store(HERS);
    await open('/closet');
    await act(() => router.navigate(url as '/'));
    expect(screen).toHavePathname(page);
    expect(rootRoutes()).toEqual(['(tabs)']);
  });
});

describe('with sizes, `/` opens', () => {
  test.each([
    ['women’s', HERS],
    ['men’s', HIS],
  ])('For you when there are brand products (%s)', async (_, record) => {
    store(record);
    await open('/');
    expect(screen).toHavePathname('/discover');
    expect(barHidden()).toBe(false);
  });

  test('Your size in a store build without them, never Check a link', async () => {
    g.__DEV__ = false;
    store(HERS);
    storeShops();
    await open('/');
    expect(screen).toHavePathname('/your-size');
    expect(title(SIZED)).toBeTruthy();
  });
});

test('everything cleared: the tab bar stays until the next launch', async () => {
  store({ bodyType: 'womens', overrides: { chestCm: 88 } });
  storeShops();
  await open('/your-size');
  await type('Bust, centimetres', '');
  await done();
  expect(stored()).toEqual({ bodyType: 'womens' });
  // Never sent back to a question.
  expect(title('What do you wear for tops?')).toBeTruthy();
  expect(barHidden()).toBe(false);
  await act(() => router.navigate('/discover'));
  expect(screen).toHavePathname('/discover');
  expect(screen.getByTestId('feed')).toBeTruthy();
  await screen.unmount();
  forgetThisLaunch();
  await open('/');
  expect(screen).toHavePathname('/your-size');
  expect(barHidden()).toBe(true);
});

describe('Your size stays there under the other screens', () => {
  beforeEach(() => storeShops());

  test('a height and other units given elsewhere: the fields read again, nothing is written', async () => {
    store({ ...NAMED, overrides: { chestCm: 88 } });
    Storage.setItemSync(STORAGE_KEYS.units, JSON.stringify('imperial'));
    await open('/your-size');
    expect(text('Bust, inches')).toBe('34.6');
    await act(() => router.push('/fitting-room'));
    await press('cm');
    await type('Height, centimetres', '165');
    await done();
    const answered = stored();
    expect(answered).toEqual({ ...NAMED, overrides: { chestCm: 88 }, heightCm: 165 });
    await act(() => router.back());
    expect(screen).toHavePathname('/your-size');
    expect(text('Bust, centimetres')).toBe('88');
    await wait(1000);
    expect(stored()).toEqual(answered);
  });

  test('a number still being typed is saved when she goes to another tab', async () => {
    store(NAMED);
    await open('/your-size');
    await type('Waist, centimetres', '70');
    expect(stored()).toEqual(NAMED);
    await act(() => router.navigate('/check'));
    expect(stored()).toEqual({ ...NAMED, overrides: { waistCm: 70 } });
  });

  test('the kind she was looking at is still there when the page starts afresh', async () => {
    store(HERS);
    await open('/your-size');
    await press('Dresses');
    await act(() => router.push('/height'));
    await type('Height, centimetres', '170');
    await done();
    await act(() => router.back());
    expect(button('Dresses')!.props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('from Your size', () => {
  beforeEach(() => storeShops());

  test('Add height, weight or bra size: the page with the fit reference and About', async () => {
    store(NAMED);
    await open('/your-size');
    await press('Add height, weight or bra size');
    expect(screen).toHavePathname('/height');
    expect(title('Add height, weight or bra size.')).toBeTruthy();
    await press('Add a tee you like');
    expect(screen).toHavePathname('/fit-reference');
    await press('Cancel');
    expect(screen).toHavePathname('/height');
    await press('About Choudo');
    expect(screen).toHavePathname('/about');
  });

  test('his form is the tab, filled in, and the other screens draw what it saves', async () => {
    store(HIS);
    await open('/your-size');
    expect(title(MENS)).toBeTruthy();
    expect(text('Height, centimetres')).toBe('175');
    await type('Height, centimetres', '182');
    await done();
    expect(stored()).toEqual({ ...HIS, heightCm: 182 });
    await act(() => router.push('/fitting-room'));
    expect(within(screen.getByTestId('stage')).getByLabelText(/^Mannequin, 182 cm tall/)).toBeTruthy();
  });

  test('Shop women’s clothes from his form: her page, in the same tab', async () => {
    store(HIS);
    await open('/your-size');
    await press('Shop women’s clothes');
    expect(screen).toHavePathname('/your-size');
    expect(title(SIZED)).toBeTruthy();
    expect(stored()).toEqual({ ...HIS, bodyType: 'womens' });
  });
});

describe('back to the one tab bar, on Your size', () => {
  beforeEach(() => store(HIS));

  test('from the Fitting room', async () => {
    await open('/check');
    await act(() => router.push('/fitting-room'));
    await press('Your size');
    expect(screen).toHavePathname('/your-size');
    expect(rootRoutes()).toEqual(['(tabs)']);
  });

  test('from an Add … link in Fit details over the Fitting room', async () => {
    await open('/check');
    await act(() => router.push('/fitting-room'));
    await act(() => router.push('/fit-details?garmentId=gildan-5000&size=M&from=fitting'));
    await act(() => fireEvent.press(screen.getAllByRole('link', { name: /^Add / })[0]!));
    expect(screen).toHavePathname('/your-size');
    expect(rootRoutes()).toEqual(['(tabs)']);
  });
});

test('her first number ready to type on the height page, none on the way in', async () => {
  await open('/');
  await press('I don’t shop at any of these');
  expect(field('Bust, centimetres').props.autoFocus).toBeFalsy();
  await press('Use height and weight');
  expect(field('Height, centimetres').props.autoFocus).toBe(true);
  await enter('Height, centimetres');
});

describe('one shop’s sheet', () => {
  const EDITED = [{ shop: 'edikted', kind: 'bottoms', size: 'S', fit: 'right' }];
  beforeEach(() => {
    store(NAMED);
    storeShops();
  });

  test('from its tag, on the kind on show; a size there turns the tags behind it', async () => {
    await open('/your-size');
    await press('Bottoms');
    await press('Edikted, no size yet');
    expect(screen).toHavePathname('/shop/edikted');
    expect(screen).toHaveSearchParams({ key: 'edikted', kind: 'bottoms' });
    await press('S, bottoms');
    expect(stored()).toEqual({ ...NAMED, worn: [...NAMED.worn!, ...EDITED] });
    await act(() => router.back());
    expect(tags()[0]).toBe('Edikted, S, you wear');
  });

  test('her last size taken away: the rail stays, with the tab bar', async () => {
    await open('/your-size');
    await press('Edikted, M, you wear');
    await press('M, tops');
    expect(stored()).toEqual({ bodyType: 'womens' });
    expect(screen).toHavePathname('/shop/edikted');
    await act(() => router.back());
    expect(tags()).toEqual(['Edikted, no size yet', 'Alo Yoga, no size yet', 'Add a shop']);
    expect(barHidden()).toBe(false);
  });

  test('Remove from your shops: only the shop goes, and the sheet closes', async () => {
    await open('/your-size');
    await press('Edikted, M, you wear');
    await press('Remove from your shops');
    expect(screen).toHavePathname('/your-size');
    expect([stored(), storedShops()]).toEqual([NAMED, ['alo']]);
  });

  test('Change can open a shop that isn’t one of hers: there’s nothing to remove', async () => {
    storeShops(['alo']);
    await open('/your-size');
    await press('Change');
    expect(screen).toHavePathname('/shop/edikted');
    expect(button('Remove from your shops')).toBeNull();
  });

  test('Add a shop: Your shops, for the kind on show', async () => {
    await open('/your-size');
    await press('Bottoms');
    await press('Add a shop');
    expect(screen).toHavePathname('/shops');
    expect(screen).toHaveSearchParams({ kind: 'bottoms' });
  });

  test('a shop we don’t have closes itself', async () => {
    await open('/your-size');
    await act(() => router.push('/shop/gone' as '/'));
    expect(screen).toHavePathname('/your-size');
  });

  test.each([
    ['no sizes: to the question, with no tab bar', null, '/your-size', ASKED, true],
    // Nothing is under the sheet on a cold start, so it goes to where the app opens.
    ['men’s clothes: to where the app opens', HIS, '/discover', 'For you', false],
  ])('%s', async (_, record, path, page, hidden) => {
    Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(record));
    await open('/shop/edikted');
    expect(screen).toHavePathname(path);
    expect(rootRoutes()).toEqual(['(tabs)']);
    expect([!!title(page), barHidden()]).toEqual([true, hidden]);
  });
});

describe('the tags drop', () => {
  test('after Show my sizes, and not on a later visit', async () => {
    storeShops();
    await open('/');
    await press('M, tops');
    await press('Show my sizes');
    expect(backs()).toBe(2);
    await wait(5000);
    expect(backs()).toBe(0);
    await act(() => router.navigate('/check'));
    await act(() => router.navigate('/your-size'));
    expect(backs()).toBe(0);
    await relaunch('/your-size');
    expect(backs()).toBe(0);
  });

  test('after the one question someone with sizes is asked', async () => {
    store(NAMED);
    await open('/your-size');
    await press('Alo Yoga');
    await press('Continue with 1 shop');
    expect(backs()).toBe(1);
  });

  test('sizes from the height page: once she’s back to see it', async () => {
    storeShops();
    await open('/');
    await press('Use my measurements instead');
    await press('Use height and weight');
    await type('Height, centimetres', '165');
    await type('Weight, kilograms', '59');
    await done();
    await wait(5000);
    await press('See my sizes');
    expect(backs()).toBe(2);
  });
});
