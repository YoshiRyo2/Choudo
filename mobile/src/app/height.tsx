import { hasSizes } from '@choudo/core/ui-logic/screens/yourSize';
import { router } from 'expo-router';
import { useState } from 'react';

import { useBodyExtras } from '@/hooks/use-body-extras';
import { useRecord } from '@/hooks/use-record';
import { useUnits } from '@/hooks/use-units';
import { HeightPage } from '@/screens/your-size/height-page';
import { backToYourSize } from '@/utils/back-to-your-size';

/** Height and weight, pushed over Your size. */
export default function HeightRoute() {
  const [record, setRecord] = useRecord();
  const [units, setUnits] = useUnits();
  const extras = useBodyExtras();
  // Decided as it opens: the numbers she types here mustn't change the page under her.
  const [adding] = useState(() => hasSizes(record));
  return (
    <HeightPage
      record={record}
      units={units}
      adding={adding}
      onChange={setRecord}
      onUnitsChange={setUnits}
      onDone={backToYourSize}
      onMens={() => router.replace('/mens')}
      extras={extras}
    />
  );
}
