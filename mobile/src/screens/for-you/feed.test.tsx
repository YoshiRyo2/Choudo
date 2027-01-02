import * as Haptics from 'expo-haptics';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { createRef } from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';
import { GestureHandlerRootView, State, type LegacyPanGesture as PanGesture } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import * as Reanimated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { BrandProduct } from '@choudo/core/domain/links';
import { shopBody } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import type { Rect } from '@/components/wall';
import { useCloset } from '@/hooks/use-closet';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { bustMShop, fakeProduct } from '@/tests/fixtures/brand-products';
import { resetWindow } from '@/tests/window';
import { colors } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

import { Feed, type FeedHandle, type FeedProps } from './feed';
import { REST } from './pull';

jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));
const WebBrowser = jest.requireMock('expo-web-browser') as { openBrowserAsync: jest.Mock };
jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: jest.fn(() => Promise.resolve()) }));
let mockReduced = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduced };
});

const WIDTH = 390;
let height = 844;
const setWindow = (to: number, fontScale = 1) => {
  height = to;
  Dimensions.set({ window: { width: WIDTH, height: to, scale: 3, fontScale } });
};

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  jest.clearAllMocks();
  mockReduced = false;
  setWindow(844);
  jest.useFakeTimers();
});
afterEach(async () => {
  // Let a tag still swinging stop, or Reanimated waits on a frame from this test's clock.
  await wait(20);
  await cleanup();
  jest.advanceTimersByTime(100);
  jest.useRealTimers();
  resetWindow();
});

const three = (n: number, more: Partial<BrandProduct> = {}) =>
  fakeProduct(n, { photos: [0, 1, 2].map((i) => `https://cdn.shopify.com/s/files/lace-top-${n}-${i}.jpg`), ...more });
const PIECES = [three(1), three(2), three(3)];
/** Only her bust: tops can be sized, nothing else. */
const topsOnly = shopBody({ bodyType: 'womens', overrides: { chestCm: 87 } });
const PANTS = three(9, { kind: 'bottoms', handle: 'lace-pants', title: 'Lace Pants' });

const props = { onSeen: jest.fn(), onWhy: jest.fn(), onAskSize: jest.fn(), onExplore: jest.fn(), onOpenCheck: jest.fn(), onOpenSaved: jest.fn() };
const handle = createRef<FeedHandle>();
/** What's saved, read back from the phone. */
const swipes = () => JSON.parse(Storage.getItemSync(STORAGE_KEYS.swipes) ?? '[]') as { garmentId: string; sizeShown: string; liked: boolean }[];
const saves = () => swipes().filter((s) => s.liked).map((s) => [s.garmentId, s.sizeShown]);

function Shown(more: Partial<FeedProps>) {
  const closet = useCloset();
  return <Feed ref={handle} pieces={PIECES} shop={bustMShop} closet={closet} savedCount={closet.liked.length} active {...props} {...more} />;
}
const element = (more: Partial<FeedProps> = {}) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: WIDTH, height }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <GestureHandlerRootView>
      <Shown {...more} />
    </GestureHandlerRootView>
  </SafeAreaProvider>
);
async function show(more: Partial<FeedProps> = {}) {
  await render(element(more));
  // The phone lays the list out; Jest doesn't, and it draws nothing further until then.
  const list = screen.getByTestId('feed');
  await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height } } });
  await fireEvent(list, 'contentSizeChange', WIDTH, ((more.pieces ?? PIECES).length + 1) * height);
  await wait(100);
}

