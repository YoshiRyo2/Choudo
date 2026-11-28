/**
 * The "Add a measured garment" form's state, without React: what was typed, turned into
 * a MeasuredInput (cm, one decimal), and the message each field shows after it's left.
 * Test mode only (ui/screens/measured/MeasuredSheet.tsx).
 */

import { cmToIn, inToCm } from '@choudo/core/domain/units';
import type { GarmentSizing, GarmentType, MeasurementKey, SeedGarment } from '@choudo/core/domain/garments';
import {
  measuredFields,
  measuredGarment,
  MEASURED_DEFAULT_COLOR,
  type MeasuredInput,
  type MeasuredStretch,
} from '@choudo/core/ui-logic/state/measured';

export type FormUnit = 'cm' | 'in';

export interface MeasuredDraft {
  tester: string;
  piece: string;
  type: GarmentType;
  sizing: GarmentSizing;
  size: string;
  stretch: MeasuredStretch;
  brand: string;
  color: string;
  unit: FormUnit;
  /** As typed, in `unit`. */
  values: Partial<Record<MeasurementKey, string>>;
}

export const emptyDraft = (tester: string, piece: number, unit: FormUnit): MeasuredDraft => ({
  tester,
  piece: String(piece),
  type: 'tee',
  sizing: 'mens',
  size: '',
  stretch: 'none',
  brand: '',
  color: MEASURED_DEFAULT_COLOR,
  unit,
  values: {},
});

const round1 = (v: number) => Math.round(v * 10) / 10;

/** A typed number (a comma works as the decimal point), or null for empty, NaN for not a number. */
export function readNumber(text: string | undefined): number | null {
  const t = (text ?? '').trim().replace(',', '.');
  if (t === '') return null;
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN;
}

/** cm, one decimal, from a value typed in `unit`. */
export const toCm = (v: number, unit: FormUnit) => round1(unit === 'in' ? inToCm(v) : v);

/** Every typed value in the other unit (one decimal), so switching units keeps what was measured. */
export function switchUnit(draft: MeasuredDraft, unit: FormUnit): MeasuredDraft {
  if (unit === draft.unit) return draft;
  const values: MeasuredDraft['values'] = {};
  for (const [key, text] of Object.entries(draft.values) as [MeasurementKey, string][]) {
    const v = readNumber(text);
    values[key] = v === null || Number.isNaN(v) ? text : String(round1(unit === 'in' ? cmToIn(v) : inToCm(v)));
  }
  return { ...draft, unit, values };
}

/** What measuredGarment gets: numbers in cm. An unreadable number becomes NaN, which it rejects. */
export function draftInput(draft: MeasuredDraft): MeasuredInput {
  const measurements: MeasuredInput['measurements'] = {};
  for (const f of measuredFields(draft.type)) {
    const v = readNumber(draft.values[f.key]);
    if (v !== null) measurements[f.key] = Number.isNaN(v) ? NaN : toCm(v, draft.unit);
  }
  return {
    tester: draft.tester,
    piece: Number(draft.piece.trim()),
    type: draft.type,
    sizing: draft.sizing,
    size: draft.size,
    stretch: draft.stretch,
    color: draft.color.trim(),
    brand: draft.brand,
    measurements,
  };
}

/** Whether every field Save needs has something in it. */
export function requiredFilled(draft: MeasuredDraft): boolean {
  if (draft.tester.trim() === '' || draft.piece.trim() === '' || draft.size.trim() === '') return false;
  return measuredFields(draft.type).every((f) => !f.required || readNumber(draft.values[f.key]) !== null);
}

/** A form field: a measurement, or one of the garment's own fields. */
export type DraftField = MeasurementKey | 'tester' | 'piece' | 'size' | 'color';

/** The message a field shows once it's been left (null = fine). Empty optional fields are fine. */
export function fieldError(draft: MeasuredDraft, field: DraftField): string | null {
  if (field === 'tester') return draft.tester.trim() === '' ? 'Enter the tester, like T01.' : null;
  if (field === 'piece') return /^\s*[1-9]\d*\s*$/.test(draft.piece) ? null : 'Enter the piece as a whole number, 1 or more.';
  if (field === 'size') return draft.size.trim() === '' ? 'Enter the size on the tag, like M or 8.' : null;
  if (field === 'color') return /^#[0-9a-f]{6}$/i.test(draft.color.trim()) ? null : 'Enter the colour as a hex code, like #1f3a5f.';
  const spec = measuredFields(draft.type).find((f) => f.key === field);
  if (!spec) return null;
  const v = readNumber(draft.values[field]);
  const name = spec.label.toLowerCase();
  if (v === null) return spec.required ? `Enter the ${name}.` : null;
  if (Number.isNaN(v) || v <= 0) return `Enter the ${name} as a number, like ${draft.unit === 'in' ? '20.5' : '52'}.`;
  return null;
}

/** The fields in the order they're shown, for "focus the first problem". */
export function draftFields(draft: MeasuredDraft): DraftField[] {
  return ['tester', 'piece', 'size', 'color', ...measuredFields(draft.type).map((f) => f.key)];
}

export interface DraftProblem {
  field?: DraftField | 'type';
  text: string;
}

/** The form's own checks first (one per field), then the catalogue's on the garment. */
export function checkDraft(draft: MeasuredDraft, capturedOn: string): { ok: true; garment: SeedGarment } | { ok: false; problems: DraftProblem[] } {
  const own: DraftProblem[] = [];
  for (const f of draftFields(draft)) {
    const text = fieldError(draft, f);
    if (text) own.push({ field: f, text });
  }
  if (own.length > 0) return { ok: false, problems: own };
  return measuredGarment(draftInput(draft), capturedOn);
}

/** Today's date as YYYY-MM-DD, in local time. */
export function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
