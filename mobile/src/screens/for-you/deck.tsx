import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import type { BodyModel } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { brandFeedCard, garmentFeedCard, TRUST_WORD, type FeedCard } from '@choudo/core/ui-logic/feedCard';
import { suggestedFit } from '@choudo/core/ui-logic/state/outfit';

import { BrandPhoto } from '@/components/brand-photo';
import { feedCardValue } from '@/components/feed-card';
import { GarmentIcon } from '@/components/garment-icon';
import { HangTag } from '@/components/hang-tag';
import { HeartIcon } from '@/components/heart-icon';
import { NextCard, SwipeCard } from '@/components/swipe-card';
import { toneColor } from '@/components/tone';
import type { Closet } from '@/hooks/use-closet';
import { usePrefetchOdds } from '@/hooks/use-prefetch-odds';
import { colors, fonts, light, radius, spacing } from '@/theme';

import type { FeedItem } from './grid';

/** How long the card takes to fly off before the next one is shown (ms; the swipe card's MOVE_MS). */
const LEAVE_MS = 220;
/** Room under the photo for brand, name, fit line and trust word. */
const INFO_HEIGHT = 128;
/** Pass and Save under the card: 24 above, a 56 pt circle, its word under it. */
export const DECK_ACTIONS_HEIGHT = 104;
/** The photo never gets shorter than this, however little room there is. */
const MIN_PHOTO = 160;
/** 16 pt either side of the card. */
const MARGIN = spacing.md;

export interface DeckProps {
  /** The feed, filtered as the grid is: the deck takes the pieces you haven't decided on yet. */
  items: readonly FeedItem[];
  /** Null until there's a height: garments show without a size. */
  model: BodyModel | null;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  closet: Closet;
  onOpenItem: (item: FeedItem) => void;
  /** Shown once every piece is decided: the website's end of the feed. */
  end: ReactNode;
  /** False while For you isn't on screen: the next cards' odds wait. */
  active: boolean;
  /** The height left on screen under For you's header (pt), once measured: the card and its buttons fit in it. */
  room?: number;
}

interface Shown {
  item: FeedItem;
  card: FeedCard;
  /** The size the card shows (and a save records): '' while there's none. */
  size: string;
}

const nameOf = (item: FeedItem) => ('chartKey' in item ? item.title : item.name);

function showing(item: FeedItem, model: BodyModel | null, shop: ShopBody, preference: PreferenceSpec): Shown {
  if ('chartKey' in item) return { item, card: brandFeedCard(item, shop), size: brandAnswer(item, shop).size };
  return { item, card: garmentFeedCard(item, model, preference), size: model ? suggestedFit(model, item, preference).fit.sizeLabel : '' };
}

/**
 * For you, one piece at a time: drag right or press Save to save it, left or Pass to pass, tap to open
 * it. A decided piece leaves the deck (it stays in the grid). Under Reduce Motion the card is swapped
 * at once and VoiceOver hears the next one.
 */
