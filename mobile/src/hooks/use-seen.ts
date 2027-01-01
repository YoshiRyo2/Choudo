import { useCallback, useRef } from 'react';
import { sawPiece } from '@choudo/core/ui-logic/state/herFeed';
import { isIdList, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { usePersistentState } from './use-persistent-state';

const NONE: string[] = [];

/** The brand products she has scrolled past in For you, oldest first, and the function (always the same one) that adds to them. */
export function useSeen(): [readonly string[], (id: string) => void] {
  const [seen, save] = usePersistentState<string[]>(STORAGE_KEYS.seen, NONE, isIdList);
  // What's saved by now: two pieces can go by before the next render.
  const latest = useRef(seen);
  latest.current = seen;
  const saw = useCallback(
    (id: string) => {
      latest.current = sawPiece(latest.current, id);
      save(latest.current);
    },
    [save],
  );
  return [seen, saw];
}
