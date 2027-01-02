import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { shopBody } from '@choudo/core/domain/sizes';
import { brandProductsFor } from '@choudo/core/ui-logic/state/feed';

import { useCatalogue } from '@/hooks/use-catalogue';
import { useLeaveIf } from '@/hooks/use-leave-if';
import { useRecord } from '@/hooks/use-record';
import { useWayIn } from '@/hooks/use-started';
import { useTesting } from '@/hooks/use-test-mode';
import { useUnits } from '@/hooks/use-units';
import { useBrandProducts } from '@/links/brand-feed';
import { WhySheet } from '@/screens/item/why-sheet';

/** Why this size, a form sheet over the feed: `/why/<a brand product's id>`. A piece we don't have closes it. */
export default function WhyRoute() {
  const wayIn = useWayIn();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [record, setRecord] = useRecord();
  const shop = useMemo(() => shopBody(record), [record]);
  const [units] = useUnits();
  const [catalogue] = useCatalogue();
  const products = useBrandProducts();
  const testing = useTesting();
  const product = products.find((p) => p.id === id);
  const leave = useLeaveIf(!product);
  if (wayIn) return wayIn;
  if (leave !== undefined) return leave;
  return (
    <WhySheet
      product={product!}
      record={record}
      onRecordChange={setRecord}
      units={units}
      shop={shop}
      candidates={brandProductsFor(products, record.bodyType, catalogue)}
      // Back to the one feed, on that piece: nothing is stacked.
      onOpen={(other) => router.dismissTo({ pathname: '/discover', params: { piece: other.id } })}
      onEditBody={() => router.dismissTo('/your-size')}
      showTape={testing}
    />
  );
}
