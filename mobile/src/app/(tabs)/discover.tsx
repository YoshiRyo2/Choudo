import { bodyModel, shopBody } from '@choudo/core/domain/sizes';
import { router, useFocusEffect, useIsFocused, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useCatalogue } from '@/hooks/use-catalogue';
import { useCloset } from '@/hooks/use-closet';
import { useGarments } from '@/hooks/use-garments';
import { usePreference } from '@/hooks/use-preference';
import { useRecord } from '@/hooks/use-record';
import { useWayIn } from '@/hooks/use-started';
import { useUnits } from '@/hooks/use-units';
import { useBrandProducts } from '@/links/brand-feed';
import { ForYou } from '@/screens/for-you';

/** For you: the brand products (where shown) and the catalogue's garments, each with your size on it. */
export default function ForYouRoute() {
  const wayIn = useWayIn();
  // Only what For you reads (not useWardrobe: picks in the Fitting room don't concern it).
  const [record, setRecord] = useRecord();
  const model = useMemo(() => bodyModel(record), [record]);
  const shop = useMemo(() => shopBody(record), [record]);
  const preference = usePreference();
  const [units] = useUnits();
  const [catalogue, setCatalogue] = useCatalogue();
  const closet = useCloset();
  const garments = useGarments();
  const brandProducts = useBrandProducts();

  // Native tabs stay mounted, and all of them render at launch: draw nothing until the tab is
  // first opened. After that, a fresh feed when it regains focus from another tab with saves
  // changed there (an unsave in Saved), never while it's on screen and not after a screen over it
  // closes (an item page, where a save just fills the heart: Back finds For you as it was).
  const [feedKey, setFeedKey] = useState(0);
  const swipes = useRef(closet.swipes);
  swipes.current = closet.swipes;
  const atBlur = useRef(closet.swipes);
  const covered = useRef(false);
  const onScreen = useRef(false);
  const navigation = useNavigation();
  // The tabs themselves lose focus when a screen is pushed over them (not when another tab is
  // chosen); the tabs hear it before this screen's own blur, so it's only noted while For you shows.
  useEffect(
    () =>
      navigation.getParent()?.addListener('blur', () => {
        if (onScreen.current) covered.current = true;
      }),
    [navigation],
  );
  useFocusEffect(
    useCallback(() => {
      // Decided now: the updater runs later, after `covered` is reset.
      const changed = !covered.current && swipes.current !== atBlur.current;
      covered.current = false;
      setFeedKey((key) => (key === 0 || changed ? key + 1 : key));
      onScreen.current = true;
      return () => {
        onScreen.current = false;
        atBlur.current = swipes.current;
      };
    }, []),
  );

  // Stays mounted once opened: garments' odds are only worked out while it's on screen.
  const focused = useIsFocused();
  if (wayIn || feedKey === 0) return wayIn;
  return (
    <ForYou
      catalogue={catalogue}
      onCatalogueChange={setCatalogue}
      model={model}
      shop={shop}
      record={record}
      onRecordChange={setRecord}
      preference={preference}
      units={units}
      closet={closet}
      garments={garments}
      brandProducts={brandProducts}
      feedKey={feedKey}
      onOpenItem={(item) => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
      onOpenCheck={() => router.navigate('/check')}
      onOpenYourSize={() => router.navigate('/your-size')}
      onOpenSaved={() => router.navigate('/closet')}
      active={focused}
    />
  );
}
