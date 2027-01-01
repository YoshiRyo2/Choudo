import * as Haptics from 'expo-haptics';
import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import type { RailTag } from '@choudo/core/ui-logic/screens/myShops';

import { HangTag, useTagWidth } from '@/components/hang-tag';
import { EmptyTag, TAG_HOLE, tagHeight, TagShape } from '@/components/tag-shape';
import { colors, fonts } from '@/theme';

import { dropTimes, LAST_APART } from './rail-motion';

/** From the rail to the top of a tag. */
const STRING = 20;
/** Around a tag: three fit across a phone, and a fourth peeks in. */
const GAP = 7;

/** The drop: from above the rail, past its place by a little, and back. */
const FALL = 220;
const DROP_MS = 750;
const TURN_MS = 650;
const NAME_MS = 200;
/** A size that changes: once round, the new one on it by the time it faces her again. */
const CHANGE_MS = 500;
/** Runs a little past where it's going, then comes back: the drop needs no second step to overshoot. */
const DROP = Easing.bezier(0.3, 1.5, 0.5, 1);
const TURN = Easing.bezier(0.5, 0, 0.2, 1);
/** The most a tag swings as the rail is scrolled, and how far for each point scrolled in a frame. */
const SWAY = 9;
const SWAY_PER_PT = 0.5;

export interface RailHandle {
  /** She has left the page: the tags still coming down land without a tap of the phone. */
  hush(): void;
}

interface RailProps {
  ref?: Ref<RailHandle>;
  tags: readonly RailTag[];
  /** The kind on show: another one's sizes are simply there. */
  kind: PieceKind;
  /** Each new value plays the drop; 0 never does. */
  drop: number;
  onShop: (shop: BrandKey) => void;
  onAdd: () => void;
}

