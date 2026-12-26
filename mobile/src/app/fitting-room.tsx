import { router, useIsFocused } from 'expo-router';
import { useContext } from 'react';

import { Button } from '@/components/button';
import { MascotHeadContext } from '@/components/mannequin/head-context';
import { useFitReference } from '@/hooks/use-fit-reference';
import { useFitTests } from '@/hooks/use-fit-tests';
import { useHead } from '@/hooks/use-head';
import { useWayIn } from '@/hooks/use-started';
import { useTestMode } from '@/hooks/use-test-mode';
import { useWardrobe } from '@/hooks/use-wardrobe';
import { FittingRoom } from '@/screens/fitting-room';
import { DEV_TOOLS } from '@/utils/dev-tools';
import { exportFitTests } from '@/utils/export-fit-tests';

/** Back to whatever opened it (Try it on, a saved outfit, Fit details); on a cold start, home. */
function back() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** The Fitting room, pushed over the tabs from Try it on, a saved outfit or Fit details. */
export default function FittingRoomRoute() {
  const wayIn = useWayIn();
  const wardrobe = useWardrobe();
  const [, setHead] = useHead();
  // The root layout provides the stored head, so the whole app draws the same one.
  const head = useContext(MascotHeadContext);
  // Work the neighbours' odds out only while it's on screen (not under a sheet's next push).
  const focused = useIsFocused();
  const [testMode] = useTestMode();
  const [fitTests, setFitTests] = useFitTests();
  const { anchor } = useFitReference();
  if (wayIn) return wayIn;
  return (
    <FittingRoom
      body={wardrobe.body}
      model={wardrobe.model}
      record={wardrobe.record}
      onRecordChange={wardrobe.setRecord}
      preference={wardrobe.preference}
      units={wardrobe.units}
      onUnitsChange={wardrobe.setUnits}
      outfit={wardrobe.outfit}
      onOutfitChange={wardrobe.setOutfit}
      catalogue={wardrobe.catalogue}
      onCatalogueChange={wardrobe.setCatalogue}
      shown={wardrobe.shown}
      fromLink={wardrobe.fromLink}
      garments={wardrobe.garments}
      head={head}
      onHeadChange={setHead}
      onBack={back}
      onEditBody={() => router.dismissTo('/your-size')}
      onDetails={(garmentId, size) => router.push({ pathname: '/fit-details', params: { garmentId, size, from: 'fitting' } })}
      onSaveOutfit={() => router.push('/save-outfit')}
      prefetch={focused}
      testing={
        DEV_TOOLS && testMode
          ? {
              records: fitTests,
              anchor,
              onAdd: (record) => setFitTests([...fitTests, record]),
              onClear: () => setFitTests([]),
              onExport: () => void exportFitTests(fitTests).catch(() => {}),
            }
          : undefined
      }
      devTools={
        __DEV__ && <Button variant="quiet" size="sm" title="Mannequin lab" onPress={() => router.push('/dev/mannequin')} />
      }
    />
  );
}
