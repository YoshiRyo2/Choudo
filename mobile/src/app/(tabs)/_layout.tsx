import { NativeTabs } from 'expo-router/native-tabs';

import { useStarted } from '@/hooks/use-started';
import { colors } from '@/theme';

/** For you, Check a link, Saved, Your size. The Fitting room isn't a tab: Try it on pushes it over them. */
export default function TabsLayout() {
  return (
    // The bar comes with the first sizes, on the page she's already on: nothing is opened or replaced.
    <NativeTabs tintColor={colors.ink} hidden={!useStarted()}>
      {/* The website's order. Where the app opens: src/app/index.tsx. */}
      <NativeTabs.Trigger name="discover">
        <NativeTabs.Trigger.Icon sf="square.grid.2x2" md="grid_view" />
        <NativeTabs.Trigger.Label>For you</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="check">
        <NativeTabs.Trigger.Icon sf="link" md="link" />
        <NativeTabs.Trigger.Label>Check a link</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="closet">
        <NativeTabs.Trigger.Icon sf="heart" md="favorite" />
        <NativeTabs.Trigger.Label>Saved</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="your-size">
        <NativeTabs.Trigger.Icon sf="ruler" md="straighten" />
        <NativeTabs.Trigger.Label>Your size</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
