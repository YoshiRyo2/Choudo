import Storage from 'expo-sqlite/kv-store';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import TabsLayout from '@/app/(tabs)/_layout';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { StartedProvider } from '@/hooks/use-started';
import { colors } from '@/theme';

// Native tabs draw nothing in Jest: a stand-in that writes each trigger out as
// "<route>: <label> (<SF Symbol>)", in order.
jest.mock('expo-router/native-tabs', () => {
  const { Text: T, View: V } = jest.requireActual('react-native');
  // A hidden trigger isn't in the bar.
  const Trigger = ({ name, hidden, contentStyle, children, ...options }: { name: string; hidden?: boolean; contentStyle?: ViewStyle; children: ReactNode }) =>
    hidden ? null : (
      <V testID="trigger" accessibilityLabel={name} style={contentStyle} {...options}>
        {children}
      </V>
    );
  Trigger.Icon = ({ sf }: { sf: string }) => <T testID="icon">{sf}</T>;
  Trigger.Label = ({ children }: { children: ReactNode }) => <T testID="label">{children}</T>;
  const NativeTabs = ({ hidden, children }: { hidden?: boolean; children: ReactNode }) => (
    <V testID="bar" accessibilityLabel={hidden ? 'hidden' : 'shown'}>
      {children}
    </V>
  );
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});

let mockDevTools = false;
jest.mock('@/utils/dev-tools', () => ({
  get DEV_TOOLS() {
    return mockDevTools;
  },
}));
const g = globalThis as { __DEV__?: boolean };
const wasDev = g.__DEV__;
const labels = () => screen.getAllByTestId('label').map((l) => l.props.children);

afterEach(() => {
  g.__DEV__ = wasDev;
});

beforeEach(() => {
  mockDevTools = false;
  Storage.clearSync();
  forgetThisLaunch();
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
});

test('four tabs in order, as on the website: For you, Check a link, Saved, Your size; no Fitting room', async () => {
  await render(<TabsLayout />, { wrapper: StartedProvider });
  expect(screen.getByLabelText('shown')).toBeTruthy();
  const triggers = screen.getAllByTestId('trigger').map((t) => t.props.accessibilityLabel);
  expect(triggers).toEqual(['discover', 'check', 'closet', 'your-size']);
  expect(screen.getAllByTestId('label').map((l) => l.props.children)).toEqual(['For you', 'Check a link', 'Saved', 'Your size']);
  expect(screen.getAllByTestId('icon').map((l) => l.props.children)).toEqual(['square.grid.2x2', 'link', 'heart', 'ruler']);
  expect(screen.queryByText('Fitting room')).toBeNull();
  // Unused here, kept so the stand-in's imports type-check.
  void Text;
  void View;
});

test('For you lays itself out: a slide is exactly the window, and pressing its tab again never scrolls the feed', async () => {
  await render(<TabsLayout />, { wrapper: StartedProvider });
  expect(screen.getByLabelText('discover').props).toMatchObject({ disableAutomaticContentInsets: true, disableScrollToTop: true });
});

test('before there are sizes: the same four, with the bar hidden', async () => {
  Storage.removeItemSync(STORAGE_KEYS.body);
  await render(<TabsLayout />, { wrapper: StartedProvider });
  expect(screen.getByLabelText('hidden')).toBeTruthy();
  expect(screen.getAllByTestId('trigger')).toHaveLength(4);
});

test('every tab is plum before its screen has drawn, so none flashes light', async () => {
  await render(<TabsLayout />, { wrapper: StartedProvider });
  for (const trigger of screen.getAllByTestId('trigger')) expect(trigger).toHaveStyle({ backgroundColor: colors.bg });
});

test('a store build with no brand photos to show: no For you', async () => {
  g.__DEV__ = false;
  await render(<TabsLayout />, { wrapper: StartedProvider });
  expect(labels()).toEqual(['Check a link', 'Saved', 'Your size']);
});

test('Test mode in a fit-test build brings For you back', async () => {
  g.__DEV__ = false;
  mockDevTools = true;
  Storage.setItemSync(STORAGE_KEYS.testMode, JSON.stringify(true));
  await render(<TabsLayout />, { wrapper: StartedProvider });
  expect(labels()).toEqual(['For you', 'Check a link', 'Saved', 'Your size']);
});
