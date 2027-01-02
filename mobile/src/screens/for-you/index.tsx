import { useRef, useState, type ReactNode, type Ref } from 'react';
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
import { colors, fonts, spacing } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

import { Feed, type FeedHandle, type FeedProps } from './feed';
import { Grid, GRID_EDGE, type FeedItem } from './grid';

/** One piece at a time, or the grid. */
export type ForYouView = 'feed' | 'explore';

export interface ForYouProps extends Pick<FeedProps, 'onSeen' | 'onWhy' | 'onAskSize'> {
  /** The feed's pieces, a new key with each fresh feed. Null where no brand's clothes are shown: then there's only the grid. */
  feed: { key: number; pieces: readonly BrandProduct[] } | null;
  feedRef?: Ref<FeedHandle>;
  view: ForYouView;
  onView: (view: ForYouView) => void;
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
  /** Changes whenever the route wants a fresh grid (the tab regained focus with saves changed elsewhere). */
  exploreKey: number;
  onOpenItem: (item: FeedItem) => void;
  onOpenCheck: () => void;
  onOpenYourSize: () => void;
  onOpenSaved: () => void;
  /** For you is on screen, with the app open: nothing moves, and garments' odds wait, while it isn't. */
  active: boolean;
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

/** The two words over the feed and the grid. */
const VIEWS: { value: ForYouView; label: string }[] = [
  { value: 'feed', label: 'For you' },
  { value: 'explore', label: 'Explore' },
];
const SWITCH_TOP = 10;
const SWITCH_HEIGHT = 44;

/** Cards shown at first, and added by each "Show more". */
const PAGE = 24;

interface Pieces {
  key: number;
  catalogue: CatalogueScope;
  bodyType: BodyType;
  items: FeedItem[];
}

/** Explore's pieces, in the website's order: garments and brand products taking turns, liked ones out, passed ones and ones you can't get in your size last. */
function explorePieces(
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

/** For you: her feed, one piece at a time, with Explore beside it. Both stay as she left them once opened; the one not on show is still. */
export function ForYou({ feed, feedRef, view, onView, onSeen, onWhy, onAskSize, active, ...explore }: ForYouProps) {
  const insets = useSafeAreaInsets();
  const onFeed = feed !== null && view === 'feed';
  const explored = useRef(false);
  if (!onFeed) explored.current = true;
  const { closet, garments, brandProducts, shop, onOpenSaved } = explore;
  const savedCount = shownLikes(closet.liked, [...garments, ...brandProducts]).length;

  return (
    <View style={styles.screen}>
      {/* Before what it switches, so VoiceOver starts here. */}
      {feed && (
        <View testID="for-you-switch" style={[styles.switch, { top: insets.top + SWITCH_TOP }]}>
          {VIEWS.map(({ value, label }) => {
            const selected = (value === 'feed') === onFeed;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => onView(value)}
                style={({ pressed }) => [styles.word, pressed && styles.pressed]}>
                <Text style={[styles.wordText, selected && styles.wordSelected]} numberOfLines={1} maxFontSizeMultiplier={2}>
                  {label}
                </Text>
                {selected && <View style={styles.underline} />}
              </Pressable>
            );
          })}
        </View>
      )}
      {feed && (
        <Layer shown={onFeed}>
          <Feed
            key={feed.key}
            ref={feedRef}
            pieces={feed.pieces}
            shop={shop}
            closet={closet}
            savedCount={savedCount}
            active={active && onFeed}
            onSeen={onSeen}
            onWhy={onWhy}
            onAskSize={onAskSize}
            onExplore={() => onView('explore')}
            onOpenSaved={onOpenSaved}
          />
        </Layer>
      )}
      {explored.current && (
        <Layer shown={!onFeed}>
          <Explore {...explore} likedCount={savedCount} active={active && !onFeed} beside={feed !== null} />
        </Layer>
      )}
    </View>
  );
}

/** One of the two views, the whole screen. Hidden, it keeps its size, so its place in the scroll is kept too. */
function Layer({ shown, children }: { shown: boolean; children: ReactNode }) {
  return (
    <View
      style={[StyleSheet.absoluteFill, !shown && styles.hidden]}
      pointerEvents={shown ? 'auto' : 'none'}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}>
      {children}
    </View>
  );
}

interface ExploreProps extends Omit<ForYouProps, 'feed' | 'feedRef' | 'view' | 'onView' | 'onSeen' | 'onWhy' | 'onAskSize'> {
  likedCount: number;
  /** The feed is beside it: the two words are at its top, in the wordmark's place. */
  beside: boolean;
}

