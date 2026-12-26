import { useRef, useState, type RefCallback } from 'react';
import type { TextInputInstance } from 'react-native';
import { fullBody, type BodyRecord } from '@choudo/core/domain/sizes';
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
import { inUnits, isHalfHeight, recordToForm, withField } from '@choudo/core/ui-logic/screens/recordForm';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

/** A box on the page: the height is one in cm, two in feet and inches. */
export type FieldId = Exclude<FormField, 'height'> | 'heightCm' | 'feet' | 'inches';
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
 * it's left), and whether the height and weight are both there and right, in the form and in that record:
 * feet with no inches yet are only in the form.
 * The website's useBodyForm; what differs is how a box is reached.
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
  const boxes = useRef(new Map<FieldId, TextInputInstance>());
  const errors = errorsIn(form, typed);
  /** The record as the form has it now, emptied fields too. Feet with no inches aren't in it. */
  const draft = withFields(good, form, emptied);
  /** The same once she's done with the form: feet with no inches are feet sharp. */
  const finished = isHalfHeight(form) ? withField(draft, form, 'height', { feetSharp: true }) : draft;

  function keep(next: BodyRecord, from: BodyForm, wrong: FieldErrors) {
    if (next === good) return;
    setGood(next);
    const inForm = (['height', 'weight'] as const).every((field) => valueOf(from, field) !== undefined && !wrong[field]);
    onDraft?.(next, inForm && fullBody(next) !== null);
  }
  const focus = (id: FieldId) => boxes.current.get(id)?.focus();
  /** Counts the emptied fields, as nobody is in them any more. */
  function flush() {
    setEmptied(NONE);
    keep(draft, form, errors);
  }
  /** She pressed the form's button, or Done in the blank Inches. Returns the record. */
  function finish(): BodyRecord {
    setEmptied(NONE);
    keep(finished, form, errors);
    return finished;
  }

  return {
    form,
    draft,
    finished,
    typed,
    /** Each box's ref, so `focus` and `check` can go to it. */
    input: (id: FieldId): RefCallback<TextInputInstance> => (box) => void (box ? boxes.current.set(id, box) : boxes.current.delete(id)),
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
    finish,
    /**
     * Reads the numbers again in the other unit. Those in `as` stay as typed, and count now if they're right there:
     * by default the ones that are wrong in this unit. `from` is the record to read, when it isn't the one typed.
     * Returns the record as it is then, and what's still wrong.
     */
    switchTo(to: UnitSystem, as: readonly FormField[] = ALL_FIELDS.filter((field) => errors[field]), from = draft) {
      const next = inUnits(from, form, to, as);
      const nowTyped = new Set(as);
      const wrong = errorsIn(next, nowTyped);
      const after = withFields(from, next, as);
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
      focus(wrong === 'height' ? (form.units === 'metric' ? 'heightCm' : 'feet') : wrong);
      return false;
    },
  };
}
