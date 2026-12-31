import { useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';
import type { BodyModel } from '@choudo/core/domain/body';
import { fitAllSizes, type PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { modelNeeds, type BodyRecord } from '@choudo/core/domain/sizes';
import { brandText, CHECK_TEXT, colourLabel, garmentShopText, productBrand } from '@choudo/core/ui-logic/checkText';
import { yourSize } from '@choudo/core/ui-logic/fitText';
import { sizeTagNote } from '@choudo/core/ui-logic/itemText';
import type { ReadyFetched } from '@choudo/core/ui-logic/state/fetched';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { middleSize } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { AskHeight } from '@/components/ask-height';
import { Button } from '@/components/button';
import { FitAnswer } from '@/components/fit-answer';
import { GarmentIcon } from '@/components/garment-icon';
import { HangTag } from '@/components/hang-tag';
import { SizeTabs } from '@/components/size-tabs';
import { colors, fonts, light, radius, spacing } from '@/theme';

export interface ResultCardProps {
  fetched: ReadyFetched;
  /** Null until there's a height, which is asked for where the sizes go. */
  model: BodyModel | null;
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  preference: PreferenceSpec;
  units: UnitSystem;
  hasFitReference: boolean;
  onTryOn: (garment: Garment, size: string) => void;
  /** The product's page, in the in-app browser. */
  onOpenProduct: (url: string) => void;
  onEditBody: () => void;
  /** Another of the product's colours: stored with the entry, so the photo and "Try it on" use it. */
  onColor: (colorCode: string) => void;
}

/** The photo's largest size (the website's): 3:4, at most 360 pt tall, so the sizes and the answer start on the first screen. */
const PHOTO_MAX_HEIGHT = 360;

/**
 * One checked Uniqlo or Zara product (the website's ResultCard): the brand's photo with your size pinned
 * to it, its sizes, how the picked one fits (the fit engine's answer), its colours, and where to buy it
 * or try it on. Give it a `key` per garment so a new product starts on its own suggested size.
 */
export function ResultCard({ fetched, model, record, onRecordChange, preference, units, hasFitReference, onTryOn, onOpenProduct, onEditBody, onColor }: ResultCardProps) {
  const { garment, product } = fetched;
  const odds = useMemo(() => model && garmentOdds(model, garment, preference), [model, garment, preference]);
  const [picked, setPicked] = useState<string | null>(null);
  const size = picked ?? odds?.recommended ?? middleSize(garment);
  const yours = odds && yourSize(odds);
  const sizes = useRef<ViewInstance>(null);
  const colorName = product.colorName ? colourLabel(product.colorName) : null;
  const credit = brandText(productBrand(garment)).photoCredit;
  const { width } = useWindowDimensions();
  const photoWidth = Math.min(width - 2 * spacing.md, (PHOTO_MAX_HEIGHT * 3) / 4);

  return (
    <View style={styles.card} testID="check-result">
      <View testID="check-hero" style={[styles.hero, { width: photoWidth, height: (photoWidth * 4) / 3 }]}>
        <ProductPhoto key={product.imageUrl} garment={garment} uri={product.imageUrl} name={garment.name} credit={credit} />
        {yours !== null && <HangTag size={size} note={sizeTagNote(size, yours)} scale="item" style={styles.tag} />}
      </View>

      <View>
        <Text style={styles.brand}>{garment.brand}</Text>
        <Text style={styles.name} accessibilityRole="header">
          {garment.name}
        </Text>
        <Text style={styles.meta}>{[product.priceText, colorName, product.cutText].filter(Boolean).join(' · ')}</Text>
      </View>

      <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} answer={sizes} />
      {model && odds && (
        <View ref={sizes} style={styles.sizes}>
          <SizeTabs sizes={garment.sizes.map((s) => s.label)} selected={size} soldOut={[]} onSelect={setPicked} />
          <FitAnswer
            garment={garment}
            size={size}
            odds={odds}
            details={{ fits: fitAllSizes(model, garment), units, hasFitReference, bustFromBra: model.bra?.setsBust === true, onEditBody }}
          />
        </View>
      )}

      {product.colors && product.colors.length > 1 && (
        <View style={styles.colours}>
          <Text style={styles.meta}>{colorName ? `${CHECK_TEXT.colour}: ${colorName}` : CHECK_TEXT.colour}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={CHECK_TEXT.colour} style={styles.swatches}>
            {product.colors.map((c) => {
              const selected = c.code === product.colorCode;
              return (
                <Pressable
                  key={c.code}
                  accessibilityRole="radio"
                  accessibilityLabel={`${CHECK_TEXT.colour}: ${colourLabel(c.name)}`}
                  accessibilityState={{ selected, checked: selected }}
                  testID={`colour-${c.code}`}
                  onPress={() => onColor(c.code)}
                  style={({ pressed }) => [styles.swatchTarget, pressed && styles.pressed]}>
                  <View style={[styles.swatchRing, selected && styles.swatchSelected]}>
                    <View style={[styles.swatch, { backgroundColor: c.hex }]} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {product.otherSleeve && (
        <Text style={styles.meta} testID="other-sleeve">
          {CHECK_TEXT.otherSleeve}
        </Text>
      )}

      <View style={styles.actions}>
        <Button title={garmentShopText(garment.brand, yours === null ? undefined : size)} onPress={() => onOpenProduct(product.productUrl)} stretch />
        {model && <Button variant="outline" title={CHECK_TEXT.tryOn} onPress={() => onTryOn(garment, size)} stretch />}
      </View>
    </View>
  );
}

/** The brand's photo as it is (contained, never cropped or recoloured), credited; the flat drawing without one or on an error. */
function ProductPhoto({ garment, uri, name, credit }: { garment: Garment; uri: string | null; name: string; credit: string }) {
  const [failed, setFailed] = useState(false);
  if (!uri || failed)
    return (
      <View style={[styles.photo, styles.drawing]}>
        <GarmentIcon garment={garment} />
      </View>
    );
  return (
    <>
      <Image
        testID="check-photo"
        source={{ uri }}
        resizeMode="contain"
        style={styles.photo}
        accessibilityLabel={`${name}, ${credit}`}
        onError={() => setFailed(true)}
      />
      <Text style={styles.credit}>{credit}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 20 },
  // Uniqlo's and Zara's photos are 3:4; room under it for the tag hanging off its bottom edge.
  hero: {
    alignSelf: 'center',
    marginBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.s,
    backgroundColor: colors.tintStrong,
  },
  photo: { width: '100%', height: '100%', borderRadius: radius.s },
  // The flat drawing's light panel, filling the hero.
  drawing: { alignItems: 'center', justifyContent: 'center', backgroundColor: light.tintStrong },
  credit: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.bg,
    fontFamily: fonts.text,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  tag: { position: 'absolute', bottom: -14, right: 16 },
  brand: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.muted },
  name: { marginTop: 4, fontFamily: fonts.display, fontSize: 26, lineHeight: 31, color: colors.ink },
  meta: { marginTop: 2, fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  sizes: { gap: 20 },
  colours: { gap: 4 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -6 },
  // 44 pt targets around 32 pt colours; the ring (2 pt ink) marks the stored one.
  swatchTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  swatchRing: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  swatchSelected: { borderColor: colors.ink },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: colors.fieldEdge },
  actions: { gap: 10 },
  pressed: { opacity: 0.7 },
});
