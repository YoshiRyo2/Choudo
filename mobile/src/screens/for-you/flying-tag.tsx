import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { HangTag, useTagWidth } from '@/components/hang-tag';
import { tagHeight, TagShape } from '@/components/tag-shape';

import type { TagPlace } from './pull-tag';

const FLIGHT_MS = 640;
/** The share of the flight that's the hop up, before it drops. */
const HOP = 0.3;
const HOP_BY = { x: -20, y: -46, lean: -26, scale: 1.08 };
const LANDED = { lean: -200, scale: 0.16 };
const flight = Easing.bezier(0.2, 0.8, 0.4, 1);
const drop = Easing.bezierFn(0.5, 0, 0.9, 0.6);

/** A tag that has come off its string: up a little, then down into the Saved tab, whose bar covers its end. */
export function FlyingTag({ size, from, onLanded }: { size: string | null; from: TagPlace; onLanded: () => void }) {
  const window = useWindowDimensions();
  const width = useTagWidth('feed');
  const height = tagHeight(width);
  const gone = useSharedValue(0);
  useEffect(() => {
    gone.set(
      withTiming(1, { duration: FLIGHT_MS, easing: flight }, (finished) => {
        if (finished) scheduleOnRN(onLanded);
      }),
    );
    // One flight each: a new tag is a new component.
  }, []);

  // The Saved tab, from where it set off.
  const to = { x: 0.6 * window.width - from.x, y: window.height - 40 - from.y };
  const flying = useAnimatedStyle(() => {
    const t = gone.get();
    const hop = Math.min(1, t / HOP);
    const down = drop(Math.max(0, (t - HOP) / (1 - HOP)));
    const between = (start: number, top: number, end: number) => start + (top - start) * hop + (end - top) * down;
    return {
      transform: [
        { translateX: between(0, HOP_BY.x, to.x) },
        { translateY: between(0, HOP_BY.y, to.y) },
        { rotate: `${from.lean + between(0, HOP_BY.lean, LANDED.lean)}deg` },
        { scale: between(1, HOP_BY.scale, LANDED.scale) },
      ],
    };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View testID="flying-tag" style={[styles.tag, { left: from.x - width / 2, top: from.y - height / 2 }, flying]}>
        {size === null ? <TagShape width={width} back /> : <HangTag scale="feed" size={size} />}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ tag: { position: 'absolute' } });
