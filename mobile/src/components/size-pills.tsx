import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PieceKind } from '@choudo/core/domain/links';
import { columns, KIND_LABEL } from '@choudo/core/ui-logic/screens/yourSize';

import { useStacked } from '@/hooks/use-stacked';
import { colors, fonts, radius } from '@/theme';

export interface SizePillsProps {
  /** What they're the sizes of. */
  label: string;
  /** `size` as on the shop's chart, `label` as its button says it. */
  sizes: readonly { size: string; label: string; picked?: boolean }[];
  /** Said after each size ("M, tops"), where two groups are on one screen. */
  kind?: PieceKind;
  /** The darker edge, where they stand on their own as a question's answers. */
  edge?: boolean;
  /** `picked` when it was already hers. */
  onPick: (size: string, picked: boolean) => void;
}

/** A shop's sizes to tap, in whole rows. */
export function SizePills({ label, sizes, kind, edge, onPick }: SizePillsProps) {
  const across = useStacked() ? 3 : columns(sizes.length);
  const rows = Array.from({ length: Math.ceil(sizes.length / across) }, (_, i) => sizes.slice(i * across, (i + 1) * across));
  return (
    <View accessibilityLabel={label} style={styles.rows}>
      {rows.map((row) => (
        <View key={row[0]!.size} testID="size-row" style={styles.row}>
          {row.map(({ size, label: says, picked = false }) => (
            <Pressable
              key={size}
              accessibilityRole="button"
              accessibilityLabel={kind && `${says}, ${KIND_LABEL[kind].toLowerCase()}`}
              accessibilityState={{ selected: picked }}
              onPress={() => onPick(size, picked)}
              style={({ pressed }) => [styles.pill, edge && styles.edge, picked && styles.picked, pressed && styles.pressed]}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.size, picked && styles.onBrand]}>
                {says}
              </Text>
            </Pressable>
          ))}
          {/* The last row's pills are as wide as the others'. */}
          {Array.from({ length: across - row.length }, (_, i) => (
            <View key={i} style={styles.space} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  pill: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  space: { flex: 1 },
  edge: { borderColor: colors.fieldEdge },
  picked: { backgroundColor: colors.brand, borderColor: colors.brand },
  pressed: { opacity: 0.7 },
  size: { fontFamily: fonts.displayBold, fontSize: 19, lineHeight: 25, color: colors.ink },
  onBrand: { color: colors.dark },
});
