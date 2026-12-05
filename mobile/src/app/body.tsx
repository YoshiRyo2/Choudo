import type { BodyInput } from '@choudo/core/domain/body';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { useBody } from '@/hooks/use-body';
import { useUnits } from '@/hooks/use-units';
import { useBrandProducts } from '@/links/brand-feed';
import { BodyScreen } from '@/screens/body';

/**
 * Your size on the first run (no body stored yet): saving goes straight home (For you, or Check a
 * link when the app has no brand products); the fit reference waits in the Your size tab. With a body stored, this is that tab.
 */
export default function BodyRoute() {
  const [body, setBody] = useBody();
  const [units, setUnits] = useUnits();
  const hasBrandFeed = useBrandProducts().length > 0;
  // Decided once: saving the body must not turn this screen into the tab before it leaves.
  const [firstRun] = useState(body === null);
  if (!firstRun) return <Redirect href="/your-size" />;

  return (
    <BodyScreen
      initial={null}
      hasBrandFeed={hasBrandFeed}
      units={units}
      onDone={(input: BodyInput, u: UnitSystem) => {
        setBody(input);
        setUnits(u);
        router.replace('/');
      }}
      onAbout={() => router.push('/about')}
    />
  );
}