/** Her shops on a rail: a hang tag each, with her size there, then the way to add one. */
export function Rail({ ref, tags, kind, drop, onShop, onAdd }: RailProps) {
  const reduceMotion = useReducedMotion();
  const width = useTagWidth('rail');
  const slot = { width: width + GAP };

  // The last drop played, so a shop added later doesn't come down by itself. Set after the tags have read it.
  const played = useRef(0);
  const taps = useRef<ReturnType<typeof setTimeout>[]>([]);
  const hush = () => taps.current.forEach(clearTimeout);
  useImperativeHandle(ref, () => ({ hush }));
  useLayoutEffect(() => {
    if (drop <= played.current) return;
    played.current = drop;
    if (reduceMotion) return;
    taps.current = tags
      .slice(0, LAST_APART + 1)
      .map((_, i) => setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), dropTimes(i).lands));
    return hush;
  }, [drop]);

  const sway = useSharedValue(0);
  const lastX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: ({ contentOffset: { x } }) => {
      const moved = x - lastX.value;
      lastX.value = x;
      if (reduceMotion) return;
      // Hung from the top, a tag trails behind the scroll. With no more scrolling it swings back.
      const lean = Math.max(-SWAY, Math.min(SWAY, -moved * SWAY_PER_PT));
      sway.value = withSequence(withTiming(lean, { duration: 60 }), withSpring(0, { duration: 700, dampingRatio: 0.35 }));
    },
  });

  return (
    <View style={styles.rail}>
      <View style={styles.line} />
      <Animated.ScrollView
        testID="rail"
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.tags, tags.length <= 2 && styles.few]}>
        {tags.map((tag, index) => (
          <Pressable
            key={tag.shop}
            accessibilityRole="button"
            accessibilityLabel={tag.says}
            onPress={() => onShop(tag.shop)}
            style={({ pressed }) => [styles.slot, slot, pressed && styles.pressed]}>
            <Hanging tag={tag} kind={kind} index={index} width={width} drop={drop} played={played} sway={sway} />
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Add a shop" onPress={onAdd} style={({ pressed }) => [styles.slot, slot, pressed && styles.pressed]}>
          <View style={styles.empty}>
            <EmptyTag width={width} />
          </View>
          <Text style={[styles.name, styles.add]}>Add a shop</Text>
        </Pressable>
      </Animated.ScrollView>
    </View>
  );
}

interface HangingProps {
  tag: RailTag;
  kind: PieceKind;
  index: number;
  width: number;
  drop: number;
  played: RefObject<number>;
  sway: SharedValue<number>;
}

/** Which way a tag faces at rest, in degrees: its back until there's something to go on. */
const facing = ({ note }: RailTag) => (note === null ? 180 : 0);

/** One tag on its string, and the shop's name under it. What it says is on the button around it, never the back. */
function Hanging({ tag, kind, index, width, drop, played, sway }: HangingProps) {
  const reduceMotion = useReducedMotion();
  const tilt = (index - 1) * 8;
  const drops = () => drop > played.current && !reduceMotion;
  // Above the rail from its first frame when it's about to come down.
  const [first] = useState(drops);
  const y = useSharedValue(first ? -FALL : 0);
  const lean = useSharedValue(first ? tilt : 0);
  const turn = useSharedValue(first ? 180 : facing(tag));
  const name = useSharedValue(first ? 0 : 1);
  /** What's written on the front, which follows `tag` once it's out of sight. */
  const [front, setFront] = useState(tag);
  // Both sides are drawn only while it moves.
  const [moving, setMoving] = useState(first);
  const falling = useRef(false);

  useLayoutEffect(() => {
    if (!drops()) return;
    const at = dropTimes(index);
    const settle = DROP_MS - (at.lands - at.start);
    y.value = -FALL;
    lean.value = tilt;
    turn.value = 180;
    name.value = 0;
    // Down past its place and back, leaning the other way as it gets there, then straight.
    const fall = { duration: at.lands - at.start, easing: DROP };
    y.value = withDelay(at.start, withTiming(0, fall));
    lean.value = withDelay(at.start, withSequence(withTiming((-tilt * 3) / 8, fall), withTiming(0, { duration: settle, easing: DROP })));
    turn.value = withDelay(at.turn, withTiming(facing(tag), { duration: TURN_MS, easing: TURN }));
    name.value = withDelay(at.name, withTiming(1, { duration: NAME_MS, easing: Easing.linear }));
    falling.current = true;
    setMoving(true);
    const down = setTimeout(() => {
      falling.current = false;
      setMoving(false);
    }, at.end);
    return () => clearTimeout(down);
  }, [drop]);

  const before = useRef({ tag, kind });
  useLayoutEffect(() => {
    const was = before.current;
    before.current = { tag, kind };
    if (was.tag === tag) return;
    const turns = was.kind === kind && was.tag.size !== tag.size && !falling.current && !reduceMotion;
    if (!turns) {
      setFront(tag);
      if (facing(was.tag) !== facing(tag) || !falling.current) turn.value = facing(tag);
      if (!falling.current) setMoving(false);
      return;
    }
    const from = facing(was.tag);
    const round = facing(tag) === from ? 360 : 180;
    turn.value = from;
    turn.value = withTiming(from + round, { duration: CHANGE_MS, easing: Easing.inOut(Easing.quad) });
    setMoving(true);
    const half = setTimeout(() => setFront(tag), CHANGE_MS / 2);
    const done = setTimeout(() => {
      // Dropped again meanwhile: the drop ends it.
      if (!falling.current) setMoving(false);
    }, CHANGE_MS);
    return () => {
      clearTimeout(half);
      clearTimeout(done);
    };
    // Every render makes new tags: only what's written on it counts.
  }, [tag.size, tag.note, kind]);

  const hang = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { rotate: `${lean.value + sway.value}deg` }] }));
  const frontSide = useAnimatedStyle(() => ({ transform: [{ perspective: 800 }, { rotateY: `${turn.value}deg` }] }));
  const backSide = useAnimatedStyle(() => ({ transform: [{ perspective: 800 }, { rotateY: `${turn.value - 180}deg` }] }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: name.value }));

  return (
    <>
      <Animated.View style={[styles.hang, hang]}>
        <View style={{ width, height: tagHeight(width) }}>
          {front.note !== null && (
            <Animated.View style={[styles.side, frontSide]}>
              {/* A shop that stops before her size: a dash. */}
              <HangTag scale="rail" size={front.size ?? '–'} note={front.note} />
            </Animated.View>
          )}
          {(moving || tag.note === null) && (
            <Animated.View style={[styles.side, backSide]}>
              <TagShape width={width} back />
            </Animated.View>
          )}
        </View>
        {/* Through the hole, so it's drawn over the tag; and up past the rail, for when it swings down past its place. */}
        <View style={[styles.string, { height: 2 * STRING + TAG_HOLE * tagHeight(width) }]} />
      </Animated.View>
      <Animated.View style={nameStyle}>
        <Text style={styles.name}>{tag.name}</Text>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  // Out to the edges of the screen, past the page's own padding.
  rail: { marginHorizontal: -24 },
  line: { height: 2, backgroundColor: colors.muted },
  tags: { paddingHorizontal: 16 },
  few: { flexGrow: 1, justifyContent: 'center' },
  slot: { alignItems: 'center' },
  pressed: { opacity: 0.7 },
  // It swings from the rail.
  hang: { paddingTop: STRING, alignItems: 'center', transformOrigin: '50% 0%' },
  side: { position: 'absolute', top: 0, left: 0, backfaceVisibility: 'hidden' },
  string: { position: 'absolute', top: -STRING, width: 2, backgroundColor: colors.string },
  empty: { paddingTop: STRING },
  name: { marginTop: 8, paddingHorizontal: 4, textAlign: 'center', fontFamily: fonts.textBold, fontSize: 14, lineHeight: 19, color: colors.ink },
  add: { color: colors.muted },
});
