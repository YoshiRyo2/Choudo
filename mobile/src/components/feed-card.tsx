import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Garment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { TRUST_WORD, type FeedCard as Card } from '@choudo/core/ui-logic/feedCard';

import { colors, fonts, radius } from '@/theme';

import { BrandPhoto } from './brand-photo';
import { GarmentIcon } from './garment-icon';
import { HangTag } from './hang-tag';
import { HeartIcon } from './heart-icon';
import { toneColor } from './tone';

export interface FeedCardProps {
  item: Garment | BrandProduct;
  card: Card;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  /** The photo's height (pt). */
  height: number;
}

/** What VoiceOver reads after the name: the size, the fit line, and how far to trust it. */
export function feedCardValue(card: Card): string {
  return [card.tag && `${card.tag}, for you.`, card.price, card.line, TRUST_WORD[card.trust].word].filter(Boolean).join(' ');
}

/**
 * One product in For you (the web FeedCard): its photo with your size pinned to it, one fit line and
 * how far to trust it. No box: the photo, then the words. The heart saves it.
 */
export function FeedCard({ item, card, saved, onOpen, onSave, height }: FeedCardProps) {
  const trust = TRUST_WORD[card.trust];
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${card.brand} ${card.name}`}
        accessibilityValue={{ text: feedCardValue(card) }}
        onPress={onOpen}
        style={({ pressed }) => pressed && styles.pressed}>
        <View style={[styles.photo, { height }]}>
          {'chartKey' in item ? <BrandPhoto product={item} style={StyleSheet.absoluteFill} width={600} /> : <GarmentIcon garment={item} />}
          {card.tag && <HangTag size={card.tag} style={styles.tag} />}
        </View>
        <View style={styles.brandRow}>
          <Text style={styles.small} numberOfLines={1}>
            {card.brand}
          </Text>
          {card.price && <Text style={[styles.small, styles.num]}>{card.price}</Text>}
        </View>
        <Text style={styles.name}>{card.name}</Text>
        <Text style={styles.line}>{card.line}</Text>
        <Text style={[styles.trust, { color: toneColor[trust.tone] }]}>{trust.word}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Save ${card.brand} ${card.name}`}
        accessibilityState={{ selected: saved }}
        onPress={onSave}
        style={({ pressed }) => [styles.save, { top: height - 48 }, pressed && styles.pressed]}>
        <HeartIcon filled={saved} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderRadius: radius.s,
    overflow: 'hidden',
    backgroundColor: colors.tintStrong,
  },
  tag: { position: 'absolute', top: 10, left: 10 },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  small: { flexShrink: 1, fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.muted },
  num: { flexShrink: 0, fontVariant: ['tabular-nums'] },
  name: { marginTop: 2, fontFamily: fonts.display, fontSize: 16, lineHeight: 19, color: colors.ink },
  line: { marginTop: 2, fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.ink },
  trust: { fontFamily: fonts.textBold, fontSize: 12, lineHeight: 16 },
  // A white circle with a hairline, bottom-right of the photo: 44 pt to tap.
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
  pressed: { opacity: 0.7 },
});
