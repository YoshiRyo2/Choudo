import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useState } from 'react';

import { useCloset } from '@/hooks/use-closet';
import { useWayIn } from '@/hooks/use-started';
import { useWardrobe } from '@/hooks/use-wardrobe';
import { useBrandProducts } from '@/links/brand-feed';
import { Closet } from '@/screens/closet';
import { confirmDelete } from '@/utils/confirm-delete';

export default function ClosetRoute() {
  const wayIn = useWayIn();
  const wardrobe = useWardrobe();
  const closet = useCloset();
  const brandProducts = useBrandProducts();
  // All native tabs render at launch: like Discover, draw nothing until this one is opened.
  const [opened, setOpened] = useState(false);
  useFocusEffect(useCallback(() => setOpened(true), []));
  // Mounted for good once opened: the Liked tiles only work their odds out while it's on screen.
  const focused = useIsFocused();
  if (wayIn || !opened) return wayIn;
  return (
    <Closet
      model={wardrobe.model}
      record={wardrobe.record}
      onRecordChange={wardrobe.setRecord}
      units={wardrobe.units}
      shop={wardrobe.shop}
      preference={wardrobe.preference}
      garments={wardrobe.garments}
      brandProducts={brandProducts}
      closet={closet}
      current={wardrobe.outfit}
      onOpenItem={(item) => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
      onFolders={(item, title) => router.push({ pathname: '/folder-picker', params: { kind: item.kind, id: item.id, title } })}
      onOpenFolder={(id) => router.push({ pathname: '/folder/[id]', params: { id } })}
      onWear={(outfit) => {
        wardrobe.setOutfit(outfit);
        router.push('/fitting-room');
      }}
      onShare={(id) => router.push({ pathname: '/share-outfit', params: { id } })}
      onDeleteOutfit={(id, name) => confirmDelete(name, () => closet.deleteOutfit(id))}
      onOpenDiscover={brandProducts.length > 0 ? () => router.navigate('/discover') : undefined}
      onCheckLink={() => router.navigate('/check')}
      onAbout={() => router.push('/about')}
      active={focused}
    />
  );
}
