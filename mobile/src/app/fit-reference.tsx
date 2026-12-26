import { router } from 'expo-router';

import { useFitReference } from '@/hooks/use-fit-reference';
import { useWayIn } from '@/hooks/use-started';
import { useUnits } from '@/hooks/use-units';
import { FitReferenceScreen } from '@/screens/fit-reference';

/** Back to the height page or the men's form, whichever opened it. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** The tee or style other tops are judged against. */
export default function FitReferenceRoute() {
  const wayIn = useWayIn();
  const [units] = useUnits();
  const fitRef = useFitReference();
  if (wayIn) return wayIn;

  return (
    <FitReferenceScreen
      units={units}
      anchor={fitRef.anchor}
      style={fitRef.style}
      skipLabel="Cancel"
      onDone={(anchor, style) => {
        fitRef.set(anchor, style);
        leave();
      }}
      onSkip={leave}
    />
  );
}
