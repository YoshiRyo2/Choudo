import { useState } from 'react';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

/**
 * A form reads the saved numbers when it opens, but on a phone it can stay open under another screen. `key` changes
 * when they, or the units, are changed there, so the form starts afresh and never saves old ones back; `mine` marks
 * its own changes.
 */
export function useFresh(record: BodyRecord, units: UnitSystem) {
  const now = JSON.stringify(record);
  const [known, setKnown] = useState({ key: 0, record: now, units });
  if (known.record !== now || known.units !== units) setKnown({ key: known.key + 1, record: now, units });
  return {
    key: known.key,
    mine(changed: { record?: BodyRecord; units?: UnitSystem }) {
      setKnown((k) => ({
        ...k,
        ...(changed.record && { record: JSON.stringify(changed.record) }),
        ...(changed.units && { units: changed.units }),
      }));
    },
  };
}
