import { useFocusEffect, useRouter, useSegments, type Href } from 'expo-router';
import { useCallback } from 'react';

/**
 * Goes to one of the tabs, drawn in place of a screen. When the tabs are already there (a link opened while the app
 * is running) it goes back to them, closing what's over them: a <Redirect> would stack a second set on top.
 */
export function ToTab({ href }: { href: Href }) {
  const router = useRouter();
  // From a tab there's nothing to close, only another tab to show.
  const inTabs = useSegments()[0] === '(tabs)';
  useFocusEffect(
    useCallback(() => {
      if (inTabs) router.replace(href);
      else router.dismissTo(href);
    }, [router, href, inTabs]),
  );
  return null;
}
