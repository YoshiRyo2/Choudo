import { Redirect, router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { brandProductsFor } from '@choudo/core/ui-logic/state/feed';
import { wearGarment } from '@choudo/core/ui-logic/state/outfit';

import { useCloset } from '@/hooks/use-closet';
import { useWayIn } from '@/hooks/use-started';
import { useTesting } from '@/hooks/use-test-mode';
import { useWardrobe } from '@/hooks/use-wardrobe';
import { useBrandProducts } from '@/links/brand-feed';
import { ItemPage } from '@/screens/item';

/** Back to whatever opened it (For you, Saved), or home on a cold start. */
function back() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * One piece's page, full screen: `/item/<id>`, a garment id or a brand product's (`edikted:123`).
 * "Also fits you" replaces it, so Back always returns to the screen that opened the first one.
 */
export default function ItemRoute() {
  const wayIn = useWayIn();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const wardrobe = useWardrobe();
  const closet = useCloset();
  const brandProducts = useBrandProducts();
  const testing = useTesting();
  const item = id ? (brandProducts.find((p) => p.id === id) ?? wardrobe.garments.find((g) => g.id === id)) : undefined;
  const missing = !item;
  // A piece we don't have (gone from the catalogue, or a brand product a store build doesn't show):
  // leave at once. The screen's own navigation, as the imperative router isn't bound until after the first render.
  const navigation = useNavigation();
  const canGoBack = navigation.canGoBack();
  useEffect(() => {
    if (missing && canGoBack) navigation.goBack();
  }, [missing, canGoBack, navigation]);
  if (wayIn) return wayIn;
  if (missing) return canGoBack ? null : <Redirect href="/" />;

  return (
    <ItemPage
      key={item.id}
      item={item}
      model={wardrobe.model}
      record={wardrobe.record}
      onRecordChange={wardrobe.setRecord}
      shop={wardrobe.shop}
      preference={wardrobe.preference}
      units={wardrobe.units}
      candidates={brandProductsFor(brandProducts, wardrobe.record.bodyType, wardrobe.catalogue)}
      saved={closet.liked.includes(item.id)}
      onToggleSave={(size) => closet.toggle(item.id, size)}
      onBack={back}
      onOpen={(other) => router.replace({ pathname: '/item/[id]', params: { id: other.id } })}
      onTryOn={(garment, size) => {
        wardrobe.setOutfit(wearGarment(wardrobe.outfit, garment, size));
        router.push('/fitting-room');
      }}
      // Back to the one tab bar, on Your size.
      onEditBody={() => router.dismissTo('/your-size')}
      showOdds={testing}
      showTape={testing}
    />
  );
}
