import * as Haptics from 'expo-haptics';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { forgetSize, pageChart, shopBody, tellSize, type BodyRecord } from '@choudo/core/domain/sizes';
import { FITS, KIND_LABEL, shopRow } from '@choudo/core/ui-logic/screens/yourSize';

import { SizePills } from '@/components/size-pills';
import { colors, fonts, spacing } from '@/theme';

import { Link } from '../your-size/body-fields';
import { Choices } from '../your-size/choice';

/** As on the page under it. */
const KINDS: readonly PieceKind[] = ['top', 'bottoms', 'dress'];

export interface ShopSheetProps {
  shop: BrandKey;
  /** The kind of clothes it was opened for, which comes first. */
  first: PieceKind;
  record: BodyRecord;
  onChange: (record: BodyRecord) => void;
  /** Absent for a shop she named a size at but doesn't have on her rail. */
  onRemove?: () => void;
}

/** What she wears at one shop, kind by kind, and how it fits. */
export function ShopSheet({ shop, first, record, onChange, onRemove }: ShopSheetProps) {
  const body = shopBody(record);
  return (
    <ScrollView style={styles.sheet} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        What do you wear at {pageChart(shop).name}?
      </Text>
      {[first, ...KINDS.filter((kind) => kind !== first)].map((kind) => {
        // The units only matter to a closed row's measurements.
        const { sizes, fit } = shopRow(shop, { kind, open: shop, ask: null }, body, 'metric');
        const label = `${KIND_LABEL[kind]}${sizes.some((s) => s.label !== s.size) ? ', US' : ''}`;
        const said = KIND_LABEL[kind].toLowerCase();
        return (
          <View key={kind} style={styles.group}>
            <Text style={styles.kind}>{label}</Text>
            <SizePills
              label={label}
              kind={kind}
              sizes={sizes}
              edge
              onPick={(size, picked) => {
                if (!picked) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                onChange(picked ? forgetSize(record, shop, kind) : tellSize(record, { shop, kind, size, fit: 'right' }));
              }}
            />
            {fit && (
              <Choices
                label="How does it fit?"
                small
                value={fit}
                options={FITS.map((f) => ({ value: f.fit, label: f.label, says: `Fits ${f.label.toLowerCase()}, ${said}` }))}
                onChange={(next) => onChange(tellSize(record, { shop, kind, size: sizes.find((s) => s.picked)!.size, fit: next }))}
              />
            )}
          </View>
        );
      })}
      {onRemove && <Link title="Remove from your shops" onPress={onRemove} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.surface },
  content: { gap: 22, paddingHorizontal: 24, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  group: { gap: 10 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.ink },
  kind: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
});
