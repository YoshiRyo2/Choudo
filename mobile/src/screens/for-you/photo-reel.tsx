import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityActionEvent, type ViewInstance } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';

import { atWidth } from '@/components/brand-photo';
import { TILE_CROP } from '@/components/wall';
import { colors } from '@/theme';

export interface PhotoReelProps {
  /** The photos, as VoiceOver reads them: the piece's name first. */
  ref?: Ref<ViewInstance>;
  product: BrandProduct;
  /** The slide on show, with For you on screen and the app open. */
  active: boolean;
  /** Load the photos: the slide on show and its neighbours. */
  near: boolean;
  /** Its photo is growing in from the wall: back to the first, at its own size, as the one that grows. */
  arriving?: boolean;
  /** Which one shows, for the plate's marks. */
  onPhoto: (index: number) => void;
  /** Its first photo is on screen, or there is none to wait for. Said again to a new `onShown`. */
  onShown: () => void;
  onDoubleTap: () => void;
  /** Sideways movement while she drags, in pt: the tag swings with it. */
  onNudge: (dx: number) => void;
  /** The tag, drawn over the photos. */
  children?: ReactNode;
}

/** How long a photo shows (ms): the one she arrives at a little longer. */
const FIRST_MS = 2100;
const NEXT_MS = 1500;
const ROUNDS = 2;
/** The slow push-in, over FIRST_MS. */
const GROWN = 1.055;
/** A drag this far (pt) is a photo. */
const DRAG = 34;
/** Two taps this close (ms) are a double tap. */
const DOUBLE_MS = 300;
const PHOTO_WIDTH = 900;

/** `picked`: a photo she went to by hand. */
type Mode = 'cutting' | 'paused' | 'picked' | 'resting';
type Loading = Record<number, 'loaded' | 'failed'>;

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

/**
 * A brand's photos, filling the frame as they are (cropped, never warped): they cut in turn, twice round, then
 * rest. Drag sideways for another, tap to pause, tap twice to save. A photo that hasn't loaded is never cut to.
 */