const slide = (id: string) => within(screen.getByTestId(`slide-${id}`, { includeHiddenElements: true }));
const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);
/** Up or down to a slide, as the list tells it. */
const goTo = async (index: number, count = PIECES.length + 1) => {
  await fireEvent.scroll(screen.getByTestId('feed'), {
    nativeEvent: { contentOffset: { x: 0, y: index * height }, contentSize: { width: WIDTH, height: count * height }, layoutMeasurement: { width: WIDTH, height } },
  });
  // The list draws new slides a batch at a time.
  await wait(100);
};
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const pullNow = () => {
  const x = WIDTH - 66;
  fireGestureHandler<PanGesture>(getByGestureTestId('tag-pan'), [
    { state: State.BEGAN, absoluteX: x, absoluteY: REST + 40 },
    { state: State.ACTIVE, absoluteX: x, absoluteY: REST + 40 },
    { state: State.ACTIVE, absoluteX: x, absoluteY: REST + 440 },
  ]);
  jest.advanceTimersByTime(0);
};
const pullOff = () => act(async () => pullNow());
const doubleTap = async () => {
  for (let i = 0; i < 2; i++) {
    await act(async () => {
      fireGestureHandler(getByGestureTestId('reel-tap'));
      jest.advanceTimersByTime(0);
    });
  }
};
/** With one slide, its gestures are the only ones. */
const ONE = { pieces: [PIECES[0]!] };

