import { useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BodyModel } from '@choudo/core/domain/body';
import type { GarmentOdds, PreferenceSpec } from '@choudo/core/domain/fit';
import { categoriesIn, type Garment, type GarmentCategory } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { sizeLine, verdictLine } from '@choudo/core/ui-logic/fitText';
import { shownLikes } from '@choudo/core/ui-logic/state/closet';
import { categoryOf } from '@choudo/core/ui-logic/state/feed';
import { suggestedSize } from '@choudo/core/ui-logic/state/outfit';

import { Button } from '@/components/button';
import { FoldersButton } from '@/components/folders-button';
import { GarmentBadge } from '@/components/garment-badge';
import { GarmentIcon } from '@/components/garment-icon';
import { Segmented } from '@/components/segmented';
import { ThemedText } from '@/components/themed-text';
import { toneColor } from '@/components/tone';
import { Wall, type WallHandle } from '@/components/wall';
import { Words } from '@/components/words';
import { useOddsQueue } from '@/hooks/use-odds-queue';
import { colors, fonts, spacing } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

import { Heart, Tile, TILE_GAP, TileActions, tilePicture, tileText } from './tile';

type Filter = 'all' | GarmentCategory;

export interface LikedProps {
  /** "How tall are you?", while the drawings wait for it. */
  askHeight: ReactNode;
  /** Whether the question is on show. */
  asking?: boolean;
  /** Given what scrolls here, for the KeypadHost around it. */
  scroll?: RefObject<ScrollViewInstance | null>;
  /** The first piece it fills in. */
  answer?: RefObject<ViewInstance | null>;
  model: BodyModel | null;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  /** Every garment the app may show: likes for any other (gone, or a sample in a store build) are skipped. */
  garments: readonly Garment[];
  /** The brand products the app shows (none in a store build until the flag is on): a like for any other is skipped. */
  brandProducts: readonly BrandProduct[];
  /** Liked ids (garments and brand products), newest first (closet.liked). */
  likedIds: string[];
  /** How many folders a garment is in. */
  folderCount: (garmentId: string) => number;
  /** Open its item page. */
  onOpen: (item: Garment | BrandProduct) => void;
  /** A drawing's heart. A brand's piece has its heart on its page. */
  onUnlike: (garmentId: string) => void;
  onFolders: (garment: Garment) => void;
  /** Undefined where there's no For you (a store build, for now). */
  onOpenDiscover?: () => void;
  onCheckLink: () => void;
  /** False while the Closet isn't the tab on screen: tiles wait to fill in, and a tap on the status bar isn't for the wall. */
  active?: boolean;
}

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'top', label: 'Tops' },
  { value: 'bottom', label: 'Bottoms' },
  { value: 'outer', label: 'Jackets' },
  { value: 'onepiece', label: 'Dresses' },
];

const FILTER_WORD: Record<Filter, string> = { all: 'garments', top: 'tops', bottom: 'bottoms', outer: 'jackets', onepiece: 'dresses' };

const isBrand = (item: Garment | BrandProduct): item is BrandProduct => 'chartKey' in item;
const isDrawing = (item: Garment | BrandProduct): item is Garment => !isBrand(item);

/**
 * Everything you've saved, newest first. The brands' pieces are a wall of photos, as in Explore, with big
 * words over it for the kinds in it; the drawings come after it, under Basics. Drawings alone are a list of
 * tiles. A photo or a tile opens its item page.
 */
