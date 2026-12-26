import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';

jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));
const WebBrowser = jest.requireMock('expo-web-browser') as { openBrowserAsync: jest.Mock };

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 170, weightKg: 65, bodyType: 'mens' }));
});

test('About has the privacy policy, opened in a Safari window inside the app', async () => {
  await renderRouter('./src/app', { initialUrl: '/about' });
  await act(() => fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' })));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://trychoudo.com/privacy.html');
});

test('About says a pasted link’s product code is all that goes to Uniqlo or Zara', async () => {
  await renderRouter('./src/app', { initialUrl: '/about' });
  expect(screen.getByText(/\(Uniqlo or Zara\): only the\s+link’s product code is sent, never your measurements/)).toBeTruthy();
});

test('About says what Choudo does without asking for height and weight', async () => {
  await renderRouter('./src/app', { initialUrl: '/about' });
  expect(
    screen.getByText(
      'Choudo shows your size at each shop before you buy. Type a measurement, or tap a size you already wear, and it compares that with each shop’s own size chart.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/height and\s+weight/)).toBeNull();
});
