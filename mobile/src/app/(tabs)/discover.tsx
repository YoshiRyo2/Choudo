import { estimateBody } from '@choudo/core/domain/body';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';

import { useBody } from '@/hooks/use-body';
import { useCatalogue } from '@/hooks/use-catalogue';
import { useCloset } from '@/hooks/use-closet';
import { useGarments } from '@/hooks/use-garments';
import { usePreference } from '@/hooks/use-preference';
import { useUnits } from '@/hooks/use-units';
import { useBrandProducts } from '@/links/brand-feed';
import { ForYou } from '@/screens/for-you';
import { defaultSize } from '@choudo/core/ui-logic/state/outfit';

/** For you: the brand products (where shown) and the catalogue's garments, each with your size on it. */
export default function ForYouRoute() {
  // Only what For you reads (not useWardrobe: picks in the Fitting room don't concern it).
  const [body] = useBody();
  const model = useMemo(() => (body ? estimateBody(body) : null), [body]);
  const preference = usePreference();
  const [units] = useUnits();
  const [catalogue, setCatalogue] = useCatalogue();
  const closet = useCloset();
  const garments = useGarments();
  const brandProducts = useBrandProducts();

  // Native tabs stay mounted, and all of them render at launch: draw nothing until the tab is
  // first opened. After that, a fresh feed when it regains focus with saves changed elsewhere
  // (an unsave in Saved), never while it's on screen and not after a screen over it closes.
  const [feedKey, setFeedKey] = useState(0);
  const swipes = useRef(closet.swipes);
  swipes.current = closet.swipes;
  const atBlur = useRef(closet.swipes);
  useFocusEffect(
    useCallback(() => {
      setFeedKey((key) => (key === 0 || swipes.current !== atBlur.current ? key + 1 : key));
      return () => {
        atBlur.current = swipes.current;
      };
    }, []),
  );

  // Stays mounted once opened: garments' odds are only worked out while it's on screen.
  const focused = useIsFocused();
  if (!body || !model || feedKey === 0) return null;
  return (
    <ForYou
      catalogue={catalogue}
      onCatalogueChange={setCatalogue}
      model={model}
      body={body}
      preference={preference}
      units={units}
      closet={closet}
      garments={garments}
      brandProducts={brandProducts}
      feedKey={feedKey}
      onOpenItem={(item) => {
        // Until the item page: a garment opens its fit details.
        if (!('chartKey' in item)) {
          router.push({ pathname: '/fit-details', params: { garmentId: item.id, size: defaultSize(model, item, preference), from: 'browse' } });
        }
      }}
      onOpenCheck={() => router.navigate('/check')}
      onOpenYourSize={() => router.navigate('/your-size')}
      onOpenSaved={() => router.navigate('/closet')}
      active={focused}
    />
  );
}
