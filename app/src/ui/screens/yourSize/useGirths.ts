import { useEffect, useRef, type RefObject } from 'react';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { fieldErrors } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { useAfterPress, usePause } from '../../state/typing';
import { useBodyForm } from './useBodyForm';

export const GIRTH_FIELDS = ['chest', 'waist', 'hips'] as const;
export type GirthField = (typeof GIRTH_FIELDS)[number];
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
  const state = useBodyForm(record, units);
  const { form, errors } = state;
  /** Typed in, and not saved yet. */
  const waiting = useRef<GirthField | null>(null);
  const afterPress = useAfterPress();

  function settle(left: boolean) {
    const field = waiting.current;
    if (!field || (!left && (form.overrides[field] === '' || errors[field]))) return;
    waiting.current = null;
    if (!errors[field]) onSave(`${field}Cm`, state.draft.overrides?.[`${field}Cm`]);
  }
  function leave(field: GirthField) {
    state.leave(field);
    if (waiting.current !== field) return;
    pause.cancel();
    settle(true);
  }
  const now = useRef({ settle, leave });
  now.current = { settle, leave };
  // On a phone, a tap on another tab can close the page with her still in the field.
  useEffect(() => () => now.current.settle(true), []);

  /**
   * Once the press is over. A save or an error moves the shops, so one on this page must have its click first, which
   * comes just after; `saveWaiting` has then saved the number. Anywhere else gets the number before the click.
   */
  const settled = (run: () => void) => (on: EventTarget | null) => (page.current?.contains(on as Node | null) ? void setTimeout(run) : run());
  const pause = usePause(settled(() => now.current.settle(false)), afterPress);

  /** What a tap on the page does first: the number she was typing counts before it, so its save can't undo the tap. */
  function saveWaiting() {
    if (waiting.current) leave(waiting.current);
  }

  /** Numbers in `kept` stay as typed: by default those out of range, probably meant in the other unit. */
  function switchTo(to: UnitSystem, kept: readonly GirthField[] = GIRTH_FIELDS.filter((field) => errors[field])) {
    saveWaiting();
    const { draft, wrong } = state.switchTo(to, kept);
    for (const field of kept) if (!wrong[field]) onSave(`${field}Cm`, draft.overrides?.[`${field}Cm`]);
    onUnitsChange(to);
  }

  const input = (field: GirthField) => page.current!.querySelector<HTMLInputElement>(`[data-field='${field}']`)!;
  /** Whether the text is a right number in cm. */
  const fitsCm = (field: GirthField) => form.overrides[field] !== '' && !fieldErrors({ ...form, units: 'metric' })[field];

  return {
    ...state,
    edit(field: GirthField, ...typed: [Parameters<typeof state.edit>[1], boolean?]) {
      state.edit(field, ...typed);
      waiting.current = field;
      pause.restart();
    },
    enter: leave,
    focus: (field: GirthField) => input(field).focus(),
    leave(field: GirthField) {
      pause.cancel();
      afterPress(settled(() => now.current.leave(field)));
    },
    saveWaiting,
    switchTo: (to: UnitSystem) => switchTo(to),
    /** Whether to offer cm for a number that's wrong in inches. */
    offersCm: (field: GirthField) => form.units === 'imperial' && fitsCm(field),
    /** Every number typed that can be cm was meant as cm. */
    useCm: () => switchTo('metric', GIRTH_FIELDS.filter((field) => state.typed.has(field) && (errors[field] || fitsCm(field)))),
  };
}
