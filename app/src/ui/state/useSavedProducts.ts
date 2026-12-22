import { useEffect, useMemo } from 'react';
import type { BrandProduct } from '@choudo/core/domain/links';
import { isSavedProductList, keepSavedProducts, unlistedProducts, type SavedProduct } from '@choudo/core/ui-logic/state/savedProducts';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { usePersistentState } from './usePersistentState';

interface Options {
  /** Liked ids, garments' too. */
  liked: readonly string[];
  /** The brand products listed today. */
  listed: readonly BrandProduct[];
  /** The brand product on show, if any: unsaved and saved again there, it's copied from what's on the page. */
  open: BrandProduct | null;
  /** Whether brand products are shown at all. Off, copies are neither shown nor changed. */
  on: boolean;
}

/**
 * Keeps a copy of every saved brand product in this browser, up to date while it's listed, and gives back the
 * saved ones that aren't listed any more. A thin wrapper: the rules live in savedProducts.ts.
 */
export function useSavedProducts({ liked, listed, open, on }: Options): readonly BrandProduct[] {
  const [copies, setCopies] = usePersistentState<SavedProduct[]>(STORAGE_KEYS.savedProducts, [], isSavedProductList);
  useEffect(() => {
    if (!on) return;
    // The listed ones last: a listed product is newer than the page's own.
    const next = keepSavedProducts(copies, liked, open ? [open, ...listed] : listed);
    if (next !== copies) setCopies(next);
  }, [on, copies, setCopies, liked, listed, open]);
  return useMemo(() => (on ? unlistedProducts(copies, listed) : []), [on, copies, listed]);
}
