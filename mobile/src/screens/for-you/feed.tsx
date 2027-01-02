import * as Haptics from 'expo-haptics';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BrandProduct } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { sizeToFind } from '@choudo/core/ui-logic/brandText';
import { plateText } from '@choudo/core/ui-logic/plateText';
import { isBoolean, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import type { Rect } from '@/components/wall';
import type { Closet } from '@/hooks/use-closet';
import { usePersistentState } from '@/hooks/use-persistent-state';
import { colors, fonts } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

import { FlyingTag } from './flying-tag';
import { GrowingPhoto } from './growing-photo';
import type { TagPlace } from './pull-tag';
import { Slide } from './slide';

export interface FeedProps {
  ref?: Ref<FeedHandle>;
  /** What it opens with. A fresh feed is a new component: give it a `key`. */
  pieces: readonly BrandProduct[];
  shop: ShopBody;
  closet: Closet;
  /** How many Saved shows. */
  savedCount: number;
  /** For you is on screen, on the feed, with the app open. */
  active: boolean;
  onSeen: (id: string) => void;
  onWhy: (product: BrandProduct) => void;
  /** What we don't know yet: her size for this kind, asked about at this piece's shop. */
  onAskSize: (product: BrandProduct) => void;
  onExplore: () => void;
  onOpenCheck: () => void;
  onOpenSaved: () => void;
}

export interface FeedHandle {
  /**
   * Put a piece straight after the one on show, and go to it. `from` is for a photo she tapped: where it is, so it grows
   * there (null when that can't be told), and VoiceOver goes to the piece too.
   */
  show(product: BrandProduct, from?: Rect | null): void;
}

/** The slides that say how to save by the tag. */
const HINTS = 3;
/** Clear of the two words at the top (For you, Explore). */
const UNDER_SWITCH = 66;
/** A second press this soon after a save (ms) is the same one. */
const SAME_PRESS_MS = 400;

interface Flight {
  key: number;
  size: string | null;
  from: TagPlace;
}

/** The photo she tapped on the wall, on its way to the slide on show. */
interface Growing {
  product: BrandProduct;
  from: Rect;
  /** The slide's photo's; null until it has said. */
  height: number | null;
  /** The slide's own photo is on screen. */
  shown: boolean;
}

/** For you, one piece at a time, a screen each. Scrolled past is seen, nothing more; the tag, a double tap or the heart saves. */
export function Feed({ ref, pieces, shop, closet, savedCount, active, onSeen, onWhy, onAskSize, onExplore, onOpenCheck, onOpenSaved }: FeedProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const list = useRef<FlatList<BrandProduct | 'end'>>(null);
  const [items, setItems] = useState(pieces);
  const [at, setAt] = useState(0);
  const [hasPulled, setHasPulled] = usePersistentState(STORAGE_KEYS.tagPulled, false, isBoolean);
  const [flight, setFlight] = useState<Flight | null>(null);
  // The in-app browser covers the app, which stays active under it.
  const [atShop, setAtShop] = useState(false);
  const [growing, setGrowing] = useState<Growing | null>(null);
  if (growing && !active) setGrowing(null);
  /** The piece VoiceOver goes to, once its slide is drawn. */
  const [toRead, setToRead] = useState<string | null>(null);

  const seen = useRef(new Set<string>());
  function leave(piece: BrandProduct | undefined) {
    if (!piece || seen.current.has(piece.id)) return;
    seen.current.add(piece.id);
    onSeen(piece.id);
  }
  function moveTo(index: number) {
    if (index === at) return;
    leave(items[at]);
    setAt(index);
    setGrowing(null);
    setToRead(null);
  }
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active) leave(items[at]);
    wasActive.current = active;
  }, [active]);

  // Where `show` goes once its piece is in the list.
  const [goTo, setGoTo] = useState<{ index: number } | null>(null);
  useEffect(() => {
    if (goTo) list.current?.scrollToOffset({ offset: goTo.index * height, animated: false });
  }, [goTo]);
  // Where she is by now: a second `show` can come before the next render.
  const now = useRef({ items, at });
  now.current = { items, at };
  useImperativeHandle(ref, () => ({
    show(product, from) {
      setToRead(from === undefined ? null : product.id);
      const current = now.current.items[now.current.at];
      if (current?.id === product.id) return;
      const others = now.current.items.filter((p) => p.id !== product.id);
      const index = current ? others.indexOf(current) + 1 : others.length;
      const next = [...others.slice(0, index), product, ...others.slice(index)];
      // The one drawn, not one that was never on show.
      leave(items[at]);
      now.current = { items: next, at: index };
      setItems(next);
      setAt(index);
      setGoTo({ index });
      setGrowing(from && !reduceMotion ? { product, from, height: null, shown: false } : null);
    },
  }));

  /** News from a slide, kept while its photo grows. Made anew for each growth, so a slide already drawn says it again. */
  function hear(id: string, news: Partial<Pick<Growing, 'height' | 'shown'>>) {
    if (growing?.product.id !== id) return;
    setGrowing((was) => {
      if (was?.product.id !== id) return was;
      const next = { ...was, ...news };
      return next.height === was.height && next.shown === was.shown ? was : next;
    });
  }

  // Saved by now: a second save can come before the next render.
  const saved = useRef(new Set<string>());
  saved.current = new Set(closet.liked);
  const lastSave = useRef({ id: '', at: 0 });
  function save(product: BrandProduct, size: string | null, from: TagPlace) {
    if (saved.current.has(product.id)) return;
    saved.current.add(product.id);
    lastSave.current = { id: product.id, at: Date.now() };
    closet.toggle(product.id, size ?? '');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!reduceMotion) setFlight({ key: lastSave.current.at, size, from });
  }
  function pressHeart(product: BrandProduct, size: string | null, from: TagPlace) {
    if (!closet.liked.includes(product.id)) save(product, size, from);
    else if (lastSave.current.id !== product.id || Date.now() - lastSave.current.at > SAME_PRESS_MS) closet.toggle(product.id, size ?? '');
  }

  return (
    <View style={styles.feed}>
      <FlatList
        ref={list}
        testID="feed"
        data={[...items, 'end' as const]}
        keyExtractor={(item) => (item === 'end' ? item : item.id)}
        renderItem={({ item, index }) => {
          if (item === 'end') return <End height={height} shown={at === index} empty={items.length === 0} savedCount={savedCount} onExplore={onExplore} onOpenCheck={onOpenCheck} onOpenSaved={onOpenSaved} />;
          const plate = plateText(item, shop);
          return (
            <Slide
              product={item}
              plate={plate}
              height={height}
              shown={at === index}
              active={active && !atShop && at === index && !growing}
              near={Math.abs(at - index) <= 1}
              arriving={growing?.product.id === item.id}
              read={at === index && toRead === item.id}
              onRead={() => setToRead(null)}
              saved={closet.liked.includes(item.id)}
              hint={!hasPulled && index < HINTS}
              onSave={(from, by) => {
                if (by === 'pull') setHasPulled(true);
                save(item, plate.size, from);
              }}
              onHeart={(from) => pressHeart(item, plate.size, from)}
              onShopPage={setAtShop}
              onPhotoHeight={(tall) => hear(item.id, { height: tall })}
              onShown={() => hear(item.id, { shown: true })}
              onAsk={() => (sizeToFind(item, shop) === null ? onAskSize(item) : onWhy(item))}
            />
          );
        }}
        getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
        pagingEnabled
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        showsVerticalScrollIndicator={false}
        // The photo runs under the status bar, and a slide is exactly the window.
        contentInsetAdjustmentBehavior="never"
        scrollsToTop={false}
        scrollEventThrottle={16}
        // The growing photo wouldn't move with the list.
        onScrollBeginDrag={() => setGrowing(null)}
        onScroll={({ nativeEvent }) => moveTo(Math.max(0, Math.min(items.length, Math.round(nativeEvent.contentOffset.y / height))))}
      />
      {growing && (
        <GrowingPhoto
          key={growing.product.id}
          product={growing.product}
          from={growing.from}
          to={growing.height === null ? null : { x: 0, y: 0, width, height: growing.height }}
          shown={growing.shown}
          onDone={() => setGrowing(null)}
        />
      )}
      {flight && <FlyingTag key={flight.key} size={flight.size} from={flight.from} onLanded={() => setFlight(null)} />}
    </View>
  );
}

