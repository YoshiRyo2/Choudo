/** When what she types in a field counts: the rules every screen with a number to type shares. */
import { useEffect, useRef, useState } from 'react';

/** A number counts once she stops typing for this long. */
const PAUSE_MS = 700;

/** What can be in a number: a slip shows as nothing typed. */
export const numberText = (typed: string): string => typed.replace(/[^\d.,]/g, '');

/** Takes her out of the field she's in, if any, as if she had gone elsewhere: what's typed there counts at once. */
export function leaveField(): void {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
}

/** Runs something, and tells it what the press was on; null when there was none, or it can't be known. */
export type AfterPress = (run: (on: EventTarget | null) => void) => void;

/** After the finger is up, a tap's mouse events come within this; a press without them (a long one) is over then. */
const TAP_MS = 500;

/**
 * Runs something once the press under way is over, or at once without one: nothing may move or go from under her finger.
 * By touch the press starts with the finger down, but its mouse events, and so its click, only come once it's up.
 */
export function useAfterPress(): AfterPress {
  /** What waits for the press to end; null when nothing is pressed. */
  const waiting = useRef<Parameters<AfterPress>[0][] | null>(null);
  useEffect(() => {
    let noClick: ReturnType<typeof setTimeout> | undefined;
    const down = () => {
      clearTimeout(noClick);
      waiting.current ??= [];
    };
    const up = (e?: Event) => {
      clearTimeout(noClick);
      const runs = waiting.current ?? [];
      waiting.current = null;
      runs.forEach((run) => run(e?.target ?? null));
    };
    const fingerUp = () => {
      clearTimeout(noClick);
      noClick = setTimeout(() => up(), TAP_MS);
    };
    // A drag, a context menu or a scroll can end a press without a mouseup.
    const starts = ['pointerdown', 'mousedown'] as const;
    const ends = ['mouseup', 'dragend', 'contextmenu', 'pointercancel'] as const;
    starts.forEach((start) => document.addEventListener(start, down, true));
    document.addEventListener('pointerup', fingerUp, true);
    ends.forEach((end) => document.addEventListener(end, up, true));
    return () => {
      clearTimeout(noClick);
      starts.forEach((start) => document.removeEventListener(start, down, true));
      document.removeEventListener('pointerup', fingerUp, true);
      ends.forEach((end) => document.removeEventListener(end, up, true));
    };
  }, []);
  const [afterPress] = useState((): AfterPress => (run) => (waiting.current ? void waiting.current.push(run) : run(null)));
  return afterPress;
}

/** Runs `run`, as it is by then, once nothing has been typed for a while and no press is under way. */
export function usePause(run: (on: EventTarget | null) => void, afterPress: AfterPress) {
  const latest = useRef(run);
  latest.current = run;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);
  return {
    /** Something was typed. */
    restart() {
      cancel();
      timer.current = setTimeout(() => afterPress((on) => latest.current(on)), PAUSE_MS);
    },
    cancel,
  };
}
