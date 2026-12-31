import { useMemo } from 'react';
import type { BrandKey } from '@choudo/core/domain/links';
import { knownShops } from '@choudo/core/ui-logic/screens/myShops';
import { isMyShops, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { usePersistentState } from './use-persistent-state';

/** The shops she picked, in her order, saved on this phone; null until she's been asked (`[]`: she shops at none of them). */
export function useMyShops(): [BrandKey[] | null, (next: BrandKey[]) => void] {
  const [saved, save] = usePersistentState<string[] | null>(STORAGE_KEYS.myShops, null, isMyShops);
  // The same list while nothing changes. A shop this version doesn't know is skipped.
  const shops = useMemo(() => knownShops(saved), [saved]);
  return [shops, save];
}
