import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

export interface SizeTabsProps {
  sizes: readonly string[];
  selected: string;
  /** Still worth a look, so they can be picked (struck through, and "sold out" to VoiceOver). */
  soldOut: readonly string[];
  onSelect: (size: string) => void;
}

/**
 * A piece's sizes as text tabs (the website's SizeTabs): a long row wraps, so every size shows.
 * Each says "Size" itself: iOS never reads the row's own label.
 */
export function SizeTabs({ sizes, selected, soldOut, onSelect }: SizeTabsProps) {
  return (
    <View style={styles.row} accessibilityLabel="Sizes" accessibilityRole="tablist">
      {sizes.map((size) => {
        const on = size === selected;
        const gone = soldOut.includes(size);
        return (
          <Pressable
            key={size}
            accessibilityRole="button"
            accessibilityLabel={gone ? `Size ${size}, sold out` : `Size ${size}`}
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(size)}
            style={[styles.tab, on && styles.on]}>
            <Text style={[styles.label, on && styles.labelOn, gone && styles.soldOut]}>{size}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4, borderBottomWidth: 1, borderBottomColor: colors.line },
  tab: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 6,
    marginBottom: -1,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  on: { borderBottomColor: colors.ink },
  label: { fontFamily: fonts.text, fontSize: 14, lineHeight: 18, color: colors.muted },
  labelOn: { fontFamily: fonts.textBold, color: colors.ink },
  soldOut: { textDecorationLine: 'line-through' },
});
