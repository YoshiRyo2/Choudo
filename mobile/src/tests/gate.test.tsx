import Storage from 'expo-sqlite/kv-store';
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

// The real routes. renderRouter resolves this from the working directory (mobile/).
/** The Fitting room's Back (its mannequin's Front / Back toggle is a second "Back" in Jest's stand-in segmented control). */
const backButton = () => {
  const back = screen.getByTestId('fitting-room-back');
  expect(back).toHaveAccessibleName('Back');
  return back;
};
const appDir = './src/app';

beforeEach(() => {
  Storage.clearSync();
});

test('first launch, nothing stored: lands on Body, not the tabs', async () => {
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/body');
});

test('a stored body opens the Check tab', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/check');
  expect(screen.getByRole('header', { name: 'What size should I buy?' })).toBeTruthy();
});

test('the Fitting room opens on its own, with a Back button home', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  expect(screen).toHavePathname('/fitting-room');
  expect(screen.getByRole('button', { name: 'Edit body' })).toBeTruthy();
  expect(within(screen.getByTestId('stage')).getByLabelText(/^Mannequin, 175 cm tall/)).toBeTruthy();
  // A cold start straight into it: nothing to go back to, so Back goes home (Check a link).
  await fireEvent.press(backButton());
  expect(screen).toHavePathname('/check');
});

test('a corrupt stored body is treated as none', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, '{"heightCm": "tall"');
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/body');
});

test('Edit body in the Fitting room opens the Body screen', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  await fireEvent.press(screen.getByRole('button', { name: 'Edit body' }));
  expect(screen).toHavePathname('/body');
});

// Last: it saves through the hooks, and what they save lasts the rest of this file.
test('first run end to end: Body, then Skip for now on the fit reference, lands in the tabs', async () => {
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/body');
  await fireEvent.press(screen.getByText('cm, kg'));
  await fireEvent.changeText(screen.getByLabelText('Height'), '170');
  await fireEvent.changeText(screen.getByLabelText('Weight'), '65');
  await fireEvent.press(screen.getByRole('button', { name: 'Go to fitting room' }));
  expect(screen).toHavePathname('/fit-reference');
  await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
  expect(screen).toHavePathname('/check');
  expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.body)!)).toMatchObject({ heightCm: 170, weightKg: 65 });
  expect(Storage.getItemSync(STORAGE_KEYS.anchor)).toBeNull();
});
