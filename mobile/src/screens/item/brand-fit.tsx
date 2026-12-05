import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BodyModel } from '@choudo/core/domain/body';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer, brandChartAnswer, brandTrust, soldOutNote } from '@choudo/core/ui-logic/brandText';
import { TRUST_WORD } from '@choudo/core/ui-logic/feedCard';
import { brandSizeLine, tapeMarks } from '@choudo/core/ui-logic/itemText';

import { SizeTabs } from '@/components/size-tabs';
import { SizeTape } from '@/components/size-tape';
import { toneColor } from '@/components/tone';
import { colors, fonts } from '@/theme';

export interface BrandFitProps {
  product: BrandProduct;
  model: BodyModel;
  /** Your size, when it's one the piece is made in. */
  yours: string | null;
  size: string;
  onSelect: (size: string) => void;
  showTape: boolean;
  onEditBody: () => void;
}

/** A brand's piece, size by size (the website's BrandFit): its tabs, how the picked one fits by the brand's chart, and how far to trust that. */
export function BrandFit({ product, model, yours, size, onSelect, showTape, onEditBody }: BrandFitProps) {
  const answer = brandAnswer(product, model);
  // Without a size of yours (so no tag on the photo), why not comes first.
  const first = yours === null ? [answer.headline, ...answer.notes] : [];
  // The sentence already says when one is sold out.
  const notes = size === yours ? answer.notes.filter((n) => n !== soldOutNote(size)) : [];
  const trust = brandTrust(product, model);
  const [trustLead, trustWhy = ''] = trust.line.split(/(?=:)/);

  return (
    <>
      {first.length > 0 && (
        <View style={styles.block}>
          {first.map((line, i) => (
            <Text key={line} style={[styles.text, i === 0 && styles.bold]}>
              {line}
            </Text>
          ))}
        </View>
      )}
      <SizeTabs sizes={product.sizes} selected={size} soldOut={product.sizes.filter((s) => !product.sizesInStock.includes(s))} onSelect={onSelect} />
      {showTape && (
        <SizeTape
          brand={BODY_CHARTS[product.chartKey].name}
          sizes={product.sizes}
          selected={size}
          marks={tapeMarks(brandChartAnswer(product, model), product, model.measurements.bodyType)}
          onSelect={onSelect}
        />
      )}
      <View style={styles.block} accessibilityLiveRegion="polite">
        <Text style={styles.sentence}>{brandSizeLine(product, model, size)}</Text>
        {notes.map((note) => (
          <Text key={note} style={styles.text}>
            {note}
          </Text>
        ))}
      </View>
      <View style={styles.trust}>
        <Text style={styles.trustText}>
          <Text style={[styles.bold, { color: toneColor[TRUST_WORD[trust.level].tone] }]}>{trustLead}</Text>
          {trustWhy}
        </Text>
        {trust.action && (
          <Pressable accessibilityRole="button" onPress={onEditBody} style={styles.action} hitSlop={8}>
            <Text style={styles.actionText}>{trust.action}</Text>
          </Pressable>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  text: { fontFamily: fonts.text, fontSize: 16, lineHeight: 23, color: colors.ink },
  bold: { fontFamily: fonts.textBold },
  sentence: { fontFamily: fonts.display, fontSize: 21, lineHeight: 27, color: colors.ink },
  trust: { gap: 2 },
  trustText: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  action: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  actionText: { fontFamily: fonts.textSemiBold, fontSize: 13, lineHeight: 19, color: colors.ink, textDecorationLine: 'underline' },
});
