import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type Ref } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, soldOutSizes } from '@choudo/core/ui-logic/brandText';
import { BIG, blockHeight, columnWidth, photoHeight, WALL_GAP, wallBlocks, type Placed, type WallBlock } from '@choudo/core/ui-logic/wall';

import { colors, fonts, radius } from '@/theme';

import { BrandPhoto } from './brand-photo';
import { HangTag, useTagWidth } from './hang-tag';
import { HeartIcon } from './heart-icon';
import { TAG_HOLE, tagHeight, TagShape } from './tag-shape';

/** Where a tile is, in the window (pt). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WallHandle {
  toTop(): void;
  /** What scrolls it, for a KeypadHost around it. */
  scrollView(): ScrollViewInstance | null;
}

export interface WallProps {
  ref?: Ref<WallHandle>;
  pieces: readonly BrandProduct[];
  shop: ShopBody;
  /** Ids with a heart on their photo. None in Saved, where they all would. */
  saved?: readonly string[];
  /** The piece she tapped, and where its photo is; null when that can't be told. */
  onOpen: (product: BrandProduct, from: Rect | null) => void;
  header?: ReactElement;
  footer?: ReactElement;
  paddingBottom: number;
  /** The footer has a number to type in: the wall makes room for the number pad. */
  typing?: boolean;
  /** A tap on the status bar goes to the top. False while something else is on show. */
  scrollsToTop?: boolean;
}

/** The part of a brand's photo a tile keeps: near the top, where faces and necklines are. */
export const TILE_CROP = { top: '12%', left: '50%' } as const;
/** Kept decoded, so the photo that grows from a tile is there from its first frame. */
export const TILE_CACHE = 'memory-disk';
/** How wide a photo (px) a tile asks Shopify for, by its own width and the window's. */
export const tilePhotoWidth = (tile: Pick<Rect, 'width'>, windowWidth: number): number => (tile.width > windowWidth / 2 ? 900 : 500);

/** From the photo's top edge to the tag's hole. */
const STRING = 12;
/** The photo grows this much under her finger. */
const PRESSED = 1.04;
const PRESS_MS = 350;
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);

/** What a list with a field in it takes. Its KeypadHost scrolls the field clear of the bar over the pad. */
const FOR_KEYBOARD = { automaticallyAdjustKeyboardInsets: true, keyboardShouldPersistTaps: 'handled', keyboardDismissMode: 'on-drag' } as const;

/** True while there's something to type, and until the keyboard has gone: iOS leaves its room behind in a list that stops making any before that. */
function useKeyboardRoom(typing: boolean): boolean {
  const [room, setRoom] = useState(typing);
  if (typing && !room) setRoom(true);
  useEffect(() => {
    if (typing || !room) return;
    if (!Keyboard.isVisible()) {
      setRoom(false);
      return;
    }
    const gone = Keyboard.addListener('keyboardDidHide', () => setRoom(false));
    return () => gone.remove();
  }, [typing, room]);
  return room;
}

/** Brand photos in different sizes, edge to edge, each with your size hanging on it. Only the blocks near the screen are drawn. */
export function Wall({ ref, pieces, shop, saved, onOpen, header, footer, paddingBottom, typing = false, scrollsToTop }: WallProps) {
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<WallBlock<BrandProduct>>>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [laidOut, setLaidOut] = useState(false);
  const keyboardRoom = useKeyboardRoom(typing);
  useImperativeHandle(ref, () => ({
    toTop: () => list.current?.scrollToOffset({ offset: 0, animated: false }),
    scrollView: () => list.current?.getNativeScrollRef() ?? null,
  }));

  const blocks = useMemo(() => wallBlocks(pieces), [pieces]);
  // Where each block starts, under the header.
  const starts = useMemo(() => {
    const at = [0];
    for (const block of blocks) at.push(at.at(-1)! + blockHeight(block, width));
    return at;
  }, [blocks, width]);
  const top = header ? headerHeight : 0;

  // One function for good, so a new `onOpen` doesn't draw the tiles again.
  const latest = useRef(onOpen);
  useLayoutEffect(() => {
    latest.current = onOpen;
  }, [onOpen]);
  const open = useCallback<WallProps['onOpen']>((product, from) => latest.current(product, from), []);

  return (
    <FlatList
      ref={list}
      testID="wall"
      style={styles.wall}
      contentContainerStyle={{ paddingBottom }}
      data={blocks}
      extraData={saved}
      keyExtractor={(block) => block.big.id}
      renderItem={({ item }) => <Block block={item} width={width} shop={shop} saved={saved} onOpen={open} />}
      getItemLayout={(_, index) => ({ length: blockHeight(blocks[index]!, width), offset: top + starts[index]!, index })}
      ListHeaderComponent={
        header && (
          <View testID="wall-header" onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
            {header}
          </View>
        )
      }
      ListFooterComponent={footer}
      windowSize={3}
      // The list never lets go of the rows it starts with, so once it knows its height it has none.
      initialNumToRender={laidOut ? 0 : 1}
      onLayout={() => setLaidOut(true)}
      maxToRenderPerBatch={1}
      contentInsetAdjustmentBehavior="never"
      scrollsToTop={scrollsToTop}
      {...(keyboardRoom && FOR_KEYBOARD)}
    />
  );
}

