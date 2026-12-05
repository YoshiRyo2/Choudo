import Storage from 'expo-sqlite/kv-store';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import TabsLayout from '@/app/(tabs)/_layout';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';

// Native tabs draw nothing in Jest: a stand-in that writes each trigger out as
// "<route>: <label> (<SF Symbol>)", in order.
jest.mock('expo-router/native-tabs', () => {
  const { Text: T, View: V } = jest.requireActual('react-native');
  const Trigger = ({ name, children }: { name: string; children: ReactNode }) => (
    <V testID="trigger" accessibilityLabel={name}>
      {children}
    </V>
  );
  Trigger.Icon = ({ sf }: { sf: string }) => <T testID="icon">{sf}</T>;
  Trigger.Label = ({ children }: { children: ReactNode }) => <T testID="label">{children}</T>;
  const NativeTabs = ({ children }: { children: ReactNode }) => <V>{children}</V>;
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify({ heightCm: 175, weightKg: 70, bodyType: 'mens' }));
});

test('four tabs in order, as on the website: For you, Check a link, Saved, Your size; no Fitting room', async () => {
  await render(<TabsLayout />);
  const triggers = screen.getAllByTestId('trigger').map((t) => t.props.accessibilityLabel);
  expect(triggers).toEqual(['discover', 'check', 'closet', 'your-size']);
  expect(screen.getAllByTestId('label').map((l) => l.props.children)).toEqual(['For you', 'Check a link', 'Saved', 'Your size']);
  expect(screen.getAllByTestId('icon').map((l) => l.props.children)).toEqual(['square.grid.2x2', 'link', 'heart', 'ruler']);
  expect(screen.queryByText('Fitting room')).toBeNull();
  // Unused here, kept so the stand-in's imports type-check.
  void Text;
  void View;
});
