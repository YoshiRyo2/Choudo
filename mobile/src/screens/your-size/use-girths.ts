import { useEffect } from 'react';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { fieldErrors } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { useKeypad } from '@/components/keypad';
import { useBodyForm } from '@/hooks/use-body-form';
import { GIRTH_FIELDS, useTypedGirths, type GirthField } from '@/hooks/use-typed-girths';

export type GirthKey = `${GirthField}Cm`;
export type Girths = ReturnType<typeof useGirths>;

interface Options {
  record: BodyRecord;
  units: UnitSystem;
  /** A good number in cm, or undefined for an emptied field. */
  onSave: (key: GirthKey, cm: number | undefined) => void;
  onUnitsChange: (units: UnitSystem) => void;
}

/**
 * Bust, waist and hips as she types them: a good number is saved once she pauses or leaves the field, an emptied
 * field only once she leaves it. A wrong number never is, and the last good one stays (the website's useGirths).
 */
export function useGirths({ record, units, onSave, onUnitsChange }: Options) {
  const { whenUp } = useKeypad();
  const state = useBodyForm(record, units);
  const { form, errors } = state;
  const girths = useTypedGirths(
    state,
    (field) => {
      if (!errors[field]) onSave(`${field}Cm`, state.draft.overrides?.[`${field}Cm`]);
    },
    whenUp,
  );
  // The page can close with her still in the field.
  useEffect(() => () => girths.leaveAll(), []);

  /** Numbers in `kept` stay as typed: by default those out of range, probably meant in the other unit. */
  function switchTo(to: UnitSystem, kept: readonly GirthField[] = GIRTH_FIELDS.filter((field) => errors[field])) {
    girths.leaveAll();
    const { draft, wrong } = state.switchTo(to, kept);
    for (const field of kept) if (!wrong[field]) onSave(`${field}Cm`, draft.overrides?.[`${field}Cm`]);
    onUnitsChange(to);
  }

  /** Whether the text is a right number in cm. */
  const fitsCm = (field: GirthField) => form.overrides[field] !== '' && !fieldErrors({ ...form, units: 'metric' })[field];

  return {
    ...girths,
    /** What a tap on the page does first: the numbers she was typing count before it, so their save can't undo the tap. */
    saveWaiting: girths.leaveAll,
    switchTo: (to: UnitSystem) => switchTo(to),
    /** Whether to offer cm for a number that's wrong in inches. */
    offersCm: (field: GirthField) => form.units === 'imperial' && fitsCm(field),
    /** Every number typed that can be cm was meant as cm. */
    useCm: () => switchTo('metric', GIRTH_FIELDS.filter((field) => state.typed.has(field) && (errors[field] || fitsCm(field)))),
  };
}
