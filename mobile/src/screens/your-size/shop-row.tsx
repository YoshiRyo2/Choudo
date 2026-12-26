import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableInstance, type ViewInstance } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { PieceKind } from '@choudo/core/domain/links';
import type { WornFit } from '@choudo/core/domain/sizes';
import { FITS, type ShopRowText } from '@choudo/core/ui-logic/screens/yourSize';

import { SizePills } from '@/components/size-pills';
import { colors, fonts } from '@/theme';
import { readFrom } from '@/utils/voice-over';

import { Choices } from './choice';

/** What's new on the page fades in, and is simply there with Reduce Motion on. */
const FILL = FadeIn.duration(180);
const FIT_CHOICES = FITS.map(({ fit, label }) => ({ value: fit, label, says: `Fits ${label.toLowerCase()}` }));

interface ShopRowProps {
  row: ShopRowText;
  /** The kind on show: a change of it fills every row in again. */
  kind: PieceKind;
  /** A short window: less room for each row. */
  compact: boolean;
  onToggle: () => void;
  /** A size was tapped; `picked` when it was already hers, which takes it back. */
  onSize: (size: string, picked: boolean) => void;
  onFit: (fit: WornFit) => void;
  /** It has opened: its sizes must be in sight. */
  onOpened: (row: ViewInstance) => void;
}

/** One shop: its name with her size there, opening to the sizes it sells. */
export function ShopRow({ row, kind, compact, onToggle, onSize, onFit, onOpened }: ShopRowProps) {
  const section = useRef<ViewInstance>(null);
  const toggle = useRef<PressableInstance>(null);
  useEffect(() => {
    if (row.open) onOpened(section.current!);
  }, [row.open]);
  /** The row closes under what was tapped, so VoiceOver goes to the row. */
  const back = () => readFrom(() => toggle.current);

  return (
    <View ref={section} style={styles.row}>
      <Pressable
        ref={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: row.open }}
        accessibilityLabel={row.question ? `${row.says}, ${row.question}` : row.says}
        onPress={onToggle}
        style={({ pressed }) => [styles.toggle, compact && styles.compact, pressed && styles.pressed]}>
        <View style={styles.names}>
          <Text style={[styles.name, row.dim && styles.muted]}>{row.name}</Text>
          {row.measures && (
            <Text style={styles.measures}>
              {row.measures}
              {row.fitLine && (
                <>
                  , <Text style={styles.fit}>{row.fitLine}</Text>
                </>
              )}
            </Text>
          )}
        </View>
        {row.size && (
          <Animated.View key={`${kind} ${row.size}`} entering={FILL} style={row.tag && styles.tag}>
            {row.tag && <View style={styles.hole} />}
            <Text style={[styles.size, row.tag && styles.tagSize, row.dim && styles.muted]}>{row.size}</Text>
          </Animated.View>
        )}
        {row.stops && (
          <Animated.View key={kind} entering={FILL}>
            <Text style={styles.aside}>{row.stops}</Text>
          </Animated.View>
        )}
        {row.question && <Text style={styles.aside}>{row.question}</Text>}
      </Pressable>
      {row.open && (
        <Animated.View entering={FILL} style={styles.panel}>
          <SizePills
            label={row.question!}
            sizes={row.sizes}
            onPick={(size, picked) => {
              onSize(size, picked);
              if (!picked) back();
            }}
          />
          {row.fit && (
            <Choices
              label="How does it fit?"
              small
              value={row.fit}
              options={FIT_CHOICES}
              onChange={(fit) => {
                onFit(fit);
                back();
              }}
            />
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: 1, borderTopColor: colors.line },
  toggle: { minHeight: 60, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  compact: { minHeight: 52, paddingVertical: 4 },
  pressed: { opacity: 0.6 },
  names: { flex: 1 },
  name: { fontFamily: fonts.textSemiBold, fontSize: 18, lineHeight: 22, color: colors.ink },
  muted: { color: colors.muted },
  measures: { marginTop: 2, fontFamily: fonts.text, fontSize: 13, lineHeight: 17, color: colors.muted },
  fit: { textDecorationLine: 'underline' },
  size: { fontFamily: fonts.displaySemiBold, fontSize: 25, lineHeight: 30, color: colors.ink },
  // The hang tag: the shop and kind she gave us a size for.
  tag: {
    minWidth: 44,
    marginRight: -8,
    paddingTop: 5,
    paddingHorizontal: 8,
    paddingBottom: 4,
    alignItems: 'center',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: colors.brand,
    transform: [{ rotate: '-3deg' }],
  },
  hole: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.bg },
  tagSize: { fontSize: 23, lineHeight: 28 },
  aside: { flexShrink: 1, fontFamily: fonts.text, fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: 'right' },
  panel: { paddingTop: 4, paddingBottom: 18, gap: 8 },
});