describe('a slide', () => {
  test('fills the window, with its words on the plate above the tab bar', async () => {
    await show();
    expect(style('slide-edikted:1').height).toBe(844);
    const first = slide('edikted:1');
    for (const text of ['Edikted', '$34.50', 'Lace Top 1']) expect(first.getByText(text)).toBeTruthy();
    expect(first.getByText('Fair. By Edikted’s chart. Why M?')).toBeTruthy();
    expect(first.getByRole('button', { name: 'Shop the M at Edikted' })).toBeTruthy();
    expect(first.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(style('slide-edikted:1').paddingBottom).toBe(TAB_BAR);
  });

  test('marks the photo on show', async () => {
    await show(ONE);
    const marks = () => screen.getAllByTestId('mark', { includeHiddenElements: true }).map((m) => StyleSheet.flatten(m.props.style).backgroundColor);
    expect(marks()).toEqual([colors.ink, colors.line, colors.line]);
    for (const i of [0, 1, 2]) await fireEvent(screen.getByTestId(`reel-photo-${i}`, { includeHiddenElements: true }), 'load', { nativeEvent: {} });
    await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(marks()).toEqual([colors.line, colors.ink, colors.line]);
  });

  test('its name and its line both open Why', async () => {
    await show();
    await press(/^Lace Top 1.*Why M\?$/);
    expect(props.onWhy).toHaveBeenCalledWith(PIECES[0]);
  });

  test('one we can’t size asks for her size, and Shop names none', async () => {
    await show({ pieces: [PANTS], shop: topsOnly });
    expect(screen.getByRole('button', { name: 'Shop at Edikted' })).toBeTruthy();
    await press(/What do you wear for bottoms\?$/);
    expect(props.onAskSize).toHaveBeenCalledWith(PANTS);
    expect(props.onWhy).not.toHaveBeenCalled();
  });

  test('with large text on a small phone, the photo keeps 160 pt and the plate scrolls', async () => {
    setWindow(667, 1.5);
    await show();
    expect(StyleSheet.flatten(slide('edikted:1').getByTestId('slide-photo').props.style)).toMatchObject({ flexGrow: 1, flexShrink: 0, minHeight: 160 });
    const plate = slide('edikted:1').getByTestId('plate');
    expect(StyleSheet.flatten(plate.props.style)).toMatchObject({ flexGrow: 0, flexShrink: 1 });
    expect(plate.props.scrollEnabled).not.toBe(false);
    expect(within(plate).getByRole('button', { name: 'Save' })).toBeTruthy();
  });
});

describe('saving', () => {
  const savedOnce = async () => {
    expect(saves()).toEqual([['edikted:1', 'M']]);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
    expect(screen.getAllByTestId('flying-tag', { includeHiddenElements: true })).toHaveLength(1);
  };

  test('by the heart, in the size shown', async () => {
    await show(ONE);
    await press('Save');
    await savedOnce();
  });

  test('by a double tap', async () => {
    await show(ONE);
    await doubleTap();
    await savedOnce();
  });

  test('by a pull', async () => {
    await show(ONE);
    await pullOff();
    await savedOnce();
  });

  test('all at once still saves once', async () => {
    await show(ONE);
    await act(async () => {
      // Before React has drawn the first press.
      const { onClick } = screen.getByRole('button', { name: 'Save' }).props;
      onClick({ stopPropagation() {} });
      onClick({ stopPropagation() {} });
      fireGestureHandler(getByGestureTestId('reel-tap'));
      fireGestureHandler(getByGestureTestId('reel-tap'));
      pullNow();
    });
    await savedOnce();
  });

  test('a quick second press isn’t taken for a change of mind', async () => {
    await show(ONE);
    await press('Save');
    await wait(150);
    await press('Saved');
    await savedOnce();
  });

  test('a save doesn’t hold up un-saving the next piece', async () => {
    await show();
    await goTo(1);
    await press('Save');
    await wait(1000);
    await goTo(0);
    await press('Save');
    await goTo(1);
    await press('Saved');
    expect(saves()).toEqual([['edikted:1', 'M']]);
  });

  test('the heart pressed again un-saves it, and its tag comes back', async () => {
    await show(ONE);
    await press('Save');
    await wait(1000);
    expect(screen.getByRole('button', { name: 'Saved' })).toBeSelected();
    expect(screen.queryByLabelText('M, for you')).toBeNull();
    await press('Saved');
    await wait(300);
    expect(saves()).toEqual([]);
    expect(screen.getByLabelText('M, for you')).toBeTruthy();
  });

  test('a double tap on a saved piece leaves it saved', async () => {
    await show(ONE);
    await press('Save');
    await wait(1000);
    await doubleTap();
    await savedStill();
  });
  const savedStill = async () => {
    expect(saves()).toHaveLength(1);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  };

  test('a saved piece keeps its slide', async () => {
    await show();
    await press('Save');
    await goTo(1);
    await goTo(0);
    expect(slide('edikted:1').getByRole('button', { name: 'Saved' })).toBeTruthy();
  });

  test('one we can’t size is saved without a size', async () => {
    await show({ pieces: [PANTS], shop: topsOnly });
    await press('Save');
    expect(saves()).toEqual([['edikted:9', '']]);
  });

  test('the tag has landed within a second, and is gone', async () => {
    await show(ONE);
    await press('Save');
    for (let i = 0; i < 4; i++) await wait(200);
    expect(screen.queryByTestId('flying-tag', { includeHiddenElements: true })).toBeNull();
  });

  test('under Reduce Motion nothing flies', async () => {
    mockReduced = true;
    await show(ONE);
    await press('Save');
    expect(saves()).toHaveLength(1);
    expect(screen.queryByTestId('flying-tag', { includeHiddenElements: true })).toBeNull();
  });
});

describe('moving on', () => {
  test('the piece left behind is seen, once', async () => {
    await show();
    expect(props.onSeen).not.toHaveBeenCalled();
    await goTo(0.3);
    expect(props.onSeen).not.toHaveBeenCalled();
    await goTo(1);
    await goTo(0);
    await goTo(1);
    expect(props.onSeen.mock.calls).toEqual([['edikted:1'], ['edikted:2']]);
  });

  test('the last one is seen when For you is left', async () => {
    await show();
    await goTo(1);
    await screen.rerender(element({ active: false }));
    expect(props.onSeen.mock.calls).toEqual([['edikted:1'], ['edikted:2']]);
  });

  test('only the slide on show and its neighbours load photos, and VoiceOver has only the one on show', async () => {
    const pieces = [1, 2, 3, 4, 5].map((n) => three(n));
    await show({ pieces });
    const photos = (n: number) =>
      screen.queryByTestId(`slide-edikted:${n}`, { includeHiddenElements: true }) ? slide(`edikted:${n}`).queryAllByTestId(/^reel-photo/, { includeHiddenElements: true }).length : 0;
    expect([1, 2, 3, 4, 5].map(photos)).toEqual([3, 3, 0, 0, 0]);
    await goTo(2, 6);
    expect([1, 2, 3, 4, 5].map(photos)).toEqual([0, 3, 3, 3, 0]);
    expect(screen.getAllByRole('button', { name: 'Save' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^Lace Top 3/ })).toBeTruthy();
  });
});

describe('Pull the tag to save', () => {
  const hint = () => screen.queryByText('Pull the tag to save', { includeHiddenElements: true });
  const pieces = [1, 2, 3, 4, 5].map((n) => three(n));

  test('shows on the first three slides only', async () => {
    await show({ pieces });
    expect(slide('edikted:1').getByText('Pull the tag to save', { includeHiddenElements: true })).toBeTruthy();
    await goTo(1, 6);
    await goTo(2, 6);
    expect(slide('edikted:3').getByText('Pull the tag to save', { includeHiddenElements: true })).toBeTruthy();
    await goTo(3, 6);
    expect(slide('edikted:4').queryByText('Pull the tag to save', { includeHiddenElements: true })).toBeNull();
  });

  test('until a pull saves something, then never again', async () => {
    await show(ONE);
    await pullOff();
    expect(hint()).toBeNull();
    await wait(1000);
    await press('Saved');
    expect(hint()).toBeNull();
    expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.tagPulled)!)).toBe(true);
  });

  test('a save by heart doesn’t count', async () => {
    await show(ONE);
    await press('Save');
    expect(hint()).toBeNull(); // no tag to pull
    await wait(1000);
    await press('Saved');
    expect(hint()).toBeTruthy();
  });
});

