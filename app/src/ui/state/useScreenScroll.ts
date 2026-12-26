import { useEffect, useRef, type MouseEvent } from 'react';
import { clickedByPointer, refocus } from '../focus';

/** A click in a tab: where the page was, and what was clicked. */
interface TabClick {
  control: HTMLElement;
  /** The tab's own <main>, re-created whenever the tab is. */
  page: HTMLElement;
  scrollY: number;
  byPointer: boolean;
}

/**
 * Every screen starts at its top, except a tab an item page was closed over: that one is as it
 * was, so it returns to where it was, on the tile that opened the item. The keyboard and a screen
 * reader follow: when the button that was used is gone, the new screen's title takes the focus.
 * `place` is what's on show, `itemOpen` whether it's an item page. Returns the tabs' onClickCapture.
 */
export function useScreenScroll(place: readonly unknown[], itemOpen: boolean) {
  // The tabs are hidden under an item page, so the last click in them is the one that opened it.
  const lastClick = useRef<TabClick | null>(null);

  useEffect(() => {
    const from = lastClick.current;
    if (itemOpen || !from?.page.isConnected) {
      // What she used went with its page: start from the new one's title (no ring, it isn't a control).
      const title = document.querySelector<HTMLElement>('main h1');
      if (from && title && document.activeElement === document.body) {
        title.tabIndex = -1;
        refocus(title, true);
      }
      window.scrollTo(0, 0);
      return;
    }
    // Focusing may scroll, so the scroll comes last.
    refocus(from.control, from.byPointer);
    window.scrollTo(0, from.scrollY);
  }, place);

  return (event: MouseEvent) => {
    const control = (event.target as Element).closest<HTMLElement>('button, a');
    const page = control?.closest('main');
    lastClick.current = control && page ? { control, page, scrollY: window.scrollY, byPointer: clickedByPointer(event) } : null;
  };
}