interface BlockProps extends Pick<WallProps, 'shop' | 'saved' | 'onOpen'> {
  block: WallBlock<BrandProduct>;
  /** The wall's. */
  width: number;
}

/** Up to seven photos: one across, two columns that end level, and maybe one more across. */
const Block = memo(function Block({ block, width, shop, saved, onOpen }: BlockProps) {
  const { big, left, right, last } = block;
  const total = blockHeight(block, width);
  const across = photoHeight(BIG, width);
  const columns = total - (last ? 2 : 1) * (across + WALL_GAP) - WALL_GAP;
  const tile = (product: BrandProduct, tileWidth: number, height: number) => (
    <Tile
      key={product.id}
      product={product}
      width={tileWidth}
      height={height}
      photoWidth={tilePhotoWidth({ width: tileWidth }, width)}
      shop={shop}
      saved={saved?.includes(product.id) ?? false}
      onOpen={onOpen}
    />
  );
  const column = (side: readonly Placed<BrandProduct>[]) => {
    const each = columnWidth(width);
    // The last photo takes what's left, so rounding never leaves a step.
    let room = columns;
    return (
      <View style={styles.column}>
        {side.map(({ item, ratio }, i) => {
          const height = i === side.length - 1 ? room : photoHeight(ratio, each);
          room -= height + WALL_GAP;
          return tile(item, each, height);
        })}
      </View>
    );
  };
  return (
    <View style={[styles.column, { height: total }]}>
      {tile(big, width, across)}
      {left.length > 0 && (
        <View style={styles.columns}>
          {column(left)}
          {column(right)}
        </View>
      )}
      {last && tile(last, width, across)}
    </View>
  );
});

interface TileProps extends Pick<WallProps, 'shop' | 'onOpen'> {
  product: BrandProduct;
  width: number;
  height: number;
  /** What to ask Shopify for (px). */
  photoWidth: number;
  saved: boolean;
}

/** One photo: a single button for VoiceOver, with her size on a small tag, or why there's none to buy. */
const Tile = memo(function Tile({ product, width, height, photoWidth, shop, saved, onOpen }: TileProps) {
  const reduceMotion = useReducedMotion();
  const tile = useRef<ViewInstance>(null);
  const scale = useSharedValue(1);
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const scaleTo = (to: number) => {
    if (!reduceMotion) scale.set(withTiming(to, { duration: PRESS_MS, easing: EASE }));
  };

  const { size, headline, notes, need } = brandAnswer(product, shop);
  const canBuy = product.sizesInStock.includes(size);
  const said = [canBuy ? `${size}, for you` : headline, ...notes, ...(saved ? ['Saved'] : [])];

  return (
    <Pressable
      ref={tile}
      accessibilityRole="button"
      accessibilityLabel={`${BODY_CHARTS[product.chartKey].name} ${product.title}`}
      accessibilityValue={{ text: said.reduce((text, next) => `${text}${text.endsWith('.') ? '' : '.'} ${next}`) }}
      onPressIn={() => scaleTo(PRESSED)}
      onPressOut={() => scaleTo(1)}
      onPress={() =>
        tile.current?.measureInWindow((x, y, measured, tall) => onOpen(product, measured > 0 ? { x, y, width: measured, height: tall } : null))
      }
      style={[styles.tile, { width, height }]}>
      <Animated.View style={[StyleSheet.absoluteFill, grow]}>
        <BrandPhoto product={product} width={photoWidth} contentPosition={TILE_CROP} cachePolicy={TILE_CACHE} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {(canBuy || need) && <HungTag size={canBuy ? size : null} />}
      {soldOutSizes(product).includes(size) && (
        <View testID="sold-out" style={styles.soldOut}>
          {/* Up to twice the size, where it still fits the shortest photo. */}
          <Text style={styles.soldOutText} maxFontSizeMultiplier={2}>{`Sold out in ${size}`}</Text>
        </View>
      )}
      {saved && (
        <View testID="wall-saved" style={styles.heart}>
          <HeartIcon filled size={16} />
        </View>
      )}
    </Pressable>
  );
});

/** The small tag on its string, from the photo's top edge; its back when we can't size the piece yet. */
function HungTag({ size }: { size: string | null }) {
  const width = useTagWidth('wall');
  return (
    <View testID="wall-tag" style={styles.hung}>
      <View style={{ marginTop: STRING - TAG_HOLE * tagHeight(width) }}>
        {size === null ? <TagShape width={width} back /> : <HangTag size={size} note="" scale="wall" />}
      </View>
      {/* Into the hole, so it's drawn over the tag. */}
      <View style={[styles.string, { left: width / 2 - 1 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { flex: 1, backgroundColor: colors.bg },
  column: { gap: WALL_GAP },
  columns: { flexDirection: 'row', gap: WALL_GAP },
  tile: { overflow: 'hidden' },
  hung: { position: 'absolute', top: 0, left: 14 },
  string: { position: 'absolute', top: 0, width: 2, height: STRING, backgroundColor: colors.string },
  soldOut: { position: 'absolute', top: 12, left: 14, maxWidth: '80%', paddingVertical: 5, paddingHorizontal: 8, borderRadius: radius.s, backgroundColor: colors.bg },
  soldOutText: { fontFamily: fonts.textBold, fontSize: 13, lineHeight: 16, color: colors.ink },
  // On plum, so it shows on a white photo too.
  heart: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
});
