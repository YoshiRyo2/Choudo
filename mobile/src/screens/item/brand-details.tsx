import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BODY_CHARTS, earnsCommission, type BrandProduct } from '@choudo/core/domain/links';
import type { BodyRecord, ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, brandChartAnswer, COMMISSION_LINE } from '@choudo/core/ui-logic/brandText';
import { ALSO_FITS_YOU, forYouLine, MEASUREMENTS_STAY, shopButtonSize } from '@choudo/core/ui-logic/itemText';
import { alsoFits } from '@choudo/core/ui-logic/state/feed';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { AskMissing } from '@/components/ask-missing';
import { BrandPhoto } from '@/components/brand-photo';
import { FitFeedback } from '@/components/fit-feedback';
import { ShopButton } from '@/components/shop-button';
import { ThemedText } from '@/components/themed-text';
import { colors, fonts, radius } from '@/theme';

import { BrandFit } from './brand-fit';

/** The size on show for a brand's piece: the one she picked, else hers. */
export function useBrandSize(product: BrandProduct, shop: ShopBody) {
  const { size: suggested, need } = brandAnswer(product, shop);
  // Your size, when it's one the piece is made in.
  const yours = product.sizes.includes(suggested) ? suggested : null;
  const places = brandChartAnswer(product, shop);
  const [picked, onSelect] = useState<string | null>(null);
  // Too big for every size: the largest is the closest.
  const size = picked ?? yours ?? (places.kind === 'too-big' ? places.largest : (product.sizesInStock[0] ?? product.sizes[0]!));
  return { size, yours, need, onSelect };
}

export interface BrandDetailsProps {
  product: BrandProduct;
  record: BodyRecord;
  /** She answered what the piece needs. */
  onRecordChange: (record: BodyRecord) => void;
  units: UnitSystem;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  /** The brand products "Also fits you" picks from. */
  candidates: readonly BrandProduct[];
  /** These three from useBrandSize. */
  size: string;
  yours: string | null;
  onSelect: (size: string) => void;
  onOpen: (item: BrandProduct) => void;
  onEditBody: () => void;
  /** Test mode: the measuring tape, until users have tried it. */
  showTape: boolean;
}

/** Everything about a brand's piece but its photo and name, on its item page and in the Why sheet: size by size, Shop, and others that fit. */
export function BrandDetails({ product, record, onRecordChange, units, shop, candidates, size, yours, onSelect, onOpen, onEditBody, showTape }: BrandDetailsProps) {
  const { need } = brandAnswer(product, shop);
  const others = alsoFits(product, candidates, shop);
  return (
    <>
      <AskMissing kind={product.kind} need={need} from={BODY_CHARTS[product.chartKey].brand} record={record} units={units} onChange={onRecordChange}>
        <BrandFit product={product} shop={shop} yours={yours} size={size} onSelect={onSelect} showTape={showTape} onEditBody={onEditBody} where="item" />
      </AskMissing>
      <View style={styles.shop}>
        <ShopButton product={product} size={yours === null ? undefined : shopButtonSize(size, product.sizesInStock)} stretch />
        <ThemedText variant="small" tone="muted">
          {MEASUREMENTS_STAY}
        </ThemedText>
        {earnsCommission(product) && (
          <ThemedText variant="small" tone="muted">
            {COMMISSION_LINE}
          </ThemedText>
        )}
        <FitFeedback productId={product.id} />
      </View>
      {others.length > 0 && <AlsoFits others={others} shop={shop} onOpen={onOpen} />}
    </>
  );
}

/** Up to three other pieces of the same kind you can buy in your size. */
function AlsoFits({ others, shop, onOpen }: { others: readonly BrandProduct[]; shop: ShopBody; onOpen: (item: BrandProduct) => void }) {
  const { width } = useWindowDimensions();
  const cell = (width - 2 * 20 - 2 * 12) / 3;
  return (
    <View style={styles.also}>
      <Text style={styles.alsoTitle} accessibilityRole="header">
        {ALSO_FITS_YOU}
      </Text>
      <View style={styles.alsoRow}>
        {others.map((other) => {
          const brand = BODY_CHARTS[other.chartKey].name;
          const line = forYouLine(brandAnswer(other, shop).size);
          return (
            <Pressable
              key={other.id}
              accessibilityRole="button"
              accessibilityLabel={`${brand} ${other.title}, ${line}`}
              onPress={() => onOpen(other)}
              style={({ pressed }) => [{ width: cell }, pressed && styles.pressed]}>
              <BrandPhoto product={other} style={[styles.alsoPhoto, { height: cell * 1.5 }]} width={400} />
              <Text style={styles.alsoBrand}>{brand}</Text>
              <Text style={styles.alsoLine}>{line}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shop: { gap: 10 },
  also: { gap: 12, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.line },
  alsoTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  alsoRow: { flexDirection: 'row', gap: 12 },
  alsoPhoto: { marginBottom: 6, borderRadius: radius.card },
  alsoBrand: { fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.muted },
  alsoLine: { fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.ink },
  pressed: { opacity: 0.7 },
});
