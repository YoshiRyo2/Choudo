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
import { inUnits, recordToForm, withField } from '@choudo/core/ui-logic/screens/recordForm';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

export type BodyFormState = ReturnType<typeof useBodyForm>;

const NONE: ReadonlySet<FormField> = new Set();

/**
 * What's wrong with what was typed. Only that: a saved number can read back just past its limit in
 * the other unit (180 cm is 70.9 in, which is 180.1 cm), and it may not even be on this page.
 */
function errorsIn(form: BodyForm, typed: ReadonlySet<FormField>): FieldErrors {
  const all = fieldErrors(form);
  return Object.fromEntries([...typed].filter((field) => all[field]).map((field) => [field, all[field]]));
}

const withFields = (record: BodyRecord, form: BodyForm, fields: Iterable<FormField>): BodyRecord =>
  [...fields].reduce((kept, field) => withField(kept, form, field), record);

/**
 * The fields of a form about her body: the text as typed, and the record it makes. Only a field that's typed
 * in changes the record, and only to a good number. `onDraft` hears each change (an emptied field once
 * it's left), and whether the height and weight are both there and right.
 */
export function useBodyForm(record: BodyRecord, units: UnitSystem, onDraft?: (draft: BodyRecord, whole: boolean) => void) {
  const [form, setForm] = useState(() => recordToForm(record, units));
  /** The record with every good number typed. A field emptied and not left yet still has its last one. */
  const [good, setGood] = useState(record);
  const [emptied, setEmptied] = useState(NONE);
  /** Fields typed in since the page opened or the unit changed. */
  const [typed, setTyped] = useState(NONE);
  // Fields whose error may show: each after it loses focus, all after a button that needs them right.
  const [revealed, setRevealed] = useState(NONE);
  const element = useRef<HTMLFormElement>(null);
  const errors = errorsIn(form, typed);
  /** The record as the form has it now, emptied fields too. */
  const draft = withFields(good, form, emptied);

  function keep(next: BodyRecord, from: BodyForm, wrong: FieldErrors) {
    if (next === good) return;
    setGood(next);
    onDraft?.(next, (['height', 'weight'] as const).every((field) => valueOf(from, field) !== undefined && !wrong[field]));
  }
  const focus = (field: FormField) => element.current!.querySelector<HTMLInputElement>(`[data-field='${field}']`)!.focus();
  /** Counts the emptied fields, as nobody is in them any more. Returns the record they leave. */
  function flush(): BodyRecord {
    setEmptied(NONE);
    keep(draft, form, errors);
    return draft;
  }

  return {
    form,
    draft,
    typed,
    element,
    /** What's wrong, whether it shows yet or not. */
    errors,
    shown: shownErrors(errors, revealed),
    edit(field: FormField, patch: Partial<BodyForm>, isEmpty = false) {
      const next = { ...form, ...patch };
      const nowTyped = new Set([...typed, field]);
      const wrong = errorsIn(next, nowTyped);
      const others = [...emptied].filter((other) => other !== field);
      setForm(next);
      setTyped(nowTyped);
      setRevealed((r) => forgetIfFixed(r, field, wrong));
      setEmptied(new Set(isEmpty ? [...others, field] : others));
      if (!isEmpty) keep(withField(good, next, field), next, wrong);
    },
    leave(field: FormField) {
      setRevealed((r) => reveal(r, [field]));
      flush();
    },
    flush,
    /**
     * Reads the numbers again in the other unit. Those in `as` stay as typed, and count now if they're right there:
     * by default the ones that are wrong in this unit. `instead` is text to show in place of what was typed.
     * Returns the record as it is then, and what's still wrong.
     */
    switchTo(to: UnitSystem, as: readonly FormField[] = ALL_FIELDS.filter((field) => errors[field]), instead?: Partial<BodyForm>) {
      const next = { ...inUnits(draft, form, to, as), ...instead };
      const nowTyped = new Set(as);
      const wrong = errorsIn(next, nowTyped);
      const after = withFields(draft, next, as);
      setForm(next);
      setTyped(nowTyped);
      setRevealed((r) => as.reduce((left, field) => forgetIfFixed(left, field, wrong), r));
      setEmptied(NONE);
      keep(after, next, wrong);
      return { draft: after, wrong };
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