/** Every brand's clothes and the drawings in a grid (the website's ForYou), each with your size pinned to its photo. */
function Explore({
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
  exploreKey,
  onOpenItem,
  onOpenCheck,
  onOpenYourSize,
  onOpenSaved,
  likedCount,
  active,
  beside,
}: ExploreProps) {
  const insets = useSafeAreaInsets();
  const { bodyType } = record;
  const scroll = useRef<ScrollViewInstance>(null);
  const pieces = useRef<ViewInstance>(null);
  const build = (): Pieces => ({
    key: exploreKey,
    catalogue,
    bodyType,
    items: explorePieces(garments, brandProducts, bodyType, catalogue, closet, shop),
  });
  // Fixed until the route asks for a new one or the scope changes, so saving never reshuffles it.
  const [feed, setFeed] = useState(build);
  const [filter, setFilter] = useState<Filter>('all');
  const [count, setCount] = useState(PAGE);
  if (feed.key !== exploreKey || feed.catalogue !== catalogue || feed.bodyType !== bodyType) {
    setFeed(build());
    setCount(PAGE);
  }

  const filters = FILTERS.filter((f) => f.value === 'all' || feed.items.some((item) => categoryOf(item) === f.value));
  const current = filters.some((f) => f.value === filter) ? filter : 'all';
  const matching = current === 'all' ? feed.items : feed.items.filter((item) => categoryOf(item) === current);
  const shown = matching.slice(0, count);
  const scope = catalogueToggle(bodyType, catalogue);

  return (
    <KeypadHost scroll={scroll}>
      <ScrollView
        ref={scroll}
        testID="for-you-scroll"
        style={styles.screen}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingTop: insets.top + (beside ? SWITCH_TOP + SWITCH_HEIGHT : 0),
          paddingBottom: Math.max(insets.bottom, TAB_BAR) + spacing.xl,
        }}>
        <View style={styles.head}>
          <View style={styles.bar}>
            {/* The page's name for VoiceOver; the wordmark is what shows. */}
            {!beside && (
              <View accessible accessibilityRole="header" accessibilityLabel="For you">
                <Wordmark />
              </View>
            )}
            <Pressable accessibilityRole="button" onPress={onOpenYourSize} style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}>
              <Text style={styles.sizedFor}>{sizedFromText(shop, record, units)}</Text>
              <Icon d="M4 20h4L19 9l-4-4L4 16z" size={14} color={colors.muted} />
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" onPress={onOpenCheck} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <Icon d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" size={18} color={colors.ink} />
            <Text style={styles.linkText}>Paste a link you found on TikTok or IG</Text>
          </Pressable>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={scope.accessibleName}
            onPress={() => onCatalogueChange(scope.next)}
            style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}>
            <Text style={styles.scope}>
              Show: <Text style={styles.scopeValue}>{scope.label}</Text>
            </Text>
          </Pressable>
        </View>

        {feed.items.some((item) => !('chartKey' in item)) && (
          <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} answer={pieces} style={styles.ask} />
        )}
        <View ref={pieces}>
          <Grid items={shown} model={model} shop={shop} preference={preference} closet={closet} onOpenItem={onOpenItem} active={active} />
          {shown.length < matching.length ? (
            <View style={styles.more}>
              <Button title="Show more" variant="outline" onPress={() => setCount(count + PAGE)} />
            </View>
          ) : (
            current === 'all' && (
              <EndOfFeed bodyType={bodyType} catalogue={catalogue} likedCount={likedCount} onShowAll={() => onCatalogueChange('all')} onOpenSaved={onOpenSaved} />
            )
          )}
        </View>
      </ScrollView>
    </KeypadHost>
  );
}

/** The website's end of the feed: why it ended, a way to see more, and the way to what you saved. */
function EndOfFeed({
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
  hidden: { opacity: 0 },
  switch: { position: 'absolute', zIndex: 1, left: 10, flexDirection: 'row', paddingHorizontal: 5, borderRadius: SWITCH_HEIGHT / 2, backgroundColor: colors.bg },
  word: { minWidth: 44, minHeight: SWITCH_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  wordText: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 18, color: colors.muted },
  wordSelected: { color: colors.ink },
  underline: { position: 'absolute', left: 8, right: 8, bottom: 9, height: 2, backgroundColor: colors.brand },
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
  end: { alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  endTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 23, color: colors.ink, textAlign: 'center' },
  endText: { maxWidth: 300, textAlign: 'center' },
});
