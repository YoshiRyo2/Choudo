import { useCallback, useRef } from 'react';
import { sawPiece } from '@choudo/core/ui-logic/state/herFeed';
import { readStored, writeStored } from '@choudo/core/ui-logic/state/persist';
import { isIdList, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { kv } from '@/storage/kv';

const NONE: string[] = [];

/**
 * The brand products she has scrolled past in For you, oldest first, and the function that adds to them. Both are
 * functions that never change, and not state: a piece goes by with every swipe, and nothing on screen shows it.
 */
export function useSeen(): [() => readonly string[], (id: string) => void] {
  const list = useRef<string[] | null>(null);
  const seen = useCallback(() => (list.current ??= readStored(kv, STORAGE_KEYS.seen, NONE, isIdList)), []);
  const saw = useCallback(
    (id: string) => {
      list.current = sawPiece(seen(), id);
      writeStored(kv, STORAGE_KEYS.seen, list.current);
    },
    [seen],
  );
  return [seen, saw];
}
