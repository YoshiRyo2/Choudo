import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, fonts } from '@/theme';

export interface HangTagProps {
  size: string;
  note: string;
  style?: ViewStyle;
  testID?: string;
}

/**
 * The peach size label (the web HangTag): a punched hole, the size in Bodoni, a note under it.
 * Decorative here: hidden from VoiceOver, so the screen's own words say what it means.
 */
export function HangTag({ size, note, style, testID }: HangTagProps) {
  return (
    <View
      testID={testID}
      style={[styles.tag, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={styles.hole} />
      <Text style={styles.size}>{size}</Text>
      <Text style={styles.note}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignItems: 'center',
    gap: 1,
    minWidth: 36,
    paddingTop: 7,
    paddingBottom: 6,
    paddingHorizontal: 9,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: colors.brand,
  },
  hole: { width: 5, height: 5, marginBottom: 2, borderRadius: 2.5, backgroundColor: colors.bg },
  size: { fontFamily: fonts.displaySemiBold, fontSize: 20, lineHeight: 20, color: colors.ink },
  note: { fontFamily: fonts.textSemiBold, fontSize: 12, lineHeight: 14, color: colors.ink },
});
