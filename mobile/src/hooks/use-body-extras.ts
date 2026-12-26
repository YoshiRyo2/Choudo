import { router } from 'expo-router';
import { GARMENTS } from '@choudo/core/domain/garments';
import { fitReferenceLine } from '@choudo/core/ui-logic/fitText';

import type { BodyExtrasProps } from '@/screens/your-size/body-extras';

import { useFitReference } from './use-fit-reference';
import { useTestMode } from './use-test-mode';
import { useUnits } from './use-units';

const findGarment = (id: string) => GARMENTS.find((g) => g.id === id);

/** The fit reference, About and Test mode, at the foot of the height page and the men's form. */
export function useBodyExtras(): BodyExtrasProps {
  const [units] = useUnits();
  const { anchor, style, clear } = useFitReference();
  const [on, onChange] = useTestMode();
  return {
    reference: {
      line: fitReferenceLine(anchor, style, units, findGarment),
      isSet: anchor !== null || style !== null,
      onChange: () => router.push('/fit-reference'),
      onRemove: clear,
    },
    onAbout: () => router.push('/about'),
    testMode: { on, onChange },
  };
}
