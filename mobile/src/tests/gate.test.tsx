import Storage from 'expo-sqlite/kv-store';
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

// The real routes. renderRouter resolves this from the working directory (mobile/).
/** The Fitting room's Back: spoken as "Back from the Fitting room", so VoiceOver can tell it from the mannequin's Back side. */
const backButton = () => {
  const back = screen.getByTestId('fitting-room-back');
  expect(back).toHaveAccessibleName('Back from the Fitting room');
  return back;
};
const appDir = './src/app';

beforeEach(() => {
  Storage.clearSync();
});

test('a stored body opens the tabs: For you in development (it has brand products)', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/discover');
});

test('the Fitting room opens on its own, with a Back button home', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  expect(screen).toHavePathname('/fitting-room');
  expect(screen.getByRole('button', { name: 'Your size' })).toBeTruthy();
  expect(within(screen.getByTestId('stage')).getByLabelText(/^Mannequin, 175 cm tall/)).toBeTruthy();
  // A cold start straight into it: nothing to go back to, so Back goes home (For you in development).
  await fireEvent.press(backButton());
  expect(screen).toHavePathname('/discover');
});

test('Your size in the Fitting room opens Your size', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  await fireEvent.press(screen.getByRole('button', { name: 'Your size' }));
  expect(screen).toHavePathname('/your-size');
});
