import { GARMENTS } from '@choudo/core/domain/garments';
import { fitReferenceLine } from '@choudo/core/ui-logic/fitText';
import type { BodyInput } from '@choudo/core/domain/body';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { router } from 'expo-router';

import { useBody } from '@/hooks/use-body';
import { useFitReference } from '@/hooks/use-fit-reference';
import { useTestMode } from '@/hooks/use-test-mode';
import { useUnits } from '@/hooks/use-units';
import { BodyScreen } from '@/screens/body';

const findGarment = (id: string) => GARMENTS.find((g) => g.id === id);

/** The Your size tab: the body screen in editing mode. Save stores it and stays on the tab. */
export default function YourSizeRoute() {
  const [body, setBody] = useBody();
  const [units, setUnits] = useUnits();
  const fitRef = useFitReference();
  const [testMode, setTestMode] = useTestMode();
  // The tabs only show once a body is stored (their layout's gate).
  if (body === null) return null;

  const save = (input: BodyInput, u: UnitSystem) => {
    setBody(input);
    setUnits(u);
  };

  return (
    <BodyScreen
      initial={body}
      units={units}
      onDone={save}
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
