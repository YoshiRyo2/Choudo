import { useMemo } from 'react';
import type { BodyInput } from '@choudo/core/domain/body';
import { fullBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { isBodyRecord, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { usePersistentState } from './use-persistent-state';

/** The body saved on this phone (the same object while nothing changes), or null before the first-run Body screen. */
export function useBody(): [BodyInput | null, (body: BodyInput | null) => void] {
  const [record, setRecord] = usePersistentState<BodyRecord | null>(STORAGE_KEYS.body, null, isBodyRecord);
  return [useMemo(() => fullBody(record), [record]), setRecord];
}