export function Liked({
  askHeight,
  asking = false,
  scroll,
  answer,
  model,
  shop,
  preference,
  garments,
  brandProducts,
  likedIds,
  folderCount,
  onOpen,
  onUnlike,
  onFolders,
  onOpenDiscover,
  onCheckLink,
  active = true,
}: LikedProps) {
  const insets = useSafeAreaInsets();
  const wall = useRef<WallHandle>(null);
  const list = useRef<FlatList<Garment>>(null);
  // Whichever is on show: no dependencies, as the one can give way to the other.
  useImperativeHandle<ScrollViewInstance | null, ScrollViewInstance | null>(scroll, () => wall.current?.scrollView() ?? list.current?.getNativeScrollRef() ?? null);
  const [picked, setFilter] = useState<Filter>('all');
  // Likes for pieces the app doesn't show (gone, a sample in a store build, a product no longer in the
  // generated file) are skipped; storage keeps them.
  const liked = useMemo(() => shownLikes<Garment | BrandProduct>(likedIds, [...garments, ...brandProducts]), [likedIds, garments, brandProducts]);
  const hasWall = liked.some(isBrand);
  // The wall's words are the kinds she saved; the list's, the kinds there are.
  const filters = useMemo(() => {
    const kinds = new Set([...(hasWall ? [] : categoriesIn(garments)), ...liked.map(categoryOf)]);
    return FILTERS.flatMap((f) => (f.value === 'all' ? { value: f.value, label: `All ${liked.length}` } : kinds.has(f.value) ? f : []));
  }, [garments, liked, hasWall]);
  const filter = filters.some((f) => f.value === picked) ? picked : 'all';
  // Back to All for good: saving another of that kind later doesn't bring its word back.
  if (filter !== picked) setFilter(filter);
  const shown = useMemo(() => (filter === 'all' ? liked : liked.filter((g) => categoryOf(g) === filter)), [liked, filter]);
  const pieces = useMemo(() => shown.filter(isBrand), [shown]);
  const drawings = useMemo(() => shown.filter(isDrawing), [shown]);
  const odds = useOddsQueue(model, preference, drawings, { active });

  if (liked.length === 0) return <Empty onOpenDiscover={onOpenDiscover} onCheckLink={onCheckLink} />;

  const tile = (g: Garment) => (
    <DrawingTile
      key={g.id}
      ref={g === drawings[0] ? answer : undefined}
      garment={g}
      odds={odds.get(g.id)}
      waiting={model !== null}
      folders={folderCount(g.id)}
      onOpen={() => onOpen(g)}
      onUnlike={() => onUnlike(g.id)}
      onFolders={() => onFolders(g)}
    />
  );

  if (hasWall) {
    return (
      // Photos run on to the foot of the screen, under the tab bar: Saved stops above the home indicator.
      <View testID="saved-wall" style={[styles.wall, { marginBottom: -insets.bottom }]}>
        {/* Never a new wall (no `key`): another word is chosen at its top, and a piece taken out leaves her where she was. */}
        <Wall
          ref={wall}
          pieces={pieces}
          shop={shop}
          onOpen={(product) => onOpen(product)}
          header={<Words label="Show" value={filter} options={filters} onChange={setFilter} />}
          footer={
            drawings.length > 0 ? (
              <View style={styles.basics}>
                <Text style={styles.basicsTitle} accessibilityRole="header">
                  Basics
                </Text>
                {askHeight}
                <View style={styles.tiles}>{drawings.map(tile)}</View>
              </View>
            ) : undefined
          }
          paddingBottom={Math.max(insets.bottom, TAB_BAR) + spacing.xl}
          typing={asking && drawings.length > 0}
          scrollsToTop={active}
        />
      </View>
    );
  }

  return (
    <FlatList
      ref={list}
      data={drawings}
      keyExtractor={(g) => g.id}
      numColumns={2}
      contentContainerStyle={styles.list}
      columnWrapperStyle={styles.row}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      ListHeaderComponent={
        <View style={styles.header}>
          {askHeight}
          <Segmented label="Show" hideLabel value={filter} options={filters} onChange={setFilter} />
        </View>
      }
      ListEmptyComponent={
        <ThemedText variant="small" tone="muted">
          {`No liked ${FILTER_WORD[filter]} yet.`}
        </ThemedText>
      }
      renderItem={({ item }) => tile(item)}
    />
  );
}

