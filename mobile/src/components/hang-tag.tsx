import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts } from '@/theme';

export interface HangTagProps {
  size: string;
  note?: string;
  /** `card` on a For you photo; `item`, larger, hanging off the item page's photo. */
  scale?: 'card' | 'item';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * The peach size label pinned to a product photo (the web HangTag): a punched hole, the size in
 * Bodoni, a note under it. VoiceOver reads it as "M, your size".
 */
export function HangTag({ size, note = 'for you', scale = 'card', style, testID }: HangTagProps) {
  const item = scale === 'item';
  return (
    <View
      testID={testID}
      style={[styles.tag, item ? styles.tagItem : styles.tagCard, style]}
      accessible
      accessibilityLabel={`${size}, ${note}`}>
      <View style={[styles.hole, item && styles.holeItem]} />
      <Text style={[styles.size, item && styles.sizeItem]}>{size}</Text>
      <Text style={[styles.note, item && styles.noteItem]}>{note}</Text>
    </View>
  );
}

/** The tag on one piece's photo: your size, or the one you're looking at (the web SizeTag). */
export const sizeTagNote = (size: string, yours: string): string => (size === yours ? 'your size' : 'trying on');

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
    // Swings from the hole, as the web's transform-origin 50% 8px.
    transformOrigin: '50% 8px',
  },
  tagCard: { transform: [{ rotate: '-5deg' }] },
  tagItem: { minWidth: 58, paddingTop: 9, paddingBottom: 8, paddingHorizontal: 12, transform: [{ rotate: '4deg' }] },
  hole: { width: 5, height: 5, marginBottom: 2, borderRadius: 2.5, backgroundColor: colors.bg },
  holeItem: { width: 7, height: 7, borderRadius: 3.5 },
  size: { fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 22, color: colors.dark },
  sizeItem: { fontSize: 34, lineHeight: 36 },
  note: { fontFamily: fonts.textBold, fontSize: 9, lineHeight: 12, color: colors.dark },
  noteItem: { fontSize: 10, lineHeight: 13 },
});