export function PhotoReel({ ref, product, active, near, arriving = false, onPhoto, onShown, onDoubleTap, onNudge, children }: PhotoReelProps) {
  const reduceMotion = useReducedMotion();
  const count = product.photos.length;
  const [at, setAt] = useState(0);
  const [mode, setMode] = useState<Mode>('cutting');
  // How many photos on from where these rounds began.
  const [gone, setGone] = useState(0);
  const [loading, setLoading] = useState<Loading>({});

  const begin = () => {
    setMode('cutting');
    setGone(0);
  };
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (active) {
      // Not over a photo she stopped at herself.
      if (mode !== 'paused' && mode !== 'picked') begin();
      // She may be back online.
      setLoading(Object.fromEntries(Object.entries(loading).filter(([, state]) => state === 'loaded')));
    }
  }
  const [wasArriving, setWasArriving] = useState(arriving);
  if (wasArriving !== arriving) {
    setWasArriving(arriving);
    if (arriving) {
      // Already on photo 1, it stays, loaded or not.
      if (at !== 0) setAt(Math.max(0, product.photos.findIndex((_, i) => loading[i] === 'loaded')));
      begin();
    }
  }
  if (!near && Object.keys(loading).length > 0) setLoading({});

  /** The next loaded photo that way round, or null when there's no other. */
  const loadedFrom = (from: number, step: 1 | -1): number | null => {
    for (let i = 1; i < count; i++) {
      const index = (from + step * i + count * i) % count;
      if (loading[index] === 'loaded') return index;
    }
    return null;
  };

  const showing = loading[at] === 'loaded';
  const next = loadedFrom(at, 1);
  if (loading[at] === 'failed') {
    // The next takes its place: a loaded one, else one still on its way.
    const waiting = product.photos.findIndex((_, i) => loading[i] === undefined);
    if (next !== null || waiting !== -1) setAt(next ?? waiting);
  }
  // With one photo, or the rest failed, there's nothing to play.
  const plays = !reduceMotion && product.photos.filter((_, i) => loading[i] !== 'failed').length > 1;
  const playing = active && plays && mode === 'cutting';

  // When the photo on show began to: a cut waiting for the next to load is made as soon as it has.
  const since = useRef(0);
  useEffect(() => {
    since.current = Date.now();
  }, [at, showing, playing]);
  useEffect(() => {
    if (!playing || next === null) return;
    const hold = gone === 0 ? FIRST_MS : NEXT_MS;
    const cut = setTimeout(
      () => {
        const on = gone + ((next - at + count) % count);
        setAt(next);
        setGone(on);
        if (on >= ROUNDS * count) setMode('resting');
      },
      Math.max(0, since.current + hold - Date.now()),
    );
    return () => clearTimeout(cut);
  }, [playing, at, showing, next, gone, count]);

  useEffect(() => onPhoto(at), [at]);

  const settled = showing || product.photos.every((_, i) => loading[i] === 'failed');
  useEffect(() => {
    if (settled) onShown();
  }, [settled, onShown]);

  function step(by: 1 | -1) {
    const to = loadedFrom(at, by);
    if (to === null) return;
    setAt(to);
    setMode('picked');
  }

  const tapped = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forgetTap = () => {
    if (tapped.current) clearTimeout(tapped.current);
    tapped.current = null;
  };
  useEffect(() => forgetTap, [active]);
  // The tap that turns out to be one, as things stand by then.
  const single = useRef(() => {});
  single.current = () => {
    if (!plays) return;
    if (mode === 'cutting') setMode('paused');
    else begin();
  };
  function onTap() {
    if (tapped.current) {
      forgetTap();
      onDoubleTap();
      return;
    }
    tapped.current = setTimeout(() => {
      tapped.current = null;
      single.current();
    }, DOUBLE_MS);
  }

  const drag = useRef({ x: 0, done: false });
  const pan = Gesture.Pan()
    .withTestId('reel-pan')
    // On the JS thread: it only tells the tag, and a photo changes at most once a drag.
    .runOnJS(true)
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onBegin(() => {
      drag.current = { x: 0, done: false };
    })
    .onUpdate(({ translationX }) => {
      onNudge(translationX - drag.current.x);
      drag.current.x = translationX;
      if (drag.current.done || Math.abs(translationX) < DRAG) return;
      drag.current.done = true;
      step(translationX < 0 ? 1 : -1);
    });
  const tap = Gesture.Tap()
    .withTestId('reel-tap')
    .runOnJS(true)
    .onEnd((_e, success) => {
      if (success) onTap();
    });

  return (
    <View style={StyleSheet.absoluteFill}>
      <GestureDetector gesture={Gesture.Race(pan, tap)}>
        <View
          ref={ref}
          style={styles.frame}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${BODY_CHARTS[product.chartKey].name} ${product.title}`}
          accessibilityValue={count > 0 ? { text: `photo ${at + 1} of ${count}` } : undefined}
          accessibilityActions={ACTIONS}
          onAccessibilityAction={(e: AccessibilityActionEvent) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
          {near &&
            product.photos.map(
              (src, i) =>
                loading[i] !== 'failed' && (
                  <Photo
                    key={src}
                    index={i}
                    src={src}
                    shown={i === at && showing}
                    growing={playing}
                    reset={arriving}
                    onLoad={() => setLoading((was) => ({ ...was, [i]: 'loaded' }))}
                    onError={() => setLoading((was) => ({ ...was, [i]: 'failed' }))}
                  />
                ),
            )}
        </View>
      </GestureDetector>
      {children}
      {plays && mode === 'paused' && (
        <Pressable accessibilityRole="button" accessibilityLabel="Play" onPress={begin} style={({ pressed }) => [styles.play, pressed && styles.pressed]}>
          <Svg viewBox="0 0 24 24" width={18} height={18} accessible={false}>
            <Path d="M7 4l13 8-13 8z" fill={colors.ink} />
          </Svg>
        </Pressable>
      )}
    </View>
  );
}

interface PhotoProps {
  index: number;
  src: string;
  shown: boolean;
  growing: boolean;
  /** Back to its own size. */
  reset: boolean;
  onLoad: () => void;
  onError: () => void;
}

/** One photo of the stack. Out of sight it goes back to its own size, so a cut never moves the one it leaves. */
function Photo({ index, src, shown, growing, reset, onLoad, onError }: PhotoProps) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!shown || reset) scale.set(1);
    else if (growing) scale.set(withTiming(GROWN, { duration: (FIRST_MS * (GROWN - scale.get())) / (GROWN - 1), easing: Easing.linear }));
    else cancelAnimation(scale);
  }, [shown, growing, reset, scale]);
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View testID={`reel-frame-${index}`} style={[StyleSheet.absoluteFill, { opacity: shown ? 1 : 0 }, grow]}>
      <Image
        testID={`reel-photo-${index}`}
        source={[{ uri: atWidth(src, PHOTO_WIDTH) }]}
        contentFit="cover"
        contentPosition={TILE_CROP}
        style={StyleSheet.absoluteFill}
        onLoad={onLoad}
        onError={onError}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: colors.bg },
  play: {
    position: 'absolute',
    left: 14,
    bottom: 14,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  pressed: { opacity: 0.7 },
});
