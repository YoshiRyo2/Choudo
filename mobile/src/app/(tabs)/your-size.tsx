import { GARMENTS } from '@choudo/core/domain/garments';
import { fitReferenceLine } from '@choudo/core/ui-logic/fitText';
import type { BodyInput } from '@choudo/core/domain/body';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { router } from 'expo-router';
import { useState } from 'react';

import { useBody } from '@/hooks/use-body';
import { useFitReference } from '@/hooks/use-fit-reference';
import { useTestMode } from '@/hooks/use-test-mode';
import { useUnits } from '@/hooks/use-units';
import { BodyScreen } from '@/screens/body';

const findGarment = (id: string) => GARMENTS.find((g) => g.id === id);

/**
 * The Your size tab: the body screen in editing mode. Save stores it and stays on the tab.
 * Native tabs stay mounted, so the form is keyed on what's stored: a body or units changed
 * elsewhere (the Fitting room's cm / in) remount it with the new values, and Save never writes
 * back older ones.
 */
export default function YourSizeRoute() {
  const [body, setBody] = useBody();
  const [units, setUnits] = useUnits();
  const fitRef = useFitReference();
  const [testMode, setTestMode] = useTestMode();
  // The stored values this screen last saved: "Saved" shows while they're still what's stored.
  const [savedKey, setSavedKey] = useState<string | null>(null);
  // The tabs only show once a body is stored (their layout's gate).
  if (body === null) return null;
  const storedKey = JSON.stringify([body, units]);

  const save = (input: BodyInput, u: UnitSystem) => {
    setBody(input);
    setUnits(u);
  };

  return (
    <BodyScreen
      key={storedKey}
      initial={body}
      units={units}
      saved={savedKey === storedKey}
      onDone={(input, u) => {
        save(input, u);
        setSavedKey(JSON.stringify([input, u]));
      }}
      onAbout={() => router.push('/about')}
      testMode={{ on: testMode, onChange: setTestMode }}
      fitReference={{
        line: fitReferenceLine(fitRef.anchor, fitRef.style, units, findGarment),
        isSet: fitRef.anchor !== null || fitRef.style !== null,
        onChange: (input, u) => {
          // Keep what was typed on the form before leaving it.
          if (input) save(input, u);
          router.push('/fit-reference');
        },
        onRemove: fitRef.clear,
      }}
    />
  );
}
