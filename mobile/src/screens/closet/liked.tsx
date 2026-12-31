import { useMemo, useState, type ReactNode, type RefObject } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import type { BodyModel } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import { categoriesIn, type Garment, type GarmentCategory } from '@choudo/core/domain/garments';
import { BODY_CHARTS, earnsCommission, type BrandProduct } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, COMMISSION_LINE } from '@choudo/core/ui-logic/brandText';
import { sizeLine, verdictLine } from '@choudo/core/ui-logic/fitText';
import { shownLikes } from '@choudo/core/ui-logic/state/closet';
import { categoryOf } from '@choudo/core/ui-logic/state/feed';
import { suggestedSize } from '@choudo/core/ui-logic/state/outfit';

import { BrandPhoto } from '@/components/brand-photo';
import { Button } from '@/components/button';
import { FoldersButton } from '@/components/folders-button';
import { GarmentBadge } from '@/components/garment-badge';
import { GarmentIcon } from '@/components/garment-icon';
import { Segmented } from '@/components/segmented';
import { ShopButton } from '@/components/shop-button';
import { ThemedText } from '@/components/themed-text';
import { toneColor } from '@/components/tone';
import { useOddsQueue } from '@/hooks/use-odds-queue';
import { colors, fonts, radius, spacing } from '@/theme';

import { Heart, Tile, TILE_GAP, TileActions, tilePicture, tileText, useTileWidth } from './tile';

type Filter = 'all' | GarmentCategory;

export interface LikedProps {
  /** "How tall are you?", while the garments wait for it. */
  askHeight: ReactNode;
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
  onUnlike: (garmentId: string) => void;
  onFolders: (garment: Garment) => void;
  /** Undefined where there's no For you (a store build, for now). */
  onOpenDiscover?: () => void;
  onCheckLink: () => void;
  /** False while the Closet isn't the tab on screen: tiles wait to fill in. */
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

/**
 * Everything you've liked, newest first, filterable by tops, bottoms, jackets and dresses
 * (the web LikedTab): garments and brand products. A garment tile's size and verdict fill in as its
 * odds are worked out; a brand product says your size by the brand's chart and has its own Shop.
 * Every tile opens its item page.
 */
export function Liked({
  askHeight,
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
  const [picked, setFilter] = useState<Filter>('all');
  // Likes for pieces the app doesn't show (gone, a sample in a store build, a product no longer in the
  // generated file) are skipped; storage keeps them.
  const liked = useMemo(() => shownLikes<Garment | BrandProduct>(likedIds, [...garments, ...brandProducts]), [likedIds, garments, brandProducts]);
  // A category with nothing in it at all gets no filter.
  const filters = useMemo(() => {
    const inCatalogue = new Set([...categoriesIn(garments), ...liked.map(categoryOf)]);
    return FILTERS.filter((f) => f.value === 'all' || inCatalogue.has(f.value));
  }, [garments, liked]);
  const filter = filters.some((f) => f.value === picked) ? picked : 'all';
  const shown = useMemo(() => (filter === 'all' ? liked : liked.filter((g) => categoryOf(g) === filter)), [liked, filter]);
  const shownGarments = useMemo(() => shown.filter((g): g is Garment => !('chartKey' in g)), [shown]);
  const odds = useOddsQueue(model, preference, shownGarments, { active });

  if (liked.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle} accessibilityRole="header">
          Nothing liked yet
        </Text>
        <ThemedText tone="muted" style={styles.emptyText}>
          {onOpenDiscover
            ? 'Tap the heart in For you, or swipe right, to keep a garment here.'
            : 'Paste a Uniqlo or Zara link, try it on, then save the outfit. You’ll find it under Outfits.'}
        </ThemedText>
        {/* A button hugs the left of what it's in: this box puts it under the words. */}
        <View>
          {onOpenDiscover ? <Button title="Browse For you" onPress={onOpenDiscover} /> : <Button title="Check a link" onPress={onCheckLink} />}
        </View>
      </View>
    );
  }