/** Nothing saved: where to find something. */
function Empty({ onOpenDiscover, onCheckLink }: Pick<LikedProps, 'onOpenDiscover' | 'onCheckLink'>) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle} accessibilityRole="header">
        {onOpenDiscover ? 'Nothing on your rail yet' : 'Nothing liked yet'}
      </Text>
      <ThemedText tone="muted" style={styles.emptyText}>
        {onOpenDiscover
          ? 'Pull a tag in For you and it lands here.'
          : 'Paste a Uniqlo or Zara link, try it on, then save the outfit. You’ll find it under Outfits.'}
      </ThemedText>
      {/* A button hugs the left of what it's in: this box puts it under the words. */}
      <View>
        {onOpenDiscover ? <Button title="Find something" onPress={onOpenDiscover} /> : <Button title="Check a link" onPress={onCheckLink} />}
      </View>
    </View>
  );
}

interface DrawingTileProps {
  ref?: Ref<ViewInstance>;
  garment: Garment;
  /** Undefined until they're worked out. */
  odds: GarmentOdds | undefined;
  /** Whether its odds are on their way: there's a body to work them out for. */
  waiting: boolean;
  /** How many folders it's in. */
  folders: number;
  onOpen: () => void;
  onUnlike: () => void;
  onFolders: () => void;
}

/** A saved drawing (the web LikedTab's tile): its size and verdict fill in as its odds are worked out. */
function DrawingTile({ ref, garment: g, odds, waiting, folders, onOpen, onUnlike, onFolders }: DrawingTileProps) {
  const pick = odds ? suggestedSize(odds, g) : null;
  const size = pick?.size ?? null;
  const verdict = odds && size ? verdictLine(odds, size, g) : null;
  return (
    <Tile ref={ref}>
      <Pressable
        testID={`garment-tile-${g.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${g.brand} ${g.name}`}
        accessibilityValue={pick && verdict ? { text: `${sizeLine(pick.size, pick.recommended)}. ${verdict.headline}` } : undefined}
        onPress={onOpen}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        <View style={tilePicture}>
          <GarmentIcon garment={g} />
        </View>
        <Text style={tileText.brand}>{g.brand}</Text>
        <Text style={tileText.name}>{g.name}</Text>
        {pick && verdict ? (
          <>
            <Text style={tileText.size}>{sizeLine(pick.size, pick.recommended)}</Text>
            <Text style={[tileText.verdict, { color: toneColor[verdict.tone] }]}>{verdict.headline}</Text>
          </>
        ) : (
          waiting && (
            // Bars the height of the two lines, so nothing jumps when they arrive.
            <View testID="tile-skeleton" style={styles.skeleton}>
              <View style={[styles.bar, { width: '70%' }]} />
              <View style={[styles.bar, { width: '55%' }]} />
            </View>
          )
        )}
        <GarmentBadge garment={g} />
      </Pressable>
      <TileActions>
        <FoldersButton count={folders} onPress={onFolders} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Unlike ${g.brand} ${g.name}`}
          onPress={onUnlike}
          hitSlop={2}
          style={({ pressed }) => [styles.heart, pressed && styles.pressed]}>
          <Heart />
        </Pressable>
      </TileActions>
    </Tile>
  );
}

const styles = StyleSheet.create({
  wall: { flex: 1 },
  basics: { gap: 20, paddingTop: spacing.xl, paddingHorizontal: spacing.md },
  basicsTitle: { fontFamily: fonts.display, fontSize: 27, lineHeight: 32, color: colors.ink },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: TILE_GAP },
  list: { gap: TILE_GAP, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  header: { gap: 20 },
  row: { gap: TILE_GAP, alignItems: 'flex-start' },
  main: { alignItems: 'flex-start', gap: 2 },
  pressed: { opacity: 0.7 },
  // Two 19 pt lines (size line + verdict), 4 above and below as the text has.
  skeleton: { gap: 7, paddingTop: 10, paddingBottom: 10, width: '100%' },
  bar: { height: 12, borderRadius: 6, backgroundColor: colors.line },
  heart: { width: 44, height: 44, marginLeft: 'auto', alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 23, color: colors.ink, textAlign: 'center' },
  emptyText: { maxWidth: 300, textAlign: 'center' },
});
