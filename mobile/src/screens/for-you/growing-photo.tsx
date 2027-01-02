import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { BrandProduct } from '@choudo/core/domain/links';

import { BrandPhoto } from '@/components/brand-photo';
import { TILE_CACHE, TILE_CROP, tilePhotoWidth, type Rect } from '@/components/wall';

export const GROW_MS = 320;
/** The longest it waits over the feed for the feed's own photo. */
export const WAIT_MS = 1000;
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);

export interface GrowingPhotoProps {
  product: BrandProduct;
  /** The tile she tapped, in the window. */
  from: Rect;
  /** The feed's photo; null until the slide has said how tall it is. */
  to: Rect | null;
  /** The feed's own photo is on screen under it. */
  shown: boolean;
  /** Time to take it away. May be called again. */
  onDone: () => void;
}

/**
 * The photo she tapped on the wall, growing into the feed's. Grown, it stays until the feed's own photo shows, so she
 * never sees plain plum; but it always goes, whatever the feed does.
 */
export function GrowingPhoto({ product, from, to, shown, onDone }: GrowingPhotoProps) {
  const window = useWindowDimensions();
  const grown = useSharedValue(0);
  const [landed, setLanded] = useState(false);
  const ready = to !== null;
  useEffect(() => {
    if (ready) {
      grown.set(
        withTiming(1, { duration: GROW_MS, easing: EASE }, (finished) => {
          if (finished) scheduleOnRN(setLanded, true);
        }),
      );
    }
    const last = setTimeout(onDone, ready ? GROW_MS + WAIT_MS : WAIT_MS);
    return () => clearTimeout(last);
    // One growth each: another piece is a new component.
  }, [ready]);
  useEffect(() => {
    if (landed && shown) onDone();
  }, [landed, shown]);

  // Its frame, not a scale: the crop changes on the way, and the photo is never stretched.
  const frame = useAnimatedStyle(() => {
    const t = grown.get();
    const end = to ?? from;
    return {
      left: from.x + (end.x - from.x) * t,
      top: from.y + (end.y - from.y) * t,
      width: from.width + (end.width - from.width) * t,
      height: from.height + (end.height - from.height) * t,
    };
  });

  return (
    <View testID="growing" style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View testID="growing-photo" style={[styles.photo, frame]}>
        {/* As the tile asks for it: from memory, as reading it from disk again would show an empty box first. */}
        <BrandPhoto
          product={product}
          width={tilePhotoWidth(from, window.width)}
          contentPosition={TILE_CROP}
          cachePolicy={TILE_CACHE}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ photo: { position: 'absolute', overflow: 'hidden' } });