  return (
    <FlatList
      data={shown}
      keyExtractor={(g) => g.id}
      numColumns={2}
      contentContainerStyle={styles.list}
      columnWrapperStyle={styles.row}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      ListHeaderComponent={
        <View style={styles.header}>
          {liked.some((g) => !('chartKey' in g)) && askHeight}
          <Segmented
            label="Show"
            hideLabel
            value={filter}
            options={filters.map((f) => (f.value === 'all' ? { value: f.value, label: `All ${liked.length}` } : f))}
            onChange={setFilter}
          />
        </View>
      }
      ListEmptyComponent={
        <ThemedText variant="small" tone="muted">
          {`No liked ${FILTER_WORD[filter]} yet.`}
        </ThemedText>
      }
      renderItem={({ item }) => {
        if ('chartKey' in item) return <BrandTile product={item} shop={shop} onOpen={() => onOpen(item)} onUnlike={onUnlike} />;
        const g = item;
        const o = odds.get(g.id);
        const pick = o ? suggestedSize(o, g) : null;
        const size = pick?.size ?? null;
        const verdict = o && size ? verdictLine(o, size, g) : null;
        return (
          <Tile ref={g.id === shownGarments[0]?.id ? answer : undefined}>
            <Pressable
              testID={`garment-tile-${g.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${g.brand} ${g.name}`}
              accessibilityValue={pick && verdict ? { text: `${sizeLine(pick.size, pick.recommended)}. ${verdict.headline}` } : undefined}
              onPress={() => onOpen(g)}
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
                model && (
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
              <FoldersButton count={folderCount(g.id)} onPress={() => onFolders(g)} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Unlike ${g.brand} ${g.name}`}
                onPress={() => onUnlike(g.id)}
                hitSlop={2}
                style={({ pressed }) => [styles.heart, pressed && styles.pressed]}>
                <Heart />
              </Pressable>
            </TileActions>
          </Tile>
        );
      }}
    />
  );
}

/** A liked brand product (the website's BrandTile): its photo, your size by the brand's chart, and where to buy it. */
function BrandTile({ product, shop, onOpen, onUnlike }: { product: BrandProduct; shop: ShopBody; onOpen: () => void; onUnlike: (id: string) => void }) {
  const width = useTileWidth();
  const brand = BODY_CHARTS[product.chartKey].name;
  const answer = brandAnswer(product, shop);
  return (
    <Tile>
      <Pressable
        testID={`garment-tile-${product.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${brand} ${product.title}`}
        accessibilityValue={{ text: [answer.headline, ...answer.notes].join(' ') }}
        onPress={onOpen}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        {/* The tile's inner width (10 pt padding either side), 2:3. */}
        <BrandPhoto product={product} style={[styles.photo, { width: width - 22, height: (width - 22) * 1.5 }]} width={400} />
        <Text style={tileText.brand}>{brand}</Text>
        <Text style={tileText.name}>{product.title}</Text>
        {[answer.headline, ...answer.notes].map((line) => (
          <Text key={line} style={tileText.size}>
            {line}
          </Text>
        ))}
      </Pressable>
      <TileActions>
        <ShopButton product={product} variant="outline" buttonSize="sm" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Unlike ${brand} ${product.title}`}
          onPress={() => onUnlike(product.id)}
          hitSlop={2}
          style={({ pressed }) => [styles.heart, pressed && styles.pressed]}>
          <Heart />
        </Pressable>
      </TileActions>
      {earnsCommission(product) && <Text style={[tileText.brand, styles.commission]}>{COMMISSION_LINE}</Text>}
    </Tile>
  );
}

const styles = StyleSheet.create({
  photo: { marginBottom: 6, borderRadius: radius.s },
  list: { gap: TILE_GAP, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  header: { gap: 20 },
  row: { gap: TILE_GAP, alignItems: 'flex-start' },
  main: { alignItems: 'flex-start', gap: 2 },
  pressed: { opacity: 0.7 },
  // Two 19 pt lines (size line + verdict), 4 above and below as the text has.
  skeleton: { gap: 7, paddingTop: 10, paddingBottom: 10, width: '100%' },
  bar: { height: 12, borderRadius: 6, backgroundColor: colors.line },
  commission: { marginTop: 4 },
  heart: { width: 44, height: 44, marginLeft: 'auto', alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 23, color: colors.ink, textAlign: 'center' },
  emptyText: { maxWidth: 300, textAlign: 'center' },
});
