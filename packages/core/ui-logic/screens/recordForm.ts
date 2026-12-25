/**
 * The saved record as a form's text, and typed text back into the record one field at a time, so
 * a field nobody touched keeps its exact number. For the forms where any detail may be missing
 * (the website's height page and men's form). Pure.
 */

import { parseBraSize, type BodyOverrides } from '../../domain/body';
import type { BodyRecord } from '../../domain/sizes';
import type { UnitSystem } from '../state/stored';
import { fieldErrors, valueOf, type FieldErrors, type FormField } from './bodyFieldErrors';
import { inputToForm, OVERRIDE_FIELDS, switchUnits, type BodyForm } from './bodyForm';

/** The record as form text, blank where nothing is given. */
export function recordToForm(record: BodyRecord, units: UnitSystem): BodyForm {
  const { heightCm, weightKg, ...rest } = record;
  const form = inputToForm({ ...rest, heightCm: heightCm ?? 0, weightKg: weightKg ?? 0 }, units);
  return {
    ...form,
    ...(heightCm === undefined ? { heightCm: '', heightFt: '', heightIn: '' } : {}),
    ...(weightKg === undefined ? { weight: '' } : {}),
  };
}

/** The field's text as typed (feet stand for the height). */
function textOf(form: BodyForm, field: FormField): string {
  if (field === 'height') return form.units === 'metric' ? form.heightCm : form.heightFt;
  if (field === 'weight') return form.weight;
  if (field === 'braSize') return form.braSize;
  return form.overrides[field];
}

/** The record without this key, or with it when there's a value. */
function put<T extends object, K extends keyof T>(record: T, key: K, value: T[K] | undefined): T {
  const { [key]: _, ...rest } = record;
  return (value === undefined ? rest : { ...rest, [key]: value }) as T;
}

/** The record with one field as typed. Emptied takes it out; half-typed or out of range leaves the record alone. */
export function withField(record: BodyRecord, form: BodyForm, field: FormField): BodyRecord {
  const empty = textOf(form, field).trim() === '';
  if (!empty && fieldErrors(form)[field]) return record;

  let value: number | BodyOverrides['braSize'];
  if (field === 'braSize') {
    const bra = parseBraSize(form.braSize, form.braSystem);
    value = bra.ok ? bra.value : undefined;
  } else {
    value = valueOf(form, field);
  }
  if (!empty && value === undefined) return record;

  if (field === 'height') return put(record, 'heightCm', value as number | undefined);
  if (field === 'weight') return put(record, 'weightKg', value as number | undefined);
  const overrides = put<BodyOverrides, keyof BodyOverrides>(record.overrides ?? {}, field === 'braSize' ? 'braSize' : `${field}Cm`, value);
  return put(record, 'overrides', Object.keys(overrides).length > 0 ? overrides : undefined);
}

/** `switchUnits`, except that a wrong number stays as typed: it was probably meant in the other unit. */
export function switchKeepingWrong(form: BodyForm, units: UnitSystem, wrong: FieldErrors = fieldErrors(form)): BodyForm {
  const next = switchUnits(form, units);
  if (next === form) return form;
  const overrides = { ...next.overrides };
  for (const field of OVERRIDE_FIELDS) if (wrong[field]) overrides[field] = form.overrides[field];
  return {
    ...next,
    overrides,
    ...(wrong.height ? { heightCm: textOf(form, 'height'), heightFt: textOf(form, 'height'), heightIn: '' } : {}),
    ...(wrong.weight ? { weight: form.weight } : {}),
  };
}
