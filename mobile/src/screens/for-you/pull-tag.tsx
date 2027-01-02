import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { HangTag, useTagWidth } from '@/components/hang-tag';
import { TAG_HOLE, tagHeight, TagShape } from '@/components/tag-shape';
import { colors } from '@/theme';

import { isStill, pulled, REST, swing, TORN, type Swing } from './pull';

export interface PullTagProps {
  ref?: Ref<PullTagHandle>;
  /** Null when we can't size it yet: its back. */
  size: string | null;
  /** Only the torn string hangs there. */
  saved: boolean;
  /** The slide on show, with For you on screen and the app open: nothing moves otherwise. */
  active: boolean;
  onSnap: (from: TagPlace) => void;
}

/** The tag's middle, in the window, and its lean. */
export interface TagPlace {
  x: number;
  y: number;
  lean: number;
}

export interface PullTagHandle {
  /** Push it gently: what's behind it moved by `dx` (pt). */
  nudge(dx: number): void;
  place(): TagPlace;
}

/** From the photo's right edge to the string. */
const FROM_RIGHT = 66;
/** The string is drawn this long, then scaled. */
const DRAWN = 100;
/** Kept between a resting tag and the plate. */
const CLEAR = 8;
/** Degrees a second for each pt of movement behind it, and the most it ever takes. */
const PUSH = 1.7;
const MOST_SPEED = 400;

/** The string rolled up, with a small swing in it. */
const UNROLL: Swing = { lean: 14, speed: -115, length: 0, pull: 300 };
/** What a snap adds to the string that's left. */
const RECOIL = { speed: 286, pull: -500 };

const hanging = (length: number): Swing => ({ lean: 0, speed: 0, length, pull: 0 });

/**
 * The hang tag on its red string, from the top of the photo. It comes down when its piece does, swings when
 * something pushes it, and saves the piece when it's pulled until the string snaps. Under Reduce Motion it
 * follows her finger and nothing else. The heart is the plain way to save: VoiceOver only reads the tag.
 */
export function PullTag({ ref, size, saved, active, onSnap }: PullTagProps) {
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const width = useTagWidth('feed');
  const height = tagHeight(width);
  const middle = (0.5 - TAG_HOLE) * height;
  // The string starts at the photo's top edge, and is this much longer, to hang below the status bar; less over a
  // short photo (large text), so the tag stays off the plate.
  const [room, setRoom] = useState(Infinity);
  const extra = Math.min(insets.top, room - CLEAR - REST - (1 - TAG_HOLE) * height);
  const fixedX = window.width - FROM_RIGHT;
  const to = saved ? TORN : REST;

  const hung = useSharedValue<Swing>(hanging(saved ? TORN : reduceMotion ? REST : 0));
  const held = useSharedValue(false);
  const grip = useSharedValue(0);

  const sleep = () => frames.setActive(false);
  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (held.get()) {
      scheduleOnRN(sleep);
      return;
    }
    const next = swing(hung.get(), to, (timeSincePreviousFrame ?? 0) / 1000);
    if (isStill(next, to)) {
      hung.set({ lean: 0, speed: 0, length: to, pull: 0 });
      scheduleOnRN(sleep);
    } else hung.set(next);
  }, false);

  const down = useRef(false);
  const wasSaved = useRef(saved);
  useEffect(() => {
    const turned = wasSaved.current !== saved;
    wasSaved.current = saved;
    if (!active || reduceMotion) {
      frames.setActive(false);
      if (reduceMotion || turned) hung.set(hanging(to));
      if (turned) down.current = true;
      return;
    }
    if (turned && saved) {
      const now = hung.get();
      hung.set({ ...now, speed: now.speed + RECOIL.speed, pull: RECOIL.pull });
    } else if (!saved && (turned || !down.current)) hung.set(UNROLL);
    down.current = true;
    frames.setActive(true);
  }, [active, saved, reduceMotion, to, frames, hung]);

  function place(): TagPlace {
    const { lean, length } = hung.get();
    const out = extra + length + middle;
    const angle = (lean * Math.PI) / 180;
    return { x: fixedX - Math.sin(angle) * out, y: Math.cos(angle) * out, lean };
  }
  useImperativeHandle(ref, () => ({
    nudge(dx) {
      if (!active || reduceMotion || held.get()) return;
      const now = hung.get();
      hung.set({ ...now, speed: Math.max(-MOST_SPEED, Math.min(MOST_SPEED, now.speed + dx * PUSH)) });
      frames.setActive(true);
    },
    place,
  }));

  const snap = () => onSnap(place());
  function letGo() {
    if (reduceMotion) hung.set(hanging(to));
    else if (active) frames.setActive(true);
  }
  const pan = Gesture.Pan()
    .withTestId('tag-pan')
    .enabled(active && !saved)
    // At once, so the list never scrolls from here.
    .minDistance(0)
    .onStart((e) => {
      held.set(true);
      grip.set(Math.hypot(e.absoluteX - fixedX, e.absoluteY) - hung.get().length);
    })
    .onUpdate((e) => {
      if (!held.get()) return;
      const { length, lean, snaps } = pulled(e.absoluteX - fixedX, e.absoluteY, grip.get());
      hung.set({ lean, speed: 0, length, pull: 0 });
      if (!snaps) return;
      held.set(false);
      scheduleOnRN(snap);
    })
    .onFinalize(() => {
      if (!held.get()) return;
      held.set(false);
      scheduleOnRN(letGo);
    });

  const leaning = useAnimatedStyle(() => ({ transform: [{ rotate: `${hung.get().lean}deg` }] }));
  const atEnd = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(0, extra + hung.get().length) }] }));
  const stretched = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0, extra + hung.get().length) / DRAWN }] }));

  return (
    <View testID="tag-room" style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
      <Animated.View testID="tag-swing" style={[styles.swing, { width, right: FROM_RIGHT - width / 2 }, leaning]} pointerEvents="box-none">
        {!saved && (
          <GestureDetector gesture={pan}>
            <Animated.View style={[{ marginTop: -TAG_HOLE * height }, atEnd]}>
              {size === null ? (
                // The plate asks for her size in words.
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <TagShape width={width} back />
                </View>
              ) : (
                <HangTag scale="feed" size={size} />
              )}
            </Animated.View>
          </GestureDetector>
        )}
        {/* Through the hole, so it's drawn over the tag. */}
        <Animated.View testID="tag-string" style={[styles.string, { left: width / 2 - 1 }, stretched]} pointerEvents="none" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  swing: { position: 'absolute', top: 0, bottom: 0, transformOrigin: '50% 0%' },
  string: { position: 'absolute', top: 0, width: 2, height: DRAWN, backgroundColor: colors.string, transformOrigin: '50% 0%' },
});
