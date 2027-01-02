// expo-sqlite is native: tests get an in-memory key-value store with the same sync API.
jest.mock('expo-sqlite/kv-store', () => {
  const data = new Map<string, string>();
  const Storage = {
    getItemSync: (key: string) => data.get(key) ?? null,
    setItemSync: (key: string, value: string) => void data.set(key, value),
    removeItemSync: (key: string) => data.delete(key),
    clearSync: () => {
      data.clear();
      return true;
    },
  };
  return { __esModule: true, default: Storage, Storage };
});

// The segmented control is SwiftUI on iOS, which Jest can't render: tests get the JS
// version @expo/ui vendors for the web (same props, a tappable button per segment).
jest.mock('@expo/ui/community/segmented-control', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  const { SegmentedControl: Vendor } = jest.requireActual(
    '../node_modules/@expo/ui/build/community/segmented-control/vendor/SegmentedControl',
  );
  // The JS twin drops accessibilityLabel; the native control keeps it, so keep it here too.
  const SegmentedControl = (props: { accessibilityLabel?: string }) =>
    createElement(View, { accessibilityLabel: props.accessibilityLabel }, createElement(Vendor, props));
  return { __esModule: true, default: SegmentedControl, SegmentedControl };
});

// Gesture Handler's mocks: gestures don't reach a native module, jest-utils can fire them.
require('react-native-gesture-handler/jestSetup');
// Reanimated's resolver gives Worklets its web build, which has no UI runtime to bind to:
// Gesture Handler takes its web no-op for that too.
jest.mock('react-native-gesture-handler/lib/module/handlers/gestures/installUIRuntimeBindings', () =>
  jest.requireActual('react-native-gesture-handler/lib/module/handlers/gestures/installUIRuntimeBindings.web'),
);

// Reanimated gets its frame callbacks ready on the frame after it loads, which never comes in a test
// that starts on fake timers: here that frame comes at once.
require('react-native-worklets');
const { requestAnimationFrame } = globalThis;
globalThis.requestAnimationFrame = (callback) => {
  callback(performance.now());
  return 0;
};
const { setUpTests, useFrameCallback } = require('react-native-reanimated');
void useFrameCallback;
globalThis.requestAnimationFrame = requestAnimationFrame;

// Reanimated's test mode: animations jump to their end, useReducedMotion reads false.
setUpTests();
