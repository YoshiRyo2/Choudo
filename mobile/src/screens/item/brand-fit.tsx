import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, brandChartAnswer, brandTrust, soldOutNote } from '@choudo/core/ui-logic/brandText';
import { TRUST_WORD } from '@choudo/core/ui-logic/feedCard';
import { brandSizeLine, tapeMarks } from '@choudo/core/ui-logic/itemText';

import { SizeTabs } from '@/components/size-tabs';
import { SizeTape } from '@/components/size-tape';
import { toneColor } from '@/components/tone';
import { colors, fonts } from '@/theme';

export interface BrandFitProps {
  /** A catalogue product, or a pasted link's piece Choudo doesn't have (Check a link). */
  product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes' | 'sizesInStock'>;
  shop: ShopBody;
  /** Your size, when it's one the piece is made in. */
  yours: string | null;
  /** Your size is pinned to a photo, so it isn't said again: whenever there's a size of yours, unless there's no photo. */
  tagged?: boolean;
  /** In place of the chart's headline: a shop with two kinds of sizes (`bothSystems`). */
  headline?: string | null;
  size: string;
  onSelect: (size: string) => void;
  showTape: boolean;
  onEditBody: () => void;
  /** Says her own size in Check's words, or the item page's. */
  where: 'check' | 'item';
}

/** A brand's piece, size by size (the website's BrandFit): its tabs, how the picked one fits by the brand's chart, how far to trust that, and whose chart it is. */
export function BrandFit({ product, shop, yours, tagged = yours !== null, headline, size, onSelect, showTape, onEditBody, where }: BrandFitProps) {
  const answer = brandAnswer(product, shop);
  // The sentence already says when one is sold out.
  const notes = size === yours ? answer.notes.filter((n) => n !== soldOutNote(size)) : [];
  const places = brandChartAnswer(product, shop);
  const trust = brandTrust(product, shop);
  // Nothing to say size by size until we know enough: just what to add.
  if (places.kind === 'missing' || !trust) return <Text style={styles.text}>{answer.headline}</Text>;

  // Her own size there isn't the chart's doing: the sentence says whose it is.
  const isOwn = places.kind === 'size' && places.own !== undefined;
  const lead = headline ?? (isOwn ? null : answer.headline);
  // Without a tag on a photo, the answer comes first; without a size of yours, why not.
  const first = [...(tagged || !lead ? [] : [lead]), ...(yours === null ? answer.notes : [])];

  return (
    <View style={styles.fit}>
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
          marks={tapeMarks(places, product, shop.bodyType)}
          onSelect={onSelect}
        />
      )}
      <View style={styles.block} accessibilityLiveRegion="polite">
        <Text style={styles.sentence}>{brandSizeLine(product, shop, size, where)}</Text>
        {notes.map((note) => (
          <Text key={note} style={styles.text}>
            {note}
          </Text>
        ))}
      </View>
      <View style={styles.trust}>
        <Text style={styles.trustText}>
          <Text style={[styles.bold, { color: toneColor[TRUST_WORD[trust.level].tone] }]}>{trust.lead}</Text>
          {trust.rest}
        </Text>
        {trust.action && (
          <Pressable accessibilityRole="button" onPress={onEditBody} style={styles.action} hitSlop={8}>
            <Text style={styles.actionText}>{trust.action}</Text>
          </Pressable>
        )}
        <Text style={styles.trustText}>{trust.basis}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fit: { gap: 20 },
  block: { gap: 8 },
  text: { fontFamily: fonts.text, fontSize: 16, lineHeight: 23, color: colors.ink },
  bold: { fontFamily: fonts.textBold },
  sentence: { fontFamily: fonts.display, fontSize: 21, lineHeight: 27, color: colors.ink },
  trust: { gap: 2 },
  trustText: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  action: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  actionText: { fontFamily: fonts.textSemiBold, fontSize: 13, lineHeight: 19, color: colors.ink, textDecorationLine: 'underline' },
});
