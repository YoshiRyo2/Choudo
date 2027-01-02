import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { BodyModel } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { garmentFeedCard } from '@choudo/core/ui-logic/feedCard';
import { defaultSize, suggestedSize } from '@choudo/core/ui-logic/state/outfit';

import { FeedCard } from '@/components/feed-card';
import type { Closet } from '@/hooks/use-closet';
import { useOddsQueue } from '@/hooks/use-odds-queue';

/** ForYou.css: 12 pt at the edges, 10 between the columns, 22 between rows; the right column hangs 28 lower. */
export const GRID_EDGE = 12;
const COLUMN_GAP = 10;
const ROW_GAP = 22;
const STAGGER = 28;

/**
 * A card's photo height: the 2:3 a product photo holds until it loads (FeedCard.css), clamped to
 * 200–270 pt so a row never towers over the screen.
 */
export const photoHeight = (columnWidth: number): number => Math.round(Math.min(270, Math.max(200, columnWidth * 1.5)));

export interface GridProps {
  garments: readonly Garment[];
  /** Null until there's a height: they show without a size. */
  model: BodyModel | null;
  preference: PreferenceSpec;
  closet: Closet;
  onOpenItem: (garment: Garment) => void;
  /** False while For you isn't on screen: their odds wait. */
  active: boolean;
}

/**
 * The drawings, in two staggered columns (left, right, left…).
 * Each one's size and fit line fill in as its odds are worked out (one a tick: a first sampling is
 * 60–180 ms on the phone). Not a list of its own: it sits in For you's one scroll view.
 */
export function Grid({ garments, model, preference, closet, onOpenItem, active }: GridProps) {
  const { width } = useWindowDimensions();
  const columnWidth = (width - 2 * GRID_EDGE - COLUMN_GAP) / 2;
  const height = photoHeight(columnWidth);
  const odds = useOddsQueue(model, preference, garments, { active });

  const cardFor = (item: Garment) => {
    if (!model) return { card: garmentFeedCard(item, null, preference), size: '' };
    const found = odds.get(item.id);
    return {
      card: found ? garmentFeedCard(item, model, preference) : null,
      size: found ? suggestedSize(found, item).size : null,
    };
  };

  const column = (side: 0 | 1) =>
    garments
      .filter((_, i) => i % 2 === side)
      .map((item) => {
        const { card, size } = cardFor(item);
        return (
          <FeedCard
            key={item.id}
            item={item}
            card={card}
            height={height}
            saved={closet.liked.includes(item.id)}
            onOpen={() => onOpenItem(item)}
            // Saved before its odds arrive: work its size out now (one sampling, on the tap).
            onSave={() => closet.toggle(item.id, size ?? defaultSize(model!, item, preference))}
          />
        );
      });

  return (
    <View style={styles.grid} testID="for-you-grid" accessibilityLabel="Clothes">
      <View style={[styles.column, { width: columnWidth }]}>{column(0)}</View>
      <View style={[styles.column, styles.right, { width: columnWidth }]}>{column(1)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: COLUMN_GAP, paddingTop: 4, paddingHorizontal: GRID_EDGE },
  column: { gap: ROW_GAP },
  right: { paddingTop: STAGGER },
});
