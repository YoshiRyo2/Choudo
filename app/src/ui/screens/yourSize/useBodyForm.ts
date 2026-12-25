import { useRef, useState } from 'react';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import {
  ALL_FIELDS,
  fieldErrors,
  forgetIfFixed,
  reveal,
  shownErrors,
  valueOf,
  type FieldErrors,
  type FormField,
} from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { BodyForm } from '@choudo/core/ui-logic/screens/bodyForm';
import { recordToForm, switchKeepingWrong, withField } from '@choudo/core/ui-logic/screens/recordForm';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

export type BodyFormState = ReturnType<typeof useBodyForm>;

/**
 * What's wrong with what was typed. Only that: a saved number can read back just past its limit in
 * the other unit (180 cm is 70.9 in, which is 180.1 cm), and it may not even be on this page.
 */
function errorsIn(form: BodyForm, typed: ReadonlySet<FormField>): FieldErrors {
  const all = fieldErrors(form);
  return Object.fromEntries([...typed].filter((field) => all[field]).map((field) => [field, all[field]]));
}

/**
 * The height page's and the men's form's fields: the text as typed, and the record it makes. Only
 * a field that's typed in changes the record, and only to a good number. `onDraft` hears each change
 * (an emptied field once it's left), and whether the height and weight are both there and right.
 */
export function useBodyForm(record: BodyRecord, units: UnitSystem, onDraft?: (draft: BodyRecord, whole: boolean) => void) {
  const [form, setForm] = useState(() => recordToForm(record, units));
  const [draft, setDraft] = useState(record);
  /** Fields typed in since the page opened or the unit changed. */
  const [typed, setTyped] = useState<ReadonlySet<FormField>>(() => new Set());
  // Fields whose error may show: each after it loses focus, all after a button that needs them right.
  const [revealed, setRevealed] = useState<ReadonlySet<FormField>>(() => new Set());
  /** The draft has a change `onDraft` hasn't heard. */
  const pending = useRef(false);
  const element = useRef<HTMLFormElement>(null);
  const errors = errorsIn(form, typed);

  function send(next: BodyRecord, from: BodyForm, wrong: FieldErrors) {
    if (!pending.current) return;
    pending.current = false;
    onDraft?.(next, (['height', 'weight'] as const).every((field) => valueOf(from, field) !== undefined && !wrong[field]));
  }
  function apply(next: BodyForm, nowTyped: ReadonlySet<FormField>, fields: readonly FormField[], wait = false): FieldErrors {
    const after = fields.reduce((kept, field) => withField(kept, next, field), draft);
    const wrong = errorsIn(next, nowTyped);
    setForm(next);
    setTyped(nowTyped);
    setDraft(after);
    if (after !== draft) pending.current = true;
    if (!wait) send(after, next, wrong);
    return wrong;
  }

  const focus = (field: FormField) => element.current!.querySelector<HTMLInputElement>(`[data-field='${field}']`)!.focus();
  /** Passes on an emptied field that hasn't been left yet. */
  const flush = () => send(draft, form, errors);

  return {
    form,
    draft,
    element,
    /** What's wrong, whether it shows yet or not. */
    errors,
    shown: shownErrors(errors, revealed),
    edit(field: FormField, patch: Partial<BodyForm>, emptied = false) {
      const wrong = apply({ ...form, ...patch }, new Set([...typed, field]), [field], emptied);
      setRevealed((r) => forgetIfFixed(r, field, wrong));
    },
    leave(field: FormField) {
      setRevealed((r) => reveal(r, [field]));
      flush();
    },
    flush,
    /** A number that was only wrong for the old unit counts now. `instead` is text to show in place of what was typed. */
    switchTo(to: UnitSystem, instead?: Partial<BodyForm>) {
      const wrong = ALL_FIELDS.filter((field) => errors[field]);
      apply({ ...switchKeepingWrong(form, to, errors), ...instead }, new Set(wrong), wrong);
    },
    focus,
    /** True when nothing typed is wrong; else shows what is, and goes to the first. */
    check(): boolean {
      const wrong = ALL_FIELDS.find((field) => errors[field]);
      if (!wrong) return true;
      setRevealed((r) => reveal(r, ALL_FIELDS));
      focus(wrong);
      return false;
    },
  };
}
