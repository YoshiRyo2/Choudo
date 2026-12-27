import { ToTab } from '@/components/to-tab';
import { useWayIn } from '@/hooks/use-started';
import { useBrandProducts } from '@/links/brand-feed';

/** Where the app opens: For you when it has brand products to show, otherwise (and before there are sizes) Your size. */
export default function Home() {
  const hasFeed = useBrandProducts().length > 0;
  return useWayIn() ?? <ToTab href={hasFeed ? '/discover' : '/your-size'} />;
}
