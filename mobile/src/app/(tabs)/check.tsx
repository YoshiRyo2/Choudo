import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { brandProductsFor } from '@choudo/core/ui-logic/state/feed';
import { findFetched, RECENT_CHECKS, replaceFetched, withColor } from '@choudo/core/ui-logic/state/fetched';
import { wearGarment } from '@choudo/core/ui-logic/state/outfit';

import { useFetchedList, useReadyFetched, useUnsupportedHosts } from '@/hooks/use-fetched';
import { useTesting, useTestMode } from '@/hooks/use-test-mode';
import { useWardrobe } from '@/hooks/use-wardrobe';
import { useBrandProducts } from '@/links/brand-feed';
import { useLinkCheck } from '@/links/use-link-check';
import { CheckScreen } from '@/screens/check';
import { DEV_TOOLS } from '@/utils/dev-tools';

/**
 * The Check tab, where the app opens. The tabs layout sends a
 * first run to the Body screen, so a body is always stored here.
 */
export default function CheckRoute() {
  const wardrobe = useWardrobe();
  const link = useLinkCheck();
  const fetched = useReadyFetched();
  const [list, setList] = useFetchedList();
  const [hosts] = useUnsupportedHosts();
  const [testMode] = useTestMode();
  const testing = useTesting();
  const brandProducts = useBrandProducts();
  // The result as the rest of the app has it (the context's one ready list), once it's stored;
  // the check's own copy only until then.
  const checked = link.state.kind === 'result' ? link.state.fetched.garment.id : null;
  const stored = checked ? fetched.find((f) => f.garment.id === checked) : undefined;
  const state = stored ? { kind: 'result' as const, fetched: stored } : link.state;
  const { model } = wardrobe;
  if (!model || !wardrobe.body) return null;
  return (
    <CheckScreen
      model={model}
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
