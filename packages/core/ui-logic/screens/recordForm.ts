/**
 * The saved record as a form's text, and typed text back into the record one field at a time, so
 * a field nobody touched keeps its exact number. For the forms where any detail may be missing
 * (the height page and the men's form, on the website and the phone). Pure.
 */

import { parseBraSize, type BodyOverrides } from '../../domain/body';
import type { BodyRecord } from '../../domain/sizes';
import type { UnitSystem } from '../state/stored';
import { fieldErrors, valueOf, type FormField } from './bodyFieldErrors';
import { inputToForm, OVERRIDE_FIELDS, type BodyForm } from './bodyForm';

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

/** 5 ft and no inches yet: not a height, unless she says it's 5 ft sharp. */
export const isHalfHeight = (form: BodyForm): boolean =>
  form.units === 'imperial' && form.heightFt.trim() !== '' && form.heightIn.trim() === '';

/**
 * The record with one field as typed. Emptied takes it out; half-typed (feet without inches too, unless
 * `feetSharp`) or out of range leaves the record alone.
 */
export function withField(record: BodyRecord, form: BodyForm, field: FormField, { feetSharp = false } = {}): BodyRecord {
  if (field === 'height' && isHalfHeight(form) && !feetSharp) return record;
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

/**
 * The form in other units: the record's numbers read again, so none drifts, except that `keep` stays as
 * typed (a number that was wrong was probably meant in the other unit).
 */
export function inUnits(record: BodyRecord, form: BodyForm, units: UnitSystem, keep: readonly FormField[]): BodyForm {
  if (form.units === units) return form;
  const next = recordToForm(record, units);
  const overrides = { ...next.overrides };
  for (const field of OVERRIDE_FIELDS) if (keep.includes(field)) overrides[field] = form.overrides[field];
  const height = textOf(form, 'height');
  return {
    ...next,
    overrides,
    braSize: form.braSize,
    braSystem: form.braSystem,
    ...(keep.includes('height') ? { heightCm: height, heightFt: height, heightIn: '' } : {}),
    ...(keep.includes('weight') ? { weight: form.weight } : {}),
  };
}
