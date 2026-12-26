/** When what she types in a field counts: the rules every screen with a number to type shares (the website's typing.ts). */
import { useEffect, useRef, useState } from 'react';
import type { ViewProps } from 'react-native';

/** A number counts once she stops typing for this long. */
export const PAUSE_MS = 700;

/** What can be in a number: a slip shows as nothing typed. */
export const numberText = (typed: string): string => typed.replace(/[^\d.,]/g, '');

/** Runs something once no finger is down. */
export type WhenUp = (run: () => void) => void;

/**
 * Runs something once the press under way is over, or at once without one: nothing may move or go from under her finger.
 * `touch` goes on the screen's outermost view, which hears every touch in it.
 */
export function useHold(): { touch: Pick<ViewProps, 'onTouchStart' | 'onTouchEnd' | 'onTouchCancel'>; whenUp: WhenUp } {
  /** What waits for the finger to go up; null when none is down. */
  const waiting = useRef<(() => void)[] | null>(null);
  const [hold] = useState(() => {
    // A button's own press comes with the finger going up: what waits comes after it.
    const up = () =>
      void setTimeout(() => {
        const runs = waiting.current ?? [];
        waiting.current = null;
        runs.forEach((run) => run());
      });
    return {
      touch: { onTouchStart: () => void (waiting.current ??= []), onTouchEnd: up, onTouchCancel: up },
      whenUp: (run: () => void) => (waiting.current ? void waiting.current.push(run) : run()),
    };
  });
  return hold;
}

/** Runs `run`, as it is by then, once nothing has been typed for a while and no finger is down. */
export function usePause(run: () => void, whenUp: WhenUp) {
  const latest = useRef(run);
  latest.current = run;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);
  return {
    /** Something was typed. */
    restart() {
      cancel();
      timer.current = setTimeout(() => whenUp(() => latest.current()), PAUSE_MS);
    },
    cancel,
  };
}
