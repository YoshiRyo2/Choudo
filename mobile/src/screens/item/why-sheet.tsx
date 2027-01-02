import { useRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BODY_CHARTS } from '@choudo/core/domain/links';
import { priceText } from '@choudo/core/ui-logic/brandText';

import { KeypadHost } from '@/components/keypad';
import { colors, fonts, spacing } from '@/theme';

import { BrandDetails, useBrandSize, type BrandDetailsProps } from './brand-details';

export type WhySheetProps = Omit<BrandDetailsProps, 'size' | 'yours' | 'onSelect'>;

/** Why this size, over the feed: the item page without its photo, which is on the slide behind. */
export function WhySheet({ product, shop, ...props }: WhySheetProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const { size, yours, onSelect } = useBrandSize(product, shop);
  const price = priceText(product.price);
  return (
    <KeypadHost scroll={scroll}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets>
        <View>
          <View style={styles.meta}>
            <Text style={styles.brand}>{BODY_CHARTS[product.chartKey].name}</Text>
            {price && <Text style={[styles.brand, styles.price]}>{price}</Text>}
          </View>
          <Text style={styles.name} accessibilityRole="header">
            {product.title}
          </Text>
        </View>
        <BrandDetails product={product} shop={shop} size={size} yours={yours} onSelect={onSelect} {...props} />
      </ScrollView>
    </KeypadHost>
  );
}

const styles = StyleSheet.create({
  content: { gap: 20, paddingTop: 32, paddingHorizontal: 20 },
  meta: { flexDirection: 'row', gap: 12 },
  brand: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.muted },
  price: { fontVariant: ['tabular-nums'] },
  name: { marginTop: 4, fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.ink },
});
