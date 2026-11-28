import { useCallback, useState } from 'react';
import { readStored, writeStored } from '@choudo/core/ui-logic/state/persist';
import { isMeasuredList, STORAGE_KEYS, type StoredMeasured } from '@choudo/core/ui-logic/state/stored';
import { browserStorage } from './usePersistentState';

/**
 * Test mode's hand-measured garments (STORAGE_KEYS.measured), in this browser only.
 * With `enabled` false (the production build) the key is never read or written.
 */
export function useMeasuredList(enabled: boolean): [StoredMeasured[], (next: StoredMeasured[]) => void] {
  const [list, setList] = useState<StoredMeasured[]>(() =>
    enabled ? readStored(browserStorage(), STORAGE_KEYS.measured, [], isMeasuredList) : [],
  );
  const update = useCallback(
    (next: StoredMeasured[]) => {
      setList(next);
      if (enabled) writeStored(browserStorage(), STORAGE_KEYS.measured, next);
    },
    [enabled],
  );
  return [list, update];
}
