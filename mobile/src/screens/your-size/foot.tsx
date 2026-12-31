import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme';

/** What stays at the bottom of a question, under what scrolls. */
export function Foot({ children, bottom }: { children: ReactNode; bottom?: number }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.foot, { paddingBottom: bottom ?? 12 + insets.bottom }]}>{children}</View>;
}

const styles = StyleSheet.create({
  foot: { paddingTop: 12, paddingHorizontal: 24, alignItems: 'center', backgroundColor: colors.bg },
});
