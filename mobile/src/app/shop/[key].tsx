import { useLocalSearchParams } from 'expo-router';
import { PIECE_KINDS } from '@choudo/core/domain/links';
import { SHOP_ORDER } from '@choudo/core/domain/sizes';
import { toggleShop } from '@choudo/core/ui-logic/screens/myShops';

import { useLeaveIf } from '@/hooks/use-leave-if';
import { useMyShops } from '@/hooks/use-my-shops';
import { useRecord } from '@/hooks/use-record';
import { useWayIn } from '@/hooks/use-started';
import { ShopSheet } from '@/screens/shop';
import { backToYourSize } from '@/utils/back-to-your-size';

/**
 * What she wears at one shop, a form sheet: `/shop/edikted?kind=bottoms`. A shop we don't have closes it, and so do
 * men's clothes: every shop's chart is women's.
 */
export default function ShopRoute() {
  const wayIn = useWayIn();
  const params = useLocalSearchParams<{ key?: string; kind?: string }>();
  const [record, setRecord] = useRecord();
  const [saved, saveShops] = useMyShops();
  const shop = SHOP_ORDER.find((key) => key === params.key);
  const leave = useLeaveIf(!shop || record.bodyType === 'mens');
  if (wayIn) return wayIn;
  if (leave !== undefined) return leave;
  const shops = saved ?? [];
  return (
    <ShopSheet
      shop={shop!}
      first={PIECE_KINDS.find((k) => k === params.kind) ?? 'top'}
      record={record}
      onChange={setRecord}
      onRemove={
        shops.includes(shop!)
          ? () => {
              saveShops(toggleShop(shops, shop!));
              backToYourSize();
            }
          : undefined
      }
    />
  );
}