export function Deck({ items, model, shop, preference, closet, onOpenItem, end, active, room }: DeckProps) {
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  // 4:5 of the card's width, shorter when that would push Save and Pass off the screen (cropped, never stretched).
  const fullPhoto = ((width - 2 * MARGIN) * 5) / 4;
  const fitPhoto = room === undefined ? fullPhoto : room - INFO_HEIGHT - DECK_ACTIONS_HEIGHT - 4;
  const photoHeight = Math.round(Math.max(MIN_PHOTO, Math.min(fullPhoto, fitPhoto)));
  const [leaving, setLeaving] = useState<{ item: FeedItem; outcome: 'like' | 'pass' } | null>(null);

  // The pieces with no swipe yet, read live: a decision takes the card out at once.
  const decided = useMemo(() => new Set(closet.swipes.map((s) => s.garmentId)), [closet.swipes]);
  const undecided = useMemo(() => items.filter((item) => !decided.has(item.id)), [items, decided]);
  // While a card flies off it stays on top; the one under it is already the next.
  const topItem = leaving?.item ?? undecided[0];
  const nextItem = leaving ? undecided[0] : undecided[1];
  const top = useMemo(() => (topItem ? showing(topItem, model, shop, preference) : null), [topItem, model, shop, preference]);
  const next = useMemo(() => (nextItem ? showing(nextItem, model, shop, preference) : null), [nextItem, model, shop, preference]);
  // The next two garments' odds, a tick at a time after this render, so deciding on is instant.
  const upcoming = useMemo(
    () => undecided.slice(leaving ? 1 : 2, leaving ? 3 : 4).filter((item): item is Garment => !('chartKey' in item)),
    [undecided, leaving],
  );
  usePrefetchOdds(model, preference, upcoming, { active });

  // A press lands before the re-render that sets `leaving`: the ref stops a second decision.
  const deciding = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function decide(outcome: 'like' | 'pass') {
    if (!top || deciding.current) return;
    deciding.current = true;
    closet.swipe(top.item.id, top.size, outcome === 'like');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (reduceMotion) {
      // Swapped at once: say what's on top now.
      deciding.current = false;
      if (next) AccessibilityInfo.announceForAccessibility(`${next.card.brand} ${next.card.name}`);
      return;
    }
    setLeaving({ item: top.item, outcome });
    timer.current = setTimeout(() => {
      timer.current = null;
      deciding.current = false;
      setLeaving(null);
    }, LEAVE_MS);
  }

  if (!top) return <>{end}</>;

  return (
    <View testID="for-you-deck">
      <View testID="deck-stack" style={[styles.stack, { height: photoHeight + INFO_HEIGHT }]} accessibilityLabel="Cards">
        {next && (
          <View testID="deck-next" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <NextCard key={`next-${next.item.id}`}>
              <CardFace shown={next} photoHeight={photoHeight} />
            </NextCard>
          </View>
        )}
        <SwipeCard
          key={top.item.id}
          accessibilityLabel={`${top.card.brand} ${top.card.name}`}
          accessibilityValue={feedCardValue(top.card)}
          leaving={leaving?.outcome ?? null}
          interactive
          onDecide={decide}
          onOpen={() => onOpenItem(top.item)}>
          <View testID="deck-top" accessibilityLabel={`${top.card.brand} ${nameOf(top.item)}`} style={styles.face}>
            <CardFace shown={top} photoHeight={photoHeight} />
          </View>
        </SwipeCard>
      </View>

      <View style={styles.actions}>
        <RoundButton label="Pass" onPress={() => decide('pass')}>
          <Svg viewBox="0 0 24 24" width={26} height={26} fill="none" stroke={colors.ink} strokeWidth={2.2} strokeLinecap="round" accessible={false}>
            <Path d="M6 6l12 12M18 6L6 18" />
          </Svg>
        </RoundButton>
        <RoundButton label="Save" primary onPress={() => decide('like')}>
          <HeartIcon filled size={26} color={colors.surface} />
        </RoundButton>
      </View>
    </View>
  );
}

/** What a deck card shows: the photo (4:5) with your size on its tag, then brand and price, name, fit line, trust word. */
function CardFace({ shown, photoHeight }: { shown: Shown; photoHeight: number }) {
  const { item, card } = shown;
  const trust = card.trust && TRUST_WORD[card.trust];
  return (
    <>
      <View style={[styles.photo, !('chartKey' in item) && styles.drawing, { height: photoHeight }]}>
        {'chartKey' in item ? <BrandPhoto product={item} style={StyleSheet.absoluteFill} /> : <GarmentIcon garment={item} />}
        {card.tag && <HangTag size={card.tag} style={styles.tag} />}
      </View>
      <View style={styles.info}>
        <View style={styles.brandRow}>
          <Text style={styles.small} numberOfLines={1}>
            {card.brand}
          </Text>
          {card.price && <Text style={[styles.small, styles.num]}>{card.price}</Text>}
        </View>
        <Text style={styles.name} numberOfLines={2}>
          {card.name}
        </Text>
        <Text style={styles.line} numberOfLines={2}>
          {card.line} {trust && <Text style={[styles.trust, { color: toneColor[trust.tone] }]}>{trust.word}</Text>}
        </Text>
      </View>
    </>
  );
}

/** A 56 pt round button with its word under it: Pass (outline) or Save (ink). */
function RoundButton({ label, primary = false, onPress, children }: { label: string; primary?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <View style={[styles.round, primary ? styles.primary : styles.outline]}>{children}</View>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: { marginTop: 4, marginHorizontal: MARGIN },
  face: { flex: 1 },
  photo: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tintStrong, overflow: 'hidden' },
  /** Under a garment's drawing: the light palette (a brand photo's frame stays plum while it loads). */
  drawing: { backgroundColor: light.tintStrong },
  tag: { position: 'absolute', top: 12, left: 12 },
  info: { gap: 2, paddingTop: 10, paddingHorizontal: 12, paddingBottom: 12 },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  small: { flexShrink: 1, fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: colors.muted },
  num: { flexShrink: 0, fontVariant: ['tabular-nums'] },
  name: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  line: { marginTop: 2, fontFamily: fonts.text, fontSize: 14, lineHeight: 19, color: colors.ink },
  trust: { fontFamily: fonts.textBold },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 40, height: DECK_ACTIONS_HEIGHT, paddingTop: spacing.md + 8 },
  action: { alignItems: 'center', gap: 6, minWidth: 64 },
  round: { width: 56, height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  outline: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.ink },
  primary: { backgroundColor: colors.ink },
  actionLabel: { fontFamily: fonts.textSemiBold, fontSize: 13, lineHeight: 18, color: colors.ink },
  pressed: { opacity: 0.7 },
});
