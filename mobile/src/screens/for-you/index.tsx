import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import type { BodyModel, BodyType } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import { catalogueFor, type CatalogueScope, type Garment, type GarmentCategory } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { modelNeeds, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { sizeToFind } from '@choudo/core/ui-logic/brandText';
import { catalogueToggle, endOfMatchingFeedText } from '@choudo/core/ui-logic/catalogueText';
import { sizedFromText } from '@choudo/core/ui-logic/feedCard';
import { shownLikes } from '@choudo/core/ui-logic/state/closet';
import { brandProductsFor, buildFeed, categoryOf, mixFeed, outOfSizeLast } from '@choudo/core/ui-logic/state/feed';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { AskHeight } from '@/components/ask-height';
import { Button } from '@/components/button';
import { KeypadHost } from '@/components/keypad';
import { Segmented } from '@/components/segmented';
import { ThemedText } from '@/components/themed-text';
import { Wordmark } from '@/components/wordmark';
import type { Closet } from '@/hooks/use-closet';
import { useForYouView, type ForYouView } from '@/hooks/use-for-you-view';
import { colors, fonts, spacing } from '@/theme';

import { Deck } from './deck';
import { Grid, GRID_EDGE, type FeedItem } from './grid';

export interface ForYouProps {
  /** Show garments for the body type's sizing (plus unisex), or all of them. */
  catalogue: CatalogueScope;
  onCatalogueChange: (scope: CatalogueScope) => void;
  /** What the garments are fitted to; null until there's a height, which is asked for over them. */
  model: BodyModel | null;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  /** Everything she gave, for the line that says what the sizes rest on. */
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  preference: PreferenceSpec;
  units: UnitSystem;
  closet: Closet;
  /** Every garment the app may show (useGarments: no samples in a store build). */
  garments: readonly Garment[];
  /** Brands' own products (empty where they aren't shown: useBrandProducts), sized by the brand's body chart. */
  brandProducts: readonly BrandProduct[];
  /** Changes whenever the route wants a fresh feed (the tab regained focus with saves changed elsewhere). */
  feedKey: number;
  onOpenItem: (item: FeedItem) => void;
  onOpenCheck: () => void;
  onOpenYourSize: () => void;
  onOpenSaved: () => void;
  /** False while another tab is on screen: garments' odds wait (default true). */
  active?: boolean;
}

type Filter = 'all' | GarmentCategory;
/** The website's filters (ForYou.tsx), each shown only when the feed has something in it. */
const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'top', label: 'Tops' },
  { value: 'onepiece', label: 'Dresses' },
  { value: 'bottom', label: 'Bottoms' },
  { value: 'outer', label: 'Jackets' },
];

const VIEWS: { value: ForYouView; label: string }[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'swipe', label: 'Swipe' },
];

/** iOS's tab bar over the bottom safe area (pt): the deck keeps Save and Pass above it. */
export const TAB_BAR_HEIGHT = 49;

/** Cards shown at first, and added by each "Show more". */
const PAGE = 24;

interface Feed {
  key: number;
  catalogue: CatalogueScope;
  bodyType: BodyType;
  items: FeedItem[];
}

/** The website's feed: garments and brand products taking turns, liked ones out, passed ones and ones you can't get in your size last. */
function buildForYouFeed(
  garments: readonly Garment[],
  brandProducts: readonly BrandProduct[],
  bodyType: BodyType,
  catalogue: CatalogueScope,
  closet: Closet,
  shop: ShopBody,
): FeedItem[] {
  const brands = brandProductsFor(brandProducts, bodyType, catalogue);
  const mixed = buildFeed<FeedItem>(mixFeed(catalogueFor(garments, bodyType, catalogue), brands), closet.swipes);
  return outOfSizeLast<Garment, BrandProduct>(mixed, (product) => sizeToFind(product, shop));
}

