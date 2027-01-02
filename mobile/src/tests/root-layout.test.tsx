import Storage from 'expo-sqlite/kv-store';
import { Image } from 'expo-image';
import { renderRouter, screen } from 'expo-router/testing-library';
import * as SplashScreen from 'expo-splash-screen';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { FONT_FILES } from '@/theme/font-files';

// A missing font file: useFonts reports an error instead of loading.
const mockUseFonts = jest.fn();
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: (map: unknown) => mockUseFonts(map) }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));

const configureCache = jest.spyOn(Image, 'configureCache');

const appDir = './src/app';

beforeEach(() => {
  Storage.clearSync();
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
  jest.mocked(SplashScreen.hideAsync).mockClear();
});

test('the layout loads exactly the theme’s font files', async () => {
  mockUseFonts.mockReturnValue([true, null]);
  await renderRouter(appDir, { initialUrl: '/' });
  expect(mockUseFonts).toHaveBeenCalledWith(FONT_FILES);
});

test('a font that fails to load still hides the splash, and the app draws in the system font', async () => {
  mockUseFonts.mockReturnValue([false, new Error('missing font file')]);
  await renderRouter(appDir, { initialUrl: '/' });
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
  expect(screen).toHavePathname('/discover');
});

test('photos kept in memory have a limit', async () => {
  mockUseFonts.mockReturnValue([true, null]);
  await renderRouter(appDir, { initialUrl: '/' });
  expect(configureCache.mock.calls).toEqual([[{ maxMemoryCost: 64 * 1024 * 1024 }]]);
});
