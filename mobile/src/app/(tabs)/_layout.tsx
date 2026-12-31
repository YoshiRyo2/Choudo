import { NativeTabs } from 'expo-router/native-tabs';

import { useStarted } from '@/hooks/use-started';
import { useBrandProducts } from '@/links/brand-feed';
import { colors } from '@/theme';

/** Where a link to a hidden tab lands (the router's own choice would be the first tab in the bar). */
export const unstable_settings = { anchor: 'your-size' };

/**
 * For you, Check a link, Saved, Your size. The Fitting room isn't a tab: Try it on pushes it over them.
 * With no brand photos to show (a store build, for now) there's no For you, and nothing may link to it.
 */
export default function TabsLayout() {
  const hasFeed = useBrandProducts().length > 0;
  return (
    // The bar comes with the first sizes, on the page she's already on: nothing is opened or replaced.
    <NativeTabs tintColor={colors.ink} hidden={!useStarted()}>
      {/* The website's order. Where the app opens: src/app/index.tsx. */}
      <NativeTabs.Trigger name="discover" hidden={!hasFeed}>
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
