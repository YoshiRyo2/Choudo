import type { PieceKind } from '@choudo/core/domain/links';
import { FIRST_VIEW } from '@choudo/core/ui-logic/screens/yourSize';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { useBodyExtras } from '@/hooks/use-body-extras';
import { useRecord } from '@/hooks/use-record';
import { useStarted } from '@/hooks/use-started';
import { useUnits } from '@/hooks/use-units';
import { YourSize, type YourSizeHandle } from '@/screens/your-size';
import { MensForm } from '@/screens/your-size/mens-form';

/** The Your size tab, where a first visit opens: her sizes shop by shop, or the men's form once that's saved. */
export default function YourSizeRoute() {
  const [record, setRecord] = useRecord();
  const [units, setUnits] = useUnits();
  const extras = useBodyExtras();
  const [firstVisit] = useState(!useStarted());
  const [kind, setKind] = useState<PieceKind>(FIRST_VIEW.kind);

  // It stays there under the other tabs and screens, so leaving it is what counts a number still being typed.
  const page = useRef<YourSizeHandle>(null);
  useFocusEffect(
    useCallback(
      () => () => {
        page.current?.saveWaiting();
        Keyboard.dismiss();
      },
      [],
    ),
  );

  if (record.bodyType === 'mens') {
    return <MensForm saved record={record} units={units} onSave={setRecord} onUnitsChange={setUnits} onWomens={setRecord} extras={extras} />;
  }
  return (
    <YourSize
      ref={page}
      record={record}
      units={units}
      onChange={setRecord}
      onUnitsChange={setUnits}
      lastKind={kind}
      onKind={setKind}
      onHeight={() => router.push('/height')}
      onAbout={firstVisit ? undefined : extras.onAbout}
    />
  );
}
