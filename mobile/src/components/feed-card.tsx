import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Garment } from '@choudo/core/domain/garments';
import { TRUST_WORD, type FeedCard as Card } from '@choudo/core/ui-logic/feedCard';

import { colors, fonts, light, radius } from '@/theme';

import { GarmentIcon } from './garment-icon';
import { HangTag } from './hang-tag';
import { HeartIcon } from './heart-icon';
import { toneColor } from './tone';

export interface FeedCardProps {
  item: Garment;
  /** Null while its odds are still being worked out: its name shows, the fit line fills in. */
  card: Card | null;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  /** The drawing's height (pt). */
  height: number;
}

/** What VoiceOver reads after the name: the size, the fit line, and how far to trust it. */
export function feedCardValue(card: Card): string {
  return [card.tag && `${card.tag}, for you.`, card.line, card.trust && TRUST_WORD[card.trust].word].filter(Boolean).join(' ');
}

/**
 * One of the catalogue's garments (the web FeedCard): its drawing with your size pinned to it, one fit line and
 * how far to trust it. No box: the drawing, then the words. The heart saves it.
 */
export function FeedCard({ item, card, saved, onOpen, onSave, height }: FeedCardProps) {
  const { brand, name } = item;
  const trust = card?.trust && TRUST_WORD[card.trust];
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${brand} ${name}`}
        accessibilityValue={card ? { text: feedCardValue(card) } : undefined}
        onPress={onOpen}
        style={({ pressed }) => pressed && styles.pressed}>
        <View style={[styles.drawing, { height }]}>
          <GarmentIcon garment={item} />
          {card?.tag && <HangTag size={card.tag} style={styles.tag} />}
        </View>
        <Text style={styles.brand} numberOfLines={1}>
          {brand}
        </Text>
        <Text style={styles.name}>{name}</Text>
        {card ? (
          <>
            <Text style={styles.line}>{card.line}</Text>
            {trust && <Text style={[styles.trust, { color: toneColor[trust.tone] }]}>{trust.word}</Text>}
          </>
        ) : (
          // Bars the height of the two lines, so nothing jumps when they arrive.
          <View testID="feed-card-pending" style={styles.pending}>
            <View style={[styles.bar, { width: '80%' }]} />
            <View style={[styles.bar, { width: '35%' }]} />
          </View>
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Save ${brand} ${name}`}
        accessibilityState={{ selected: saved }}
        onPress={onSave}
        style={({ pressed }) => [styles.save, { top: height - 48 }, pressed && styles.pressed]}>
        <HeartIcon filled={saved} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  /** On the light palette, as every drawing is. */
  drawing: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderRadius: radius.s,
    overflow: 'hidden',
    backgroundColor: light.tintStrong,
  },
  tag: { position: 'absolute', top: 10, left: 10 },
  brand: { fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.muted },
  name: { marginTop: 2, fontFamily: fonts.display, fontSize: 16, lineHeight: 19, color: colors.ink },
  line: { marginTop: 2, fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.ink },
  trust: { fontFamily: fonts.textBold, fontSize: 12, lineHeight: 16 },
  // A white circle with a hairline, bottom-right of the drawing: 44 pt to tap.
  save: {
    position: 'absolute',
    right: 4,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pending: { gap: 8, paddingTop: 6, paddingBottom: 4 },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.line },
  pressed: { opacity: 0.7 },
});
