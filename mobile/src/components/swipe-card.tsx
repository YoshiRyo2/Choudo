import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { DISTANCE_SHARE, MAX_TILT, swipeOutcome, type SwipeOutcome } from '@choudo/core/ui-logic/components/SwipeCard/swipe';

import { colors, fonts, radius } from '@/theme';

export interface SwipeCardProps {
  /** What VoiceOver calls the card: the piece's brand and name. */
  accessibilityLabel: string;
  /** Read after the name: its size, fit line and how far to trust it (the card is one element to VoiceOver). */
  accessibilityValue: string;
  /** Set while the card flies off after a decision. */
  leaving: SwipeOutcome;
  /** Only the top card can be dragged. */
  interactive: boolean;
  onDecide: (outcome: 'like' | 'pass') => void;
  onOpen: () => void;
  /** What the card shows (For you's deck: the photo, its tag and the words). */
  children: ReactNode;
}

/** Movement under this (pt) is a tap, not a drag (the web's TAP_SLOP). */
const TAP_SLOP = 6;
/** How long a still press may last and still count as a tap: "any length". */
const TAP_HOLD_MS = 60_000;
/** SwipeCard.css: snap back and fly off both take 220 ms. */
const MOVE_MS = 220;
/** CSS's `ease` and `ease-in`, as SwipeCard.css uses them. */
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
/** Until the card is laid out (the web's fallback width). */
const FALLBACK_WIDTH = 320;

/** Like or pass from where a drag ended: Gesture Handler's velocity is px/s, swipe.ts wants px/ms. */
export function decideDrag(dx: number, velocityXPerSecond: number, width: number): SwipeOutcome {
  return swipeOutcome(dx, velocityXPerSecond / 1000, width);
}

/**
 * swipe.ts's `tilt`, as a worklet so the lean is worked out on the UI thread each frame
 * (core isn't compiled for worklets). A test keeps the two equal.
 */
export function leanFor(dx: number, width: number): number {
  'worklet';
  if (width <= 0) return 0;
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, (dx / width) * MAX_TILT));
}

const ACTIONS = [
  { name: 'like', label: 'Save' },
  { name: 'pass', label: 'Pass' },
  { name: 'details', label: 'Open' },
];

/**
 * One piece, dragged: right saves, left passes, a tap opens it. It leans up to ±14° as it goes and flies
 * off after a decision; under Reduce Motion it stays put and the deck simply swaps it.
 */
