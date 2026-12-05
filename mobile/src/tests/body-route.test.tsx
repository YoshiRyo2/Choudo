import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderRouter, screen, within, type RenderRouterResult } from 'expo-router/testing-library';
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

/** The root stack's route names: one (tabs), never a second copy stacked over a pushed screen. */
const rootRoutes = () => {
  const root = (screen as unknown as RenderRouterResult).getRouterState()!.routes[0]!.state as { routes: { name: string }[] };
  return root.routes.map((r) => r.name);
};

test('Edit body in the Fitting room goes back to the one tab bar, on Your size', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  await renderRouter(appDir, { initialUrl: '/check' });
  await act(() => router.push('/fitting-room'));
  await press('Edit body');
  expect(screen).toHavePathname('/your-size');
  expect(rootRoutes()).toEqual(['(tabs)']);
  expect(screen.getByRole('header', { name: 'Your size' })).toBeTruthy();
});

test('an Add … link in Fit details over the Fitting room goes back to the one tab bar, on Your size', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  await renderRouter(appDir, { initialUrl: '/check' });
  await act(() => router.push('/fitting-room'));
  await act(() => router.push('/fit-details?garmentId=gildan-5000&size=M&from=fitting'));
  await fireEvent.press(screen.getAllByRole('link', { name: /^Add / })[0]!);
  expect(screen).toHavePathname('/your-size');
  expect(rootRoutes()).toEqual(['(tabs)']);
});

test('units changed in the Fitting room reach the mounted Your size tab, and Save keeps them', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  Storage.setItemSync(STORAGE_KEYS.units, JSON.stringify('imperial'));
  await renderRouter(appDir, { initialUrl: '/your-size' });
  expect(screen.getByLabelText('Feet')).toBeTruthy();
  await act(() => router.push('/fitting-room'));
  await fireEvent.press(screen.getByText('cm'));
  expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.units)!)).toBe('metric');
  await act(() => router.back());
  expect(screen.getByLabelText('Height')).toBeTruthy();
  await press('Save');
  expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.units)!)).toBe('metric');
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

test('first run (development, so brand products): Show me clothes that fit saves and lands on For you, never the fit reference', async () => {
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/body');
  expect(screen.getByRole('header', { name: 'Clothes from every brand, in your size.' })).toBeTruthy();
  await fireEvent.press(screen.getByText('cm, kg'));
  await fireEvent.changeText(screen.getByLabelText('Height'), '170');
  await fireEvent.changeText(screen.getByLabelText('Weight'), '65');
  await press('Show me clothes that fit');
  expect(screen).toHavePathname('/discover');
  expect(storedBody()).toMatchObject({ heightCm: 170, weightKg: 65 });
  // Back can't return to the first-run form.
  expect(router.canGoBack()).toBe(false);
});

test('the Your size tab: Save stores the body, stays on the tab and says Saved', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(BODY));
  Storage.setItemSync(STORAGE_KEYS.units, JSON.stringify('metric'));
  await renderRouter(appDir, { initialUrl: '/your-size' });
  // React Native's Jest setup already mocks AccessibilityInfo, so the spy is that shared mock:
  // clear the call from the test before (it presses Save too).
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
  announce.mockClear();
  await fireEvent.changeText(screen.getByLabelText('Height'), '182');
  await press('Save');
  expect(screen).toHavePathname('/your-size');
  expect(storedBody()).toMatchObject({ heightCm: 182 });
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenCalledWith('Saved', { queue: true });
  expect(screen.getByText('Saved')).toBeTruthy();
  // Try it on from elsewhere now draws the new body.
  await act(() => router.push('/fitting-room'));
  expect(within(screen.getByTestId('stage')).getByLabelText(/^Mannequin, 182 cm tall/)).toBeTruthy();
  announce.mockRestore();
});
