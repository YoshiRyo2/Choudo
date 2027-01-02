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
import type { Closet } from '@/hooks/use-closet';
import { usePersistentState } from '@/hooks/use-persistent-state';
import { colors, fonts } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

import { FlyingTag } from './flying-tag';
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
  onOpenSaved: () => void;
}

export interface FeedHandle {
  /** Put a piece straight after the one on show, and go to it. */
  show(product: BrandProduct): void;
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

/** For you, one piece at a time, a screen each. Scrolled past is seen, nothing more; the tag, a double tap or the heart saves. */
export function Feed({ ref, pieces, shop, closet, savedCount, active, onSeen, onWhy, onAskSize, onExplore, onOpenSaved }: FeedProps) {
  const { height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const list = useRef<FlatList<BrandProduct | 'end'>>(null);
  const [items, setItems] = useState(pieces);
  const [at, setAt] = useState(0);
  const [hasPulled, setHasPulled] = usePersistentState(STORAGE_KEYS.tagPulled, false, isBoolean);
  const [flight, setFlight] = useState<Flight | null>(null);
  // The in-app browser covers the app, which stays active under it.
  const [atShop, setAtShop] = useState(false);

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
  useImperativeHandle(ref, () => ({
    show(product) {
      if (items[at]?.id === product.id) return;
      const others = items.filter((p) => p.id !== product.id);
      const current = items[at];
      const index = current ? others.indexOf(current) + 1 : others.length;
      leave(current);
      setItems([...others.slice(0, index), product, ...others.slice(index)]);
      setAt(index);
      setGoTo({ index });
    },
  }));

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
          if (item === 'end') return <End height={height} shown={at === index} empty={items.length === 0} savedCount={savedCount} onExplore={onExplore} onOpenSaved={onOpenSaved} />;
          const plate = plateText(item, shop);
          return (
            <Slide
              product={item}
              plate={plate}
              height={height}
              shown={at === index}
              active={active && !atShop && at === index}
              near={Math.abs(at - index) <= 1}
              saved={closet.liked.includes(item.id)}
              hint={!hasPulled && index < HINTS}
              onSave={(from, by) => {
                if (by === 'pull') setHasPulled(true);
                save(item, plate.size, from);
              }}
              onHeart={(from) => pressHeart(item, plate.size, from)}
              onShopPage={setAtShop}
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
        onScroll={({ nativeEvent }) => moveTo(Math.max(0, Math.min(items.length, Math.round(nativeEvent.contentOffset.y / height))))}
      />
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
  onOpenSaved: () => void;
}

/** After the last piece, or in place of the first: never a dead end. */
function End({ height, shown, empty, savedCount, onExplore, onOpenSaved }: EndProps) {
  const insets = useSafeAreaInsets();
  const hasSaved = !empty && savedCount > 0;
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
        {empty ? 'Nothing here comes in your size yet.' : 'You’ve seen everything in your size.'}
      </Text>
      {!empty && (
        <ThemedText tone="muted" style={styles.endText}>
          New pieces show up here as shops add them.
        </ThemedText>
      )}
      <View style={styles.ways}>
        {hasSaved && <Button title={`See your ${savedCount} saved`} onPress={onOpenSaved} stretch />}
        <Button title="Open Explore" variant={hasSaved ? 'outline' : 'primary'} onPress={onExplore} stretch />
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
