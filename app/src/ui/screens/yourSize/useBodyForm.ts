import { useRef, useState } from 'react';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { ALL_FIELDS, fieldErrors, forgetIfFixed, reveal, shownErrors, type FormField } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { BodyForm } from '@choudo/core/ui-logic/screens/bodyForm';
import { recordToForm, switchKeepingWrong, withField } from '@choudo/core/ui-logic/screens/recordForm';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

export type BodyFormState = ReturnType<typeof useBodyForm>;

/**
 * The height page's and the men's form's fields: the text as typed, and the record it makes. Only
 * a field that's typed in changes the record, and only to a good number. `onDraft` hears each change.
 */
export function useBodyForm(record: BodyRecord, units: UnitSystem, onDraft?: (draft: BodyRecord) => void) {
  const [form, setForm] = useState(() => recordToForm(record, units));
  const [draft, setDraft] = useState(record);
  // Fields whose error may show: each after it loses focus, all after a button that needs them right.
  const [revealed, setRevealed] = useState<ReadonlySet<FormField>>(() => new Set());
  const element = useRef<HTMLFormElement>(null);
  const errors = fieldErrors(form);

  function apply(next: BodyForm, fields: readonly FormField[]) {
    const after = fields.reduce((kept, field) => withField(kept, next, field), draft);
    setForm(next);
    if (after === draft) return;
    setDraft(after);
    onDraft?.(after);
  }

  const focus = (field: FormField) => element.current!.querySelector<HTMLInputElement>(`[data-field='${field}']`)!.focus();

  return {
    form,
    draft,
    element,
    errors,
    shown: shownErrors(errors, revealed),
    edit(field: FormField, patch: Partial<BodyForm>) {
      const next = { ...form, ...patch };
      apply(next, [field]);
      setRevealed((r) => forgetIfFixed(r, field, fieldErrors(next)));
    },
    leave: (field: FormField) => setRevealed((r) => reveal(r, [field])),
    /** A number that was only wrong for the old unit counts now. */
    switchTo: (to: UnitSystem) => apply(switchKeepingWrong(form, to), ALL_FIELDS.filter((field) => errors[field])),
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
