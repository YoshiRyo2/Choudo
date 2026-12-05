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

test('first launch, nothing stored: lands on Body, not the tabs', async () => {
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/body');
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
  expect(screen.getByRole('button', { name: 'Edit body' })).toBeTruthy();
  expect(within(screen.getByTestId('stage')).getByLabelText(/^Mannequin, 175 cm tall/)).toBeTruthy();
  // A cold start straight into it: nothing to go back to, so Back goes home (For you in development).
  await fireEvent.press(backButton());
  expect(screen).toHavePathname('/discover');
});

test('a corrupt stored body is treated as none', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, '{"heightCm": "tall"');
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/body');
});

test('Edit body in the Fitting room opens Your size', async () => {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
  await renderRouter(appDir, { initialUrl: '/fitting-room' });
  await fireEvent.press(screen.getByRole('button', { name: 'Edit body' }));
  expect(screen).toHavePathname('/your-size');
});

// Last: it saves through the hooks, and what they save lasts the rest of this file.
test('first run end to end (development): Your size, then straight to For you', async () => {
  await renderRouter(appDir, { initialUrl: '/' });
  expect(screen).toHavePathname('/body');
  await fireEvent.press(screen.getByText('cm, kg'));
  await fireEvent.changeText(screen.getByLabelText('Height'), '170');
  await fireEvent.changeText(screen.getByLabelText('Weight'), '65');
  await fireEvent.press(screen.getByRole('button', { name: 'Show me clothes that fit' }));
  expect(screen).toHavePathname('/discover');
  expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.body)!)).toMatchObject({ heightCm: 170, weightKg: 65 });
  expect(Storage.getItemSync(STORAGE_KEYS.anchor)).toBeNull();
});
