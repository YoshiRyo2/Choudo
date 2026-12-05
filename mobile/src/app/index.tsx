import { Redirect } from 'expo-router';

import { useBrandProducts } from '@/links/brand-feed';

/**
 * The app opens on For you when it has brand products to show, otherwise on Check a link
 * (a store build until affiliate approval). The tabs send a first run to /body.
 */
export default function Home() {
  return <Redirect href={useBrandProducts().length > 0 ? '/discover' : '/check'} />;
}