/** For you (the website's ForYou): clothes from every brand, each with your size pinned to its photo. */
export function ForYou({
  catalogue,
  onCatalogueChange,
  model,
  shop,
  record,
  onRecordChange,
  preference,
  units,
  closet,
  garments,
  brandProducts,
  feedKey,
  onOpenItem,
  onOpenCheck,
  onOpenYourSize,
  onOpenSaved,
  active = true,
}: ForYouProps) {
  const insets = useSafeAreaInsets();
  const { bodyType } = record;
  const scroll = useRef<ScrollViewInstance>(null);
  const pieces = useRef<ViewInstance>(null);
  const build = (): Feed => ({
    key: feedKey,
    catalogue,
    bodyType,
    items: buildForYouFeed(garments, brandProducts, bodyType, catalogue, closet, shop),
  });
  // Fixed until the route asks for a new one or the scope changes, so saving never reshuffles it.
  const [feed, setFeed] = useState(build);
  const [view, setView] = useForYouView();
  // Measured, so the deck can fit the card and its buttons in the room left under the header.
  const [viewport, setViewport] = useState(0);
  const [headHeight, setHeadHeight] = useState(0);
  const room = viewport > 0 && headHeight > 0 ? viewport - insets.top - insets.bottom - TAB_BAR_HEIGHT - headHeight : undefined;
  const swiping = view === 'swipe';
  const [filter, setFilter] = useState<Filter>('all');
  const [count, setCount] = useState(PAGE);
  if (feed.key !== feedKey || feed.catalogue !== catalogue || feed.bodyType !== bodyType) {
    setFeed(build());
    setCount(PAGE);
  }

  const filters = FILTERS.filter((f) => f.value === 'all' || feed.items.some((item) => categoryOf(item) === f.value));
  const current = filters.some((f) => f.value === filter) ? filter : 'all';
  const matching = current === 'all' ? feed.items : feed.items.filter((item) => categoryOf(item) === current);
  const shown = matching.slice(0, count);
  const likedCount = shownLikes(closet.liked, [...garments, ...brandProducts]).length;
  const scope = catalogueToggle(bodyType, catalogue);
  const end = (
    <EndOfFeed bodyType={bodyType} catalogue={catalogue} likedCount={likedCount} onShowAll={() => onCatalogueChange('all')} onOpenSaved={onOpenSaved} />
  );

  return (
    <KeypadHost scroll={scroll}>
      <ScrollView
        ref={scroll}
        testID="for-you-scroll"
        onLayout={(e) => setViewport(e.nativeEvent.layout.height)}
        style={styles.screen}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }}>
        <View testID="for-you-head" style={styles.head} onLayout={(e) => setHeadHeight(e.nativeEvent.layout.height)}>
          <View style={styles.bar}>
            {/* The page's name for VoiceOver; the wordmark is what shows. */}
            <View accessible accessibilityRole="header" accessibilityLabel="For you">
              <Wordmark />
            </View>
            <Pressable accessibilityRole="button" onPress={onOpenYourSize} style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}>
              <Text style={styles.sizedFor}>{sizedFromText(shop, record, units)}</Text>
              <Icon d="M4 20h4L19 9l-4-4L4 16z" size={14} color={colors.muted} />
            </Pressable>
          </View>
          {/* In Swipe the header stays compact, so the card and its buttons fit on one screen. */}
          {!swiping && (
            <Pressable accessibilityRole="button" onPress={onOpenCheck} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
              <Icon d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" size={18} color={colors.ink} />
              <Text style={styles.linkText}>Paste a link you found on TikTok or IG</Text>
            </Pressable>
          )}
          <Segmented label="View" hideLabel value={view} options={VIEWS} onChange={setView} style={styles.view} />
          <Segmented
            label="Filter"
            hideLabel
            value={current}
            options={[...filters]}
            onChange={(next) => {
              setFilter(next);
              setCount(PAGE);
            }}
          />
          {!swiping && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={scope.accessibleName}
              onPress={() => onCatalogueChange(scope.next)}
              style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}>
              <Text style={styles.scope}>
                Show: <Text style={styles.scopeValue}>{scope.label}</Text>
              </Text>
            </Pressable>
          )}
        </View>

        {feed.items.some((item) => !('chartKey' in item)) && (
          <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} answer={pieces} style={styles.ask} />
        )}
        <View ref={pieces}>
          {swiping ? (
            <Deck items={matching} model={model} shop={shop} preference={preference} closet={closet} onOpenItem={onOpenItem} end={end} active={active} room={room} />
          ) : (
            <>
              <Grid items={shown} model={model} shop={shop} preference={preference} closet={closet} onOpenItem={onOpenItem} active={active} />
              {shown.length < matching.length ? (
                <View style={styles.more}>
                  <Button title="Show more" variant="outline" onPress={() => setCount(count + PAGE)} />
                </View>
              ) : (
                current === 'all' && end
              )}
            </>
          )}
        </View>
      </ScrollView>
    </KeypadHost>
  );
}

/** The website's end of the feed: why it ended, a way to see more, and the way to what you saved. */
export function EndOfFeed({
  bodyType,
  catalogue,
  likedCount,
  onShowAll,
  onOpenSaved,
}: {
  bodyType: BodyType;
  catalogue: CatalogueScope;
  likedCount: number;
  onShowAll: () => void;
  onOpenSaved: () => void;
}) {
  return (
    <View style={styles.end}>
      <Text style={styles.endTitle} accessibilityRole="header">
        No more garments
      </Text>
      {catalogue === 'matching' ? (
        <>
          <ThemedText tone="muted" style={styles.endText}>
            {endOfMatchingFeedText(bodyType)}
          </ThemedText>
          <Button title="Show all garments" variant="outline" onPress={onShowAll} />
        </>
      ) : (
        <ThemedText tone="muted" style={styles.endText}>
          You’ve seen everything we have for now. New garments will show up here as we add them.
        </ThemedText>
      )}
      {likedCount > 0 && <Button title={`See your ${likedCount} saved`} onPress={onOpenSaved} />}
    </View>
  );
}

function Icon({ d, size, color }: { d: string; size: number; color: string }) {
  return (
    <Svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
      <Path d={d} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  head: { gap: 4, paddingTop: spacing.md, paddingHorizontal: GRID_EDGE + 8, paddingBottom: 8 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  quiet: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  sizedFor: { fontFamily: fonts.textSemiBold, fontSize: 13, lineHeight: 18, color: colors.muted },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    marginVertical: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.ink,
  },
  linkText: { flexShrink: 1, fontFamily: fonts.text, fontSize: 15, lineHeight: 20, color: colors.muted },
  scope: { fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: colors.muted },
  scopeValue: { color: colors.ink, textDecorationLine: 'underline' },
  pressed: { opacity: 0.7 },
  ask: { paddingTop: 8, paddingBottom: 20, paddingHorizontal: GRID_EDGE + 8 },
  more: { alignItems: 'center', marginTop: spacing.lg },
  view: { marginBottom: 6 },
  end: { alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  endTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 23, color: colors.ink, textAlign: 'center' },
  endText: { maxWidth: 300, textAlign: 'center' },
});