export function SwipeCard({ accessibilityLabel, accessibilityValue, leaving, interactive, onDecide, onOpen, children }: SwipeCardProps) {
  const reduceMotion = useReducedMotion();
  const dx = useSharedValue(0);
  const width = useSharedValue(FALLBACK_WIDTH);
  const dragging = useSharedValue(false);
  const gone = useSharedValue(0); // −1 / 1 while flying off
  const lean = useSharedValue(0); // the lean while flying off, eased to ±14° with the slide
  const still = useSharedValue(reduceMotion); // Reduce Motion: the drag decides, the card doesn't move
  const enabled = interactive && !leaving;
  useEffect(() => still.set(reduceMotion), [reduceMotion, still]);

  // Fly off to ±1.4 widths with a ±14° lean (SwipeCard.css .is-leaving). Under Reduce Motion
  // the deck replaces the card at once, so there's nothing to animate.
  useEffect(() => {
    if (!leaving) {
      // Back in play (a rebuilt feed can keep this card): undo a fly-off cut short.
      gone.set(0);
      dx.set(0);
      return;
    }
    if (reduceMotion) return;
    const side = leaving === 'like' ? 1 : -1;
    const move = { duration: MOVE_MS, easing: EASE_IN };
    lean.set(leanFor(dx.get(), width.get()));
    gone.set(side);
    dx.set(withTiming(side * width.get() * 1.4, move));
    lean.set(withTiming(side * 14, move));
  }, [leaving, reduceMotion, dx, gone, lean, width]);

  function snapBack() {
    dx.set(reduceMotion ? 0 : withTiming(0, { duration: MOVE_MS, easing: EASE }));
  }

  function endDrag(moved: number, velocityX: number) {
    const outcome = decideDrag(moved, velocityX, width.get());
    if (outcome) onDecide(outcome);
    else snapBack();
  }

  const pan = Gesture.Pan()
    .withTestId('swipe-pan')
    .enabled(enabled)
    .activeOffsetX([-TAP_SLOP, TAP_SLOP])
    .onStart(() => {
      dragging.set(true);
    })
    .onUpdate((e) => {
      dx.set(e.translationX);
    })
    .onEnd((e, success) => {
      // Cancelled by the system (a call, Control Centre): snap back, as the web's pointercancel.
      if (success) scheduleOnRN(endDrag, e.translationX, e.velocityX);
      else scheduleOnRN(snapBack);
    })
    .onFinalize(() => {
      dragging.set(false);
    });
  const tap = Gesture.Tap()
    .withTestId('swipe-tap')
    .enabled(enabled)
    .maxDistance(TAP_SLOP)
    // A still press of any length opens it, as the web (Gesture Handler gives up after 500 ms).
    .maxDuration(TAP_HOLD_MS)
    .onEnd((_e, success) => {
      if (success) scheduleOnRN(onOpen);
    });

  // A tick as a drag crosses the decide distance, and again if it crosses back.
  useAnimatedReaction(
    () => Math.abs(dx.get()) >= width.get() * DISTANCE_SHARE,
    (far, wasFar) => {
      if (wasFar !== null && far !== wasFar && dragging.get()) scheduleOnRN(Haptics.selectionAsync);
    },
  );

  const cardStyle = useAnimatedStyle(() => {
    if (still.get()) return { transform: [{ translateX: 0 }, { rotate: '0deg' }] };
    const angle = gone.get() !== 0 ? lean.get() : leanFor(dx.get(), width.get());
    return { transform: [{ translateX: dx.get() }, { rotate: `${angle}deg` }] };
  });
  // How sure the drag looks so far, 0..1, for the Like / Pass stamps.
  const intent = () => {
    'worklet';
    return gone.get() !== 0 ? 1 : Math.min(1, Math.abs(dx.get()) / (width.get() * DISTANCE_SHARE));
  };
  const likeStyle = useAnimatedStyle(() => ({ opacity: dx.get() > 0 ? intent() : 0 }));
  const passStyle = useAnimatedStyle(() => ({ opacity: dx.get() < 0 ? intent() : 0 }));

  function onAccessibilityAction(e: AccessibilityActionEvent) {
    if (!enabled) return;
    const action = e.nativeEvent.actionName;
    if (action === 'like' || action === 'pass') onDecide(action);
    else if (action === 'details') onOpen();
  }

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <Animated.View
        style={[styles.card, cardStyle]}
        onLayout={(e) => width.set(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={accessibilityLabel}
        // An accessible view's label hides its text from VoiceOver: the rest follows the name.
        accessibilityValue={{ text: accessibilityValue }}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={onAccessibilityAction}>
        {children}
        <Animated.View style={[styles.stamp, styles.like, likeStyle]} pointerEvents="none">
          <Text style={[styles.stampText, { color: colors.ink }]}>Save</Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, styles.pass, passStyle]} pointerEvents="none">
          <Text style={[styles.stampText, { color: colors.muted }]}>Pass</Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** The card waiting underneath, offset 8 pt (no lean): its own content, out of VoiceOver's way. */
export function NextCard({ children }: { children: ReactNode }) {
  return (
    <View style={[styles.card, styles.next]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // No box and no shadow: the ground colour and a line hairline, as the website's photos.
  card: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
    borderRadius: radius.s,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  next: { transform: [{ translateY: 8 }] },
  stamp: {
    position: 'absolute',
    top: 18,
    paddingVertical: 2,
    paddingHorizontal: 12,
    borderWidth: 3,
    borderRadius: radius.s,
    backgroundColor: colors.surface,
  },
  like: { left: 16, borderColor: colors.ink, transform: [{ rotate: '-12deg' }] },
  pass: { right: 16, borderColor: colors.muted, transform: [{ rotate: '12deg' }] },
  stampText: { fontFamily: fonts.textBold, fontSize: 22, lineHeight: 28, textTransform: 'uppercase', letterSpacing: 1.3 },
});
