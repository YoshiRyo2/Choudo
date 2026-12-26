import type { BodyRecord } from '@choudo/core/domain/sizes';
import { isBodyRecord, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { usePersistentState } from './use-persistent-state';

/** A first visit: women's clothes, nothing told yet. */
export const NEW_RECORD: BodyRecord = { bodyType: 'womens' };

const isSaved = (v: unknown): v is BodyRecord => v !== null && isBodyRecord(v);

/** Everything she told us, saved on this phone (the same object while nothing changes): any detail may be missing. */
export function useRecord(): [BodyRecord, (next: BodyRecord) => void] {
  return usePersistentState<BodyRecord>(STORAGE_KEYS.body, NEW_RECORD, isSaved);
}
