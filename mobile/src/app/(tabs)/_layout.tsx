import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { useBody } from '@/hooks/use-body';
import { colors } from '@/theme';

/** For you, Check a link, Saved, Your size. The Fitting room isn't a tab: Try it on pushes it over them. */
export default function TabsLayout() {
  const [body] = useBody();
  // First run: nothing to fit until we know the body.
  if (body === null) return <Redirect href="/body" />;

  return (
    <NativeTabs tintColor={colors.ink}>
      {/* The website's order. The app opens on For you, or on Check a link when it has no brand products (src/app/index.tsx). */}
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
