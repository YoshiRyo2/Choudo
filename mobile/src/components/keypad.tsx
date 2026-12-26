import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type KeyboardEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useHold, type WhenUp } from '@/hooks/typing';
import { colors, fonts } from '@/theme';

/** What the bar over the number pad does for the field she's in. */
export interface KeypadStep {
  /** The next field, by its name: "Next: waist". */
  next?: { name: string; go: () => void };
  /** Before the pad goes. */
  done: () => void;
}

interface Keypad {
  /** She's in a number field. */
  show: (step: KeypadStep) => void;
  /** She left it: the bar goes, unless another field has it by now. */
  hide: (step: KeypadStep) => void;
  /** Runs something once no finger is down on the screen (`useHold`). */
  whenUp: WhenUp;
}

const KeypadContext = createContext<Keypad>({ show: () => {}, hide: () => {}, whenUp: (run) => run() });
export const useKeypad = () => use(KeypadContext);

const BAR = 44;
/** Clear of the bar, so what she types isn't against it. */
const CLEAR = 16;
/** The keyboard's own curve. */
const PAD_CURVE = Easing.bezier(0.38, 0.7, 0.125, 1);
/** Going to the next field, one is left just before (or after) the other is entered. */
const HANDOVER_MS = 50;

/**
 * Around a screen with numbers to type. The number pad has no return key, so a thin bar rides on top of it:
 * Next and Done. A field in `scroll` that the bar would cover is scrolled clear of it.
 */
export function KeypadHost({ children, scroll }: { children: ReactNode; scroll?: RefObject<ScrollViewInstance | null> }) {
  const { touch, whenUp } = useHold();
  const [step, setStep] = useState<KeypadStep | null>(null);
  const [pad, setPad] = useState<'down' | 'up' | 'closing'>('down');
  const reduceMotion = useReducedMotion();
  const { height } = useWindowDimensions();

  const host = useRef<ViewInstance>(null);
  /** The host's bottom edge and the pad's top one, in the window: a sheet's bottom moves with the pad. */
  const bottom = useRef(height);
  const padTop = useRef<number | null>(null);
  const lift = useSharedValue(BAR);
  const riding = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));

  function reveal() {
    const view = scroll?.current;
    if (!view || padTop.current === null) return;
    const top = padTop.current - BAR - CLEAR;
    TextInput.State?.currentlyFocusedInput()?.measureInWindow((_x, y, _width, h) => {
      const covered = y + h - top;
      if (covered <= 0) return;
      view.getNativeScrollRef()?.measureInWindow((_left, frame) =>
        view.getInnerViewRef()?.measureInWindow((_innerLeft, content) => view.scrollTo({ y: frame - content + covered, animated: !reduceMotion })),
      );
    });
  }

  useEffect(() => {
    let closed: ReturnType<typeof setTimeout> | undefined;
    const ride = (to: number, duration: number) => {
      lift.value = withTiming(to, { duration, easing: PAD_CURVE });
    };
    const rise = ({ duration, endCoordinates: { screenY, height: padHeight } }: KeyboardEvent) => {
      // It says so too as it goes away.
      if (padHeight === 0 || screenY >= bottom.current) return;
      clearTimeout(closed);
      padTop.current = screenY;
      setPad('up');
      ride(screenY - bottom.current, duration);
      host.current?.measureInWindow((_x, y, _width, h) => {
        if (y + h === bottom.current || padTop.current === null) return;
        bottom.current = y + h;
        ride(padTop.current - bottom.current, duration);
      });
    };
    const fall = ({ duration }: KeyboardEvent) => {
      padTop.current = null;
      setPad('closing');
      ride(BAR, duration);
      clearTimeout(closed);
      closed = setTimeout(() => setPad('down'), duration);
    };
    const heard = [
      Keyboard.addListener('keyboardWillShow', rise),
      Keyboard.addListener('keyboardWillChangeFrame', rise),
      Keyboard.addListener('keyboardDidShow', () => latest.current()),
      Keyboard.addListener('keyboardWillHide', fall),
    ];
    return () => {
      clearTimeout(closed);
      heard.forEach((h) => h.remove());
    };
  }, [lift]);

  const latest = useRef(reveal);
  latest.current = reveal;
  const keypad = useMemo<Keypad>(
    () => ({
      show(next) {
        setStep(next);
        latest.current();
      },
      // The pad goes just after the field is left: until it's down the bar rides along.
      hide: (old) => void setTimeout(() => setStep((s) => (s === old ? null : s)), padTop.current === null ? 0 : HANDOVER_MS),
      whenUp,
    }),
    [whenUp],
  );

  // Closing, the field is already left: what the bar said stays on it till it's gone.
  const last = useRef<KeypadStep | null>(null);
  if (step) last.current = step;
  const shown = pad === 'closing' ? last.current : pad === 'up' ? step : null;

  return (
    <KeypadContext value={keypad}>
      <View
        ref={host}
        style={styles.host}
        onLayout={() => host.current?.measureInWindow((_x, y, _width, h) => void (padTop.current ?? (bottom.current = y + h)))}
        {...touch}>
        {children}
        {shown && (
          <Animated.View
            style={[styles.bar, riding]}
            pointerEvents={pad === 'up' ? 'auto' : 'none'}
            accessibilityElementsHidden={pad !== 'up'}
            importantForAccessibility={pad === 'up' ? 'auto' : 'no-hide-descendants'}>
            {shown.next ? (
              <Pressable accessibilityRole="button" onPress={shown.next.go} style={styles.button}>
                <Text style={styles.next}>Next: {shown.next.name}</Text>
              </Pressable>
            ) : (
              <View />
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                shown.done();
                Keyboard.dismiss();
              }}
              style={styles.button}>
              <Text style={styles.done}>Done</Text>
            </Pressable>
          </Animated.View>
        )}
      </View>
    </KeypadContext>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: BAR,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  button: { minWidth: 44, minHeight: BAR, justifyContent: 'center' },
  next: { fontFamily: fonts.textSemiBold, fontSize: 16, lineHeight: 22, color: colors.muted },
  done: { fontFamily: fonts.textBold, fontSize: 16, lineHeight: 22, color: colors.ink },
});
