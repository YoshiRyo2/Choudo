import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { BodyModel } from '@choudo/core/domain/body';
import { BODY_CHARTS, type BrandProduct, type PieceKind } from '@choudo/core/domain/links';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { BETTER_FITS_TEXT } from '@choudo/core/ui-logic/checkText';
import { forYouLine } from '@choudo/core/ui-logic/itemText';

import { BrandPhoto } from '@/components/brand-photo';
import { colors, fonts, radius, spacing } from '@/theme';

export interface BetterFitsProps {
  items: readonly BrandProduct[];
  kind: PieceKind;
  model: BodyModel;
  onOpenItem: (item: BrandProduct) => void;
}

/** Between the two columns. */
const GAP = 12;

/** Pieces like the pasted one that fit you in one size (the website's BetterFits): two to a row, each opening its item page. */
export function BetterFits({ items, kind, model, onOpenItem }: BetterFitsProps) {
  const { width } = useWindowDimensions();
  // The Check screen's 16 pt edges.
  const cell = (width - 2 * spacing.md - GAP) / 2;
  return (
    <View style={styles.section} testID="better-fits">
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          {BETTER_FITS_TEXT.title}
        </Text>
        <Text style={styles.why}>{BETTER_FITS_TEXT.why(kind)}</Text>
      </View>
      <View style={styles.grid}>
        {items.map((item) => {
          const brand = BODY_CHARTS[item.chartKey].name;
          const line = forYouLine(brandAnswer(item, model).size);
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${brand} ${item.title}, ${line}`}
              onPress={() => onOpenItem(item)}
              style={({ pressed }) => [{ width: cell }, pressed && styles.pressed]}>
              <BrandPhoto key={item.id} product={item} style={[styles.photo, { height: (cell * 5) / 4 }]} width={500} />
              <Text style={styles.brand}>{brand}</Text>
              <Text style={styles.name} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.line}>{line}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.line },
  head: { gap: 4 },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  why: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 20 },
  photo: { marginBottom: 8, borderRadius: radius.s },
  brand: { fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.muted },
  name: { marginTop: 2, fontFamily: fonts.display, fontSize: 15, lineHeight: 19, color: colors.ink },
  line: { marginTop: 4, fontFamily: fonts.textSemiBold, fontSize: 13, lineHeight: 18, color: colors.ink },
  pressed: { opacity: 0.7 },
});
