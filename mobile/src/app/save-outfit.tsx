import { router } from 'expo-router';
import { nextOutfitName } from '@choudo/core/ui-logic/state/closet';

import { useCloset } from '@/hooks/use-closet';
import { useLeaveIf } from '@/hooks/use-leave-if';
import { useWayIn } from '@/hooks/use-started';
import { useWardrobe } from '@/hooks/use-wardrobe';
import { SaveOutfit } from '@/screens/save-outfit';

/** Save outfit, a form sheet over the Fitting room: what's on the mannequin, under a name. Without a figure it closes. */
export default function SaveOutfitRoute() {
  const wayIn = useWayIn();
  const wardrobe = useWardrobe();
  const closet = useCloset();
  const leave = useLeaveIf(!wardrobe.model);
  if (wayIn) return wayIn;
  if (leave !== undefined) return leave;
  return (
    <SaveOutfit
      placeholder={nextOutfitName(closet.outfits)}
      // The resolved outfit: what the mannequin shows, even when nothing was picked yet.
      onSave={(name) => closet.saveOutfit(wardrobe.outfit, name)}
      onDone={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/fitting-room');
      }}
    />
  );
}
