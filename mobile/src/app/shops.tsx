import { useLocalSearchParams } from 'expo-router';
import { PIECE_KINDS, type PieceKind } from '@choudo/core/domain/links';
import { shopBody } from '@choudo/core/domain/sizes';
import { toggleShop } from '@choudo/core/ui-logic/screens/myShops';

import { useLeaveIf } from '@/hooks/use-leave-if';
import { useMyShops } from '@/hooks/use-my-shops';
import { useRecord } from '@/hooks/use-record';
import { useWayIn } from '@/hooks/use-started';
import { Shops } from '@/screens/shops';
import { backToYourSize } from '@/utils/back-to-your-size';

/** Your shops, over the tabs: add or remove one. `?kind=` is the clothes the small letters are her size in. */
export default function ShopsRoute() {
  const wayIn = useWayIn();
  const params = useLocalSearchParams<{ kind?: string }>();
  const [record] = useRecord();
  const [saved, save] = useMyShops();
  // Every shop's chart is women's: men's clothes have none to pick.
  const leave = useLeaveIf(record.bodyType === 'mens');
  if (wayIn) return wayIn;
  if (leave !== undefined) return leave;
  const shops = saved ?? [];
  const kind: PieceKind = PIECE_KINDS.find((k) => k === params.kind) ?? 'top';
  return (
    <Shops
      title="Your shops"
      lead="Tap to add or remove. The small letters are your size."
      shops={shops}
      body={shopBody(record)}
      kind={kind}
      onToggle={(shop) => save(toggleShop(shops, shop))}
      action={{ title: 'Done', onPress: backToYourSize }}
    />
  );
}
