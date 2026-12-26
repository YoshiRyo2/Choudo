import type { BodyRecord } from '@choudo/core/domain/sizes';

import { useBodyExtras } from '@/hooks/use-body-extras';
import { useRecord } from '@/hooks/use-record';
import { useUnits } from '@/hooks/use-units';
import { MensForm } from '@/screens/your-size/mens-form';
import { backToYourSize } from '@/utils/back-to-your-size';

/** The men's form before its first Save, in the height page's place. Saved, it's the Your size tab. */
export default function MensRoute() {
  const [record, setRecord] = useRecord();
  const [units, setUnits] = useUnits();
  const extras = useBodyExtras();
  const keep = (next: BodyRecord) => {
    setRecord(next);
    backToYourSize();
  };
  return <MensForm saved={false} record={record} units={units} onSave={keep} onUnitsChange={setUnits} onWomens={keep} extras={extras} />;
}
