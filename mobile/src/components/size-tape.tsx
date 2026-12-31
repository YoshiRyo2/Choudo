import { Pressable, StyleSheet, Text, View } from 'react-native';
import { listWords } from '@choudo/core/ui-logic/checkText';

import { colors, fonts, radius } from '@/theme';

export interface SizeTapeProps {
  brand: string;
  sizes: readonly string[];
  selected: string;
  /** Where each measurement falls: 0 the tape's start, 1 its end (itemText's tapeMarks). */
  marks: { label: string; at: number }[];
  onSelect: (size: string) => void;
}

/** Labels closer than this (a share of the tape) would touch on a phone. */
const LABEL_ROOM = 0.13;
const LABEL_HEIGHT = 16;

/** Each mark's label row: the first row with room for it (the website's SizeTape). */
export function labelRows(marks: readonly { at: number }[]): number[] {
  const rows: number[][] = [];
  return marks.map(({ at }) => {
    const free = rows.findIndex((taken) => taken.every((other) => Math.abs(other - at) >= LABEL_ROOM));
    const row = free === -1 ? rows.length : free;
    rows[row] = [...(rows[row] ?? []), at];
    return row;
  });
}

const percent = (at: number) => `${Number((at * 100).toFixed(2))}%` as const;

/** A measuring tape of a brand's sizes, marked where you fall on it (Test mode, as on the website). */
export function SizeTape({ brand, sizes, selected, marks, onSelect }: SizeTapeProps) {
  const names = marks.map((m) => m.label);
  const verb = names.length > 1 || names[0] === 'hips' ? 'fall' : 'falls';
  const rows = labelRows(marks);
  const rowCount = Math.max(0, ...rows) + 1;

  return (
    <View accessibilityLabel={`Where your ${listWords(names, 'and')} ${verb} on ${brand}’s sizes`}>
      <View style={styles.strip}>
        <View style={styles.ticks} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
        {sizes.map((size) => {
          const on = size === selected;
          return (
            <Pressable
              key={size}
              accessibilityRole="button"
              accessibilityLabel={size}
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(size)}
              style={[styles.size, on && styles.sizeOn]}>
              <Text style={[styles.sizeText, on && styles.sizeTextOn]}>{size}</Text>
            </Pressable>
          );
        })}
        {marks.map(({ label, at }) => (
          <View key={label} testID="tape-mark" pointerEvents="none" accessibilityElementsHidden style={[styles.mark, { left: percent(at) }]} />
        ))}
      </View>
      <View style={{ height: rowCount * LABEL_HEIGHT + 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {marks.map(({ label, at }, i) => (
          <Text key={label} style={[styles.label, { top: 4 + rows[i]! * LABEL_HEIGHT, left: percent(at), transform: [{ translateX: `-${at * 100}%` }] }]}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', height: 46, borderRadius: radius.s, backgroundColor: colors.tape, overflow: 'hidden' },
  // The ruler's edge along the top (the website draws a tick every 7 px).
  ticks: { position: 'absolute', top: 0, left: 0, right: 0, height: 8, borderTopWidth: 1, borderTopColor: colors.dark },
  size: { flex: 1, minWidth: 0, minHeight: 44, paddingTop: 8, alignItems: 'center', justifyContent: 'center', borderRadius: radius.s },
  sizeOn: { backgroundColor: colors.dark },
  sizeText: { fontFamily: fonts.textExtraBold, fontSize: 14, lineHeight: 18, color: colors.dark },
  sizeTextOn: { color: colors.tape },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 3, marginLeft: -1.5, backgroundColor: colors.dark, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.tape },
  label: { position: 'absolute', fontFamily: fonts.textExtraBold, fontSize: 12, lineHeight: LABEL_HEIGHT, color: colors.stamp },
});
