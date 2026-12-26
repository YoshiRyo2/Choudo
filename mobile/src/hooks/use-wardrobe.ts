import { useMemo } from 'react';
import type { BodyInput, BodyModel } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import { catalogueFor, type CatalogueScope, type Garment } from '@choudo/core/domain/garments';
import { bodyModel, fullBody, shopBody, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { resolveOutfit } from '@choudo/core/ui-logic/state/outfit';
import type { Outfit, UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { useCatalogue } from './use-catalogue';
import { useReadyFetched } from './use-fetched';
import { useGarments } from './use-garments';
import { useOutfit } from './use-outfit';
import { usePreference } from './use-preference';
import { useRecord } from './use-record';
import { useUnits } from './use-units';
import { firstLook } from '@/utils/odds-log';

export interface Wardrobe {
  /** Everything she told us. */
  record: BodyRecord;
  setRecord: (record: BodyRecord) => void;
  /** Her height and weight as typed, or null without both. */
  body: BodyInput | null;
  /** The body the fit engine and the mannequin need, or null while there's a height or weight to ask for. */
  model: BodyModel | null;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  units: UnitSystem;
  setUnits: (units: UnitSystem) => void;
  catalogue: CatalogueScope;
  setCatalogue: (scope: CatalogueScope) => void;
  /** Every garment the app may show (useGarments: no samples in a store build). */
  garments: readonly Garment[];
  /** What the catalogue toggle shows for this body type. */
  shown: readonly Garment[];
  /** Ids of the garments read from pasted links (tagged "From your link"). */
  fromLink: ReadonlySet<string>;
  /** The stored outfit, resolved (resolveOutfit): never stale. As it was stored while there's no `model`. */
  outfit: Outfit;
  setOutfit: (outfit: Outfit) => void;
}

/**
 * Everything stored that the Fitting room and its sheets read (web App.tsx's state for
 * FittingRoom).
 */
export function useWardrobe(): Wardrobe {
  const [record, setRecord] = useRecord();
  const [units, setUnits] = useUnits();
  const preference = usePreference();
  const [catalogue, setCatalogue] = useCatalogue();
  const [saved, setOutfit] = useOutfit();
  // No sample rows in a store build: a stored sample is swapped, not shown (storage is left alone).
  const seed = useGarments();
  // Garments read from pasted links (Check tab) come first; a dropped one is simply not here.
  const fetched = useReadyFetched();
  const fromLink = useMemo(() => new Set(fetched.map((f) => f.garment.id)), [fetched]);
  const garments = useMemo(
    () => [...fetched.map((f) => f.garment), ...seed.filter((g) => !fromLink.has(g.id))],
    [fetched, seed, fromLink],
  );
  const model = useMemo(() => bodyModel(record), [record]);
  const body = useMemo(() => fullBody(record), [record]);
  const shop = useMemo(() => shopBody(record), [record]);
  const { bodyType } = record;
  const shown = useMemo(() => catalogueFor(garments, bodyType, catalogue), [garments, bodyType, catalogue]);
  // Development: on a first launch this works out the default sizes (their odds) for the top and bottom.
  const outfit = useMemo(
    () => (model ? firstLook('outfit defaults', () => resolveOutfit(saved, model, preference, shown, garments)) : saved),
    [saved, model, preference, shown, garments],
  );
  return { record, setRecord, body, model, shop, preference, units, setUnits, catalogue, setCatalogue, garments, shown, fromLink, outfit, setOutfit };
}
