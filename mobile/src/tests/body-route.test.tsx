import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';

const appDir = './src/app';
const BODY = { heightCm: 175, weightKg: 70, bodyType: 'mens' };

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const storedBody = () => JSON.parse(Storage.getItemSync(STORAGE_KEYS.body) ?? 'null');

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

test('Edit body in the Fitting room opens the Your size tab', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  await press('Edit body');
  expect(screen).toHavePathname('/your-size');
  expect(screen.getByRole('header', { name: 'Your size' })).toBeTruthy();
});

test('/body with a body stored is the Your size tab', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  await renderRouter(appDir, { initialUrl: '/body' });
  expect(screen).toHavePathname('/your-size');
});

test('About Choudo opens the About sheet', async () => {
  await renderRouter(appDir, { initialUrl: '/body' });
  await press('About Choudo');
  expect(screen).toHavePathname('/about');
  expect(screen.getByText('Your data stays on this device')).toBeTruthy();
});

test('the Your size tab: the fit reference is there and opens its step', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  await renderRouter(appDir, { initialUrl: '/your-size' });
  expect(screen.getByRole('header', { name: 'Your fit reference' })).toBeTruthy();
  await press('Add a tee you like');
  expect(screen).toHavePathname('/fit-reference');
  expect(screen).not.toHaveSearchParams({ first: '1' });
});

test('first run: Start checking sizes saves and lands on Check a link, never the fit reference', async () => {
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/body');
  expect(screen.getByRole('header', { name: 'Know your size before you buy.' })).toBeTruthy();
  await fireEvent.press(screen.getByText('cm, kg'));
  await fireEvent.changeText(screen.getByLabelText('Height'), '170');
  await fireEvent.changeText(screen.getByLabelText('Weight'), '65');
  await press('Start checking sizes');
  expect(screen).toHavePathname('/check');
  expect(storedBody()).toMatchObject({ heightCm: 170, weightKg: 65 });
  // Back can't return to the first-run form.
  expect(router.canGoBack()).toBe(false);
});

test('the Your size tab: Save stores the body, stays on the tab and says Saved', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  Storage.setItemSync(STORAGE_KEYS.units, JSON.stringify('metric'));
  await renderRouter(appDir, { initialUrl: '/your-size' });
  await fireEvent.changeText(screen.getByLabelText('Height'), '182');
  await press('Save');
  expect(screen).toHavePathname('/your-size');
  expect(storedBody()).toMatchObject({ heightCm: 182 });
  expect(announce).toHaveBeenCalledWith('Saved');
  expect(screen.getByText('Saved')).toBeTruthy();
  // Try it on from elsewhere now draws the new body.
  await act(() => router.push('/fitting-room'));
  expect(within(screen.getByTestId('stage')).getByLabelText(/^Mannequin, 182 cm tall/)).toBeTruthy();
  announce.mockRestore();
});
