import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { brandProductsFor } from '@choudo/core/ui-logic/state/feed';
import { findFetched, RECENT_CHECKS, replaceFetched, withColor } from '@choudo/core/ui-logic/state/fetched';
import { wearGarment } from '@choudo/core/ui-logic/state/outfit';

import { useFetchedList, useReadyFetched, useUnsupportedHosts } from '@/hooks/use-fetched';
import { useWayIn } from '@/hooks/use-started';
import { useTesting, useTestMode } from '@/hooks/use-test-mode';
import { useWardrobe } from '@/hooks/use-wardrobe';
import { useBrandProducts } from '@/links/brand-feed';
import { useLinkCheck } from '@/links/use-link-check';
import { CheckScreen } from '@/screens/check';
import { DEV_TOOLS } from '@/utils/dev-tools';

/** The Check tab. A piece it can't size yet asks for what it needs. */
export default function CheckRoute() {
  const wayIn = useWayIn();
  const wardrobe = useWardrobe();
  const link = useLinkCheck();
  const fetched = useReadyFetched();
  const [list, setList] = useFetchedList();
  const [hosts] = useUnsupportedHosts();
  const [testMode] = useTestMode();
  const testing = useTesting();
  const brandProducts = useBrandProducts();
  if (wayIn) return wayIn;
  // The result as the rest of the app has it (the context's one ready list), once it's stored;
  // the check's own copy only until then.
  const checked = link.state.kind === 'result' ? link.state.fetched.garment.id : null;
  const stored = checked ? fetched.find((f) => f.garment.id === checked) : undefined;
  const state = stored ? { kind: 'result' as const, fetched: stored } : link.state;
  return (
    <CheckScreen
      model={wardrobe.model}
      record={wardrobe.record}
      onRecordChange={wardrobe.setRecord}
      shop={wardrobe.shop}
      preference={wardrobe.preference}
      units={wardrobe.units}
      hasFitReference={wardrobe.preference.source === 'anchor'}
      state={state}
      recent={fetched.slice(0, RECENT_CHECKS)}
      onCheck={link.check}
      onRetry={link.retry}
      onOpenRecent={link.showStored}
      onTryOn={(garment, size) => {
        wardrobe.setOutfit(wearGarment(wardrobe.outfit, garment, size));
        router.push('/fitting-room');
      }}
      onOpenProduct={(url) => void WebBrowser.openBrowserAsync(url).catch(() => {})}
      onEditBody={() => router.navigate('/your-size')}
      onColor={(garmentId, code) => {
        // Stored with the entry: the preview, the Fitting room and "Try it on" all draw it in this colour.
        const entry = findFetched(list, garmentId);
        if (entry) setList(replaceFetched(list, withColor(entry, code)));
      }}
      candidates={brandProductsFor(brandProducts, wardrobe.record.bodyType, wardrobe.catalogue)}
      onOpenItem={(product) => router.push({ pathname: '/item/[id]', params: { id: product.id } })}
      testing={testing}
      unsupportedHosts={DEV_TOOLS && testMode ? hosts : undefined}
    />
  );
}