describe('the end', () => {
  test('says so, with the ways on', async () => {
    await show({ savedCount: 3 });
    expect(screen.queryByText('You’ve seen everything in your size.')).toBeNull();
    await goTo(3);
    expect(screen.getByRole('header', { name: 'You’ve seen everything in your size.' })).toBeTruthy();
    expect(screen.getByText('New pieces show up here as shops add them.')).toBeTruthy();
    await press('See your 3 saved');
    expect(props.onOpenSaved).toHaveBeenCalled();
    await press('Open Explore');
    expect(props.onExplore).toHaveBeenCalled();
  });

  test('with nothing saved, only Explore', async () => {
    await show(ONE);
    await goTo(1, 2);
    expect(screen.queryByText(/^See your/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Explore' })).toBeTruthy();
  });

  test('nothing in her size at all: on to Check a link, as Explore has nothing either', async () => {
    await show({ pieces: [] });
    expect(screen.getByRole('header', { name: 'Nothing here comes in your size yet.' })).toBeTruthy();
    expect(screen.queryByText('You’ve seen everything in your size.')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await press('Check a link');
    expect(props.onOpenCheck).toHaveBeenCalledTimes(1);
  });

  test('nothing left, as she saved it all: to Saved, or Check a link', async () => {
    await show({ pieces: [], savedCount: 4 });
    expect(screen.getByRole('header', { name: 'You’ve seen everything in your size.' })).toBeTruthy();
    expect(screen.getByText('New pieces show up here as shops add them.')).toBeTruthy();
    expect(screen.queryByText('Nothing here comes in your size yet.')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(2);
    await press('See your 4 saved');
    expect(props.onOpenSaved).toHaveBeenCalledTimes(1);
    await press('Check a link');
    expect(props.onOpenCheck).toHaveBeenCalledTimes(1);
  });
});

test('the shop’s page is over it: the photos wait for her', async () => {
  let close!: () => void;
  WebBrowser.openBrowserAsync.mockReturnValueOnce(new Promise((resolve) => (close = () => resolve({ type: 'cancel' }))));
  await show(ONE);
  for (const i of [0, 1, 2]) await fireEvent(screen.getByTestId(`reel-photo-${i}`), 'load', { nativeEvent: {} });
  const first = () => screen.getByRole('adjustable').props.accessibilityValue.text;
  await press('Shop the M at Edikted');
  await wait(2200);
  await wait(2200);
  expect(first()).toBe('photo 1 of 3');
  await act(async () => close());
  await wait(2200);
  expect(first()).toBe('photo 2 of 3');
});

test('the end scrolls when large text makes it taller than the window', async () => {
  setWindow(667, 3);
  await show({ pieces: [] });
  const end = screen.getByTestId('feed-end');
  expect(StyleSheet.flatten(end.props.style)).toMatchObject({ height: 667 });
  expect(StyleSheet.flatten(end.props.contentContainerStyle)).toMatchObject({ flexGrow: 1, justifyContent: 'center' });
});

describe('show', () => {
  const order = () =>
    screen
      .getByTestId('feed')
      .props.data.map((item: BrandProduct | 'end') => (item === 'end' ? 'end' : item.id.replace('edikted:', '')))
      .join(' ');
  const onShow = () => screen.getByRole('button', { name: /^Lace / }).props.accessibilityLabel as string;

  test('puts a new piece after the one on show, and goes to it', async () => {
    await show();
    await act(async () => handle.current!.show(three(7)));
    await wait(20);
    expect(order()).toBe('1 7 2 3 end');
    expect(onShow()).toMatch(/^Lace Top 7/);
    expect(props.onSeen.mock.calls).toEqual([['edikted:1']]);
  });

  test('without a copy, from further down or further up', async () => {
    await show();
    await act(async () => handle.current!.show(PIECES[2]!));
    await wait(20);
    expect(order()).toBe('1 3 2 end');
    expect(onShow()).toMatch(/^Lace Top 3/);
    await act(async () => handle.current!.show(PIECES[0]!));
    await wait(20);
    expect(order()).toBe('3 1 2 end');
    expect(onShow()).toMatch(/^Lace Top 1/);
  });

  test('the one on show already stays where it is', async () => {
    await show();
    await act(async () => handle.current!.show(PIECES[0]!));
    await wait(20);
    expect(order()).toBe('1 2 3 end');
    expect(onShow()).toMatch(/^Lace Top 1/);
  });

  test('two before a render: the second is on show, and the first was never seen', async () => {
    await show();
    await act(async () => {
      handle.current!.show(three(7));
      handle.current!.show(three(8));
    });
    // The phone's list goes there and draws it; Jest's has to be told.
    await goTo(2, 6);
    expect(order()).toBe('1 7 8 2 3 end');
    expect(onShow()).toMatch(/^Lace Top 8/);
    expect(props.onSeen.mock.calls).toEqual([['edikted:1']]);
  });

  describe('from a photo on the wall', () => {
    const TILE: Rect = { x: 197, y: 300, width: 193, height: 240 };
    const PHOTO = 560;
    const NEW = three(7);
    const growing = () => screen.queryAllByTestId('growing-photo', { includeHiddenElements: true });
    /** Where the growing photo is. Reanimated's test helper (typed from its web stub, so cast). */
    const place = () => (Reanimated.getAnimatedStyle as unknown as (c: unknown) => object)(growing()[0]!);
    const pick = async (piece = NEW, from: Rect | null = TILE) => {
      await act(async () => handle.current!.show(piece, from));
      await wait(0);
    };
    /** The phone says how tall a slide's photo is. */
    const layOut = (id = NEW.id) => fireEvent(slide(id).getByTestId('slide-photo', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: PHOTO } } });
    const load = async (id = NEW.id) => {
      for (const i of [0, 1, 2]) await fireEvent(slide(id).getByTestId(`reel-photo-${i}`, { includeHiddenElements: true }), 'load', { nativeEvent: {} });
    };
    const tell = (id: string, i: number, what: 'load' | 'error') => fireEvent(slide(id).getByTestId(`reel-photo-${i}`, { includeHiddenElements: true }), what, { nativeEvent: {} });
    /** The string's length: none until the tag unrolls. */
    const tagOut = (id = NEW.id) => {
      const string = slide(id).getByTestId('tag-string', { includeHiddenElements: true });
      const { transform } = (Reanimated.getAnimatedStyle as unknown as (c: unknown) => { transform: [{ scaleY: number }] })(string);
      return transform[0].scaleY;
    };
    const photoOn = () => screen.getByRole('adjustable').props.accessibilityValue.text as string;

    test('it grows over the feed, and the slide starts once it’s gone', async () => {
      await show();
      await pick();
      expect(onShow()).toMatch(/^Lace Top 7/);
      // Until the slide says how tall its photo is, it waits.
      await wait(100);
      expect(place()).toMatchObject({ left: 197, top: 300, width: 193, height: 240 });
      const rolled = tagOut();
      await layOut();
      await load();
      await wait(280);
      expect(growing()).toHaveLength(1);
      expect(tagOut()).toBe(rolled);
      await wait(60);
      await wait(20);
      expect(growing()).toHaveLength(0);
      await wait(200);
      expect(tagOut()).toBeGreaterThan(rolled);
      // Its first photo has its full time from here.
      await wait(1700);
      expect(photoOn()).toBe('photo 1 of 3');
      await wait(300);
      expect(photoOn()).toBe('photo 2 of 3');
    });

    test('it ends at the slide’s photo, full width, and stays until that has loaded', async () => {
      await show();
      await pick();
      await layOut();
      await wait(400);
      await wait(400);
      expect(place()).toMatchObject({ left: 0, top: 0, width: WIDTH, height: PHOTO });
      await tell(NEW.id, 0, 'load');
      expect(growing()).toHaveLength(0);
    });

    test('it goes after 1,320 ms if the feed’s photo never loads', async () => {
      await show();
      await pick();
      await layOut();
      await wait(1319);
      expect(growing()).toHaveLength(1);
      await wait(1);
      expect(growing()).toHaveLength(0);
    });

    test('it goes as soon as it has landed when no photo loads, or there’s none', async () => {
      await show();
      await pick();
      await layOut();
      for (const i of [0, 1, 2]) await tell(NEW.id, i, 'error');
      await wait(280);
      expect(growing()).toHaveLength(1);
      await wait(80);
      expect(growing()).toHaveLength(0);
      const bare = three(8, { photos: [] });
      await pick(bare);
      await goTo(2, 6);
      expect(growing()).toHaveLength(1);
      await layOut(bare.id);
      await wait(360);
      expect(growing()).toHaveLength(0);
    });

    test('a slide that never says how tall it is: gone after a second', async () => {
      await show();
      await pick();
      await load();
      await wait(1000);
      expect(growing()).toHaveLength(0);
    });

    test('the next piece, already drawn and laid out, says nothing new: it grows all the same', async () => {
      await show();
      await layOut('edikted:2');
      await load('edikted:2');
      await pick(PIECES[1]!);
      await wait(100);
      expect(place()).not.toMatchObject({ width: TILE.width });
      await wait(260);
      expect(growing()).toHaveLength(0);
      expect(onShow()).toMatch(/^Lace Top 2/);
    });

    test('a piece she left on its second photo is back on its first', async () => {
      await show();
      await goTo(1);
      await layOut('edikted:2');
      await load('edikted:2');
      await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
      expect(photoOn()).toBe('photo 2 of 3');
      await goTo(0);
      await pick(PIECES[1]!);
      expect(photoOn()).toBe('photo 1 of 3');
      await wait(360);
      expect(growing()).toHaveLength(0);
      expect(photoOn()).toBe('photo 1 of 3');
    });

    test('two quick taps: the second piece, with one photo growing', async () => {
      const other: Rect = { x: 0, y: 500, width: 390, height: 437 };
      await show();
      await act(async () => {
        handle.current!.show(NEW, TILE);
        handle.current!.show(three(8), other);
      });
      await wait(0);
      expect(growing()).toHaveLength(1);
      expect(place()).toMatchObject({ top: 500, width: 390 });
      await goTo(2, 6);
      expect(onShow()).toMatch(/^Lace Top 8/);
      // And a third, once the second has begun.
      await layOut('edikted:8');
      await wait(100);
      await pick(three(9));
      expect(growing()).toHaveLength(1);
      expect(place()).toMatchObject({ left: 197, top: 300, width: 193, height: 240 });
      await goTo(3, 7);
      expect(onShow()).toMatch(/^Lace Top 9/);
      expect(growing()).toHaveLength(1);
    });

    test('the same photo twice: one piece, one photo growing', async () => {
      await show();
      await act(async () => {
        handle.current!.show(NEW, TILE);
        handle.current!.show(NEW, TILE);
      });
      await wait(0);
      expect(order()).toBe('1 7 2 3 end');
      expect(growing()).toHaveLength(1);
    });

    test('nothing grows for the piece on show, or without a place to grow from', async () => {
      await show();
      await pick(PIECES[0]!);
      expect(growing()).toHaveLength(0);
      await pick(NEW, null);
      expect(growing()).toHaveLength(0);
      await wait(200);
      expect(tagOut()).toBeGreaterThan(0.5);
    });

    test('under Reduce Motion nothing grows, and the slide is ready at once', async () => {
      mockReduced = true;
      // The only slide, so its tag is the only one.
      await show({ pieces: [] });
      await pick();
      expect(growing()).toHaveLength(0);
      expect(onShow()).toMatch(/^Lace Top 7/);
      // Only the slide on show lets her pull its tag.
      expect((getByGestureTestId('tag-pan') as unknown as { config: { enabled: boolean } }).config.enabled).toBe(true);
      await pullOff();
      expect(saves()).toEqual([[NEW.id, 'M']]);
    });

    describe('VoiceOver', () => {
      let focus: jest.SpyInstance;
      beforeEach(() => {
        focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
        focus.mockClear();
      });
      afterEach(() => focus.mockRestore());
      /** What it was moved to. */
      const read = () => focus.mock.calls.map(([at, event]) => [at.props.accessibilityLabel, event]);

      test('goes to the piece she opened, once', async () => {
        await show();
        await pick();
        expect(read()).toEqual([['Edikted Lace Top 7', 'focus']]);
        expect(screen.getByRole('adjustable', { name: 'Edikted Lace Top 7' })).toBeTruthy();
        // Away and back by hand, it stays hers.
        await goTo(2, 5);
        await goTo(1, 5);
        expect(focus).toHaveBeenCalledTimes(1);
      });

      test('also to the piece on show already, and without a place to grow from', async () => {
        await show();
        await pick(PIECES[0]!);
        await pick(PIECES[0]!);
        await pick(NEW, null);
        expect(read().map(([label]) => label)).toEqual(['Edikted Lace Top 1', 'Edikted Lace Top 1', 'Edikted Lace Top 7']);
      });

      test('waits for a slide that isn’t drawn yet', async () => {
        await show();
        await act(async () => {
          handle.current!.show(NEW, TILE);
          handle.current!.show(three(8), TILE);
        });
        await goTo(2, 6);
        expect(read()).toEqual([['Edikted Lace Top 8', 'focus']]);
      });

      test('stays where it is for a swipe, or a piece opened another way', async () => {
        await show();
        await goTo(1);
        await act(async () => handle.current!.show(NEW));
        await wait(100);
        expect(onShow()).toMatch(/^Lace Top 7/);
        expect(focus).not.toHaveBeenCalled();
      });
    });

    test('leaving For you ends it; back, the piece is on show and plays', async () => {
      await show();
      await pick();
      await layOut();
      await load();
      await wait(100);
      await screen.rerender(element({ active: false }));
      expect(growing()).toHaveLength(0);
      await screen.rerender(element());
      expect(growing()).toHaveLength(0);
      expect(onShow()).toMatch(/^Lace Top 7/);
      await wait(2200);
      expect(photoOn()).toBe('photo 2 of 3');
    });

    test('it’s gone as soon as she starts to drag the feed', async () => {
      await show();
      await pick();
      await layOut();
      await wait(100);
      await fireEvent(screen.getByTestId('feed'), 'scrollBeginDrag', { nativeEvent: { contentOffset: { x: 0, y: height } } });
      expect(growing()).toHaveLength(0);
      expect(onShow()).toMatch(/^Lace Top 7/);
    });

    test('so does a swipe to another slide', async () => {
      await show();
      await pick();
      await goTo(1, 5);
      expect(growing()).toHaveLength(1);
      await goTo(2, 5);
      expect(growing()).toHaveLength(0);
      expect(onShow()).toMatch(/^Lace Top 2/);
    });
  });
});
