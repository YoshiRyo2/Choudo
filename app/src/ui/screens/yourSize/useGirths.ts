import { useEffect, type RefObject } from 'react';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { fieldErrors } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { useAfterPress, type AfterPress } from '../../state/typing';
import { useBodyForm } from './useBodyForm';
import { GIRTH_FIELDS, useTypedGirths, type GirthField } from './useTypedGirths';

export type GirthKey = `${GirthField}Cm`;
export type Girths = ReturnType<typeof useGirths>;

interface Options {
  record: BodyRecord;
  units: UnitSystem;
  /** A good number in cm, or undefined for an emptied field. */
  onSave: (key: GirthKey, cm: number | undefined) => void;
  onUnitsChange: (units: UnitSystem) => void;
  /** Your size itself. */
  page: RefObject<HTMLElement | null>;
}

/**
 * Bust, waist and hips as she types them: a good number is saved once she pauses or leaves the field, an emptied
 * field only once she leaves it. A wrong number never is, and the last good one stays.
 */
export function useGirths({ record, units, onSave, onUnitsChange, page }: Options) {
  const press = useAfterPress();
  /**
   * A save or an error moves the shops, so a press on one must have its click first, which comes just after it;
   * the tap has then saved the number itself. Anywhere else gets the number before the click.
   */
  const afterPress: AfterPress = (run) =>
    press((on) => (page.current?.contains(on as Node | null) ? void setTimeout(() => run(on)) : run(on)));
  const state = useBodyForm(record, units);
  const { form, errors } = state;
  const girths = useTypedGirths(
    state,
    (field) => {
      if (!errors[field]) onSave(`${field}Cm`, state.draft.overrides?.[`${field}Cm`]);
    },
    afterPress,
  );
  // On a phone, a tap on another tab can close the page with her still in the field.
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
    enter: girths.leaveNow,
    focus: (field: GirthField) => page.current!.querySelector<HTMLInputElement>(`[data-field='${field}']`)!.focus(),
    /** What a tap on the page does first: the numbers she was typing count before it, so their save can't undo the tap. */
    saveWaiting: girths.leaveAll,
    switchTo: (to: UnitSystem) => switchTo(to),
    /** Whether to offer cm for a number that's wrong in inches. */
    offersCm: (field: GirthField) => form.units === 'imperial' && fitsCm(field),
    /** Every number typed that can be cm was meant as cm. */
    useCm: () => switchTo('metric', GIRTH_FIELDS.filter((field) => state.typed.has(field) && (errors[field] || fitsCm(field)))),
  };
}