interface EndProps {
  height: number;
  shown: boolean;
  /** There were no pieces at all. */
  empty: boolean;
  savedCount: number;
  onExplore: () => void;
  onOpenCheck: () => void;
  onOpenSaved: () => void;
}

/** After the last piece, or in place of the first: never a dead end. With no pieces Explore has none either, so it's Check a link. */
function End({ height, shown, empty, savedCount, onExplore, onOpenCheck, onOpenSaved }: EndProps) {
  const insets = useSafeAreaInsets();
  const hasSaved = savedCount > 0;
  // With none left and some saved, she may have saved them all.
  const nothing = empty && !hasSaved;
  return (
    // Scrolls only when large text makes it taller than the window.
    <ScrollView
      testID="feed-end"
      style={{ height }}
      contentContainerStyle={[styles.end, { paddingTop: insets.top + UNDER_SWITCH }]}
      alwaysBounceVertical={false}
      bounces={false}
      nestedScrollEnabled
      scrollsToTop={false}
      contentInsetAdjustmentBehavior="never"
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}>
      <Text style={styles.endTitle} accessibilityRole="header">
        {nothing ? 'Nothing here comes in your size yet.' : 'You’ve seen everything in your size.'}
      </Text>
      {!nothing && (
        <ThemedText tone="muted" style={styles.endText}>
          New pieces show up here as shops add them.
        </ThemedText>
      )}
      <View style={styles.ways}>
        {hasSaved && <Button title={`See your ${savedCount} saved`} onPress={onOpenSaved} stretch />}
        <Button title={empty ? 'Check a link' : 'Open Explore'} variant={hasSaved ? 'outline' : 'primary'} onPress={empty ? onOpenCheck : onExplore} stretch />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  feed: { flex: 1, backgroundColor: colors.bg },
  end: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 32, paddingBottom: TAB_BAR },
  endTitle: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.ink, textAlign: 'center' },
  endText: { textAlign: 'center' },
  ways: { alignSelf: 'stretch', gap: 10, marginTop: 12 },
});
