import { useEffect, useRef, useState } from 'react';
import { leaveField } from './typing';

/** How many screens are open over the main tabs, on each history entry we add (none on the first). */
type Entry = { choudoDepth: number } | null;
const entryDepth = (): number => (history.state as Entry)?.choudoDepth ?? 0;

/**
 * Where the visitor is, with one browser history entry per opened screen, so the browser's or
 * phone's own Back closes it. The entries never change the page's URL (ui/analytics.ts), and
 * the places are kept in memory: a reload starts again at `first`. Every move first leaves the field
 * she's in, so the next screen reads what she typed.
 */
export function useBackStack<T>(first: T) {
  const [here, setHere] = useState(first);
  /** The place on each entry. Those past `depth` are kept after a Back, for Forward. */
  const places = useRef([first]);
  const depth = useRef(0);
  /** Stepping off an entry from before a reload (StrictMode runs the effect twice). */
  const leaving = useRef(false);

  useEffect(() => {
    const land = () => {
      const to = entryDepth();
      const place = places.current[to];
      if (place === undefined) {
        // An entry from before a reload or `startOver`: its screen is gone, so step back off it, once.
        if (!leaving.current) history.go(depth.current - to);
        leaving.current = true;
        return;
      }
      leaving.current = false;
      // Not after our own moves, which land here a moment later: they've left it already, and she may be in the next.
      if (to !== depth.current) leaveField();
      depth.current = to;
      setHere(() => place);
    };
    land();
    window.addEventListener('popstate', land);
    return () => window.removeEventListener('popstate', land);
  }, []);

  /** Changes what's on show without a new entry: a main tab, or one open screen for another. */
  const replace = (place: T) => {
    places.current[depth.current] = place;
    setHere(() => place);
  };
  /** Opens a screen over this one. */
  const open = (place: T) => {
    depth.current += 1;
    places.current.length = depth.current;
    // Else the browser scrolls after a Back, over the app's own scroll (useScreenScroll).
    history.scrollRestoration = 'manual';
    history.pushState({ choudoDepth: depth.current } satisfies Entry, '');
    replace(place);
  };
  /** Closes the open screen: to the place under it, or to `place` instead. */
  const close = (place = places.current[depth.current - 1]) => {
    if (depth.current === 0 || place === undefined) return;
    depth.current -= 1;
    history.back();
    replace(place);
  };
  /** Closes every open screen, and shows `place` as the main tab. */
  const closeAll = (place: T) => {
    if (depth.current > 0) history.go(-depth.current);
    depth.current = 0;
    replace(place);
  };

  /** The same, for good: Forward can't bring the closed screens back. */
  const startOver = (place: T) => {
    closeAll(place);
    places.current.length = 1;
  };

  const leavingFirst =
    <A extends unknown[]>(move: (...to: A) => void) =>
    (...to: A) => {
      leaveField();
      move(...to);
    };
  return {
    here,
    open: leavingFirst(open),
    replace: leavingFirst(replace),
    close: leavingFirst(close),
    /** `close` for a form that has just saved what's typed, and may stay on show with her in it. */
    closeSaved: () => close(),
    closeAll: leavingFirst(closeAll),
    startOver: leavingFirst(startOver),
  };
}
