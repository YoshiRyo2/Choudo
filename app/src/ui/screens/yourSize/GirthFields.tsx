import { useEffect, useId, useRef, useState } from 'react';
import type { BodyMeasure } from '@choudo/core/domain/links';
import type { BodyRecord, ShopBody } from '@choudo/core/domain/sizes';
import { cmToIn, inToCm, round } from '@choudo/core/domain/units';
import { fieldErrors, forgetIfFixed, reveal, shownErrors, type FormField } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import { EMPTY_FORM, parseNumber, switchUnits, type BodyForm } from '@choudo/core/ui-logic/screens/bodyForm';
import { girthField } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { FieldError } from '../../components/NumberInput';

export type GirthKey = 'chestCm' | 'waistCm' | 'hipsCm';

interface Girth {
  field: 'chest' | 'waist' | 'hips';
  key: GirthKey;
  measure: BodyMeasure;
  name: string;
}
const GIRTHS: readonly Girth[] = [
  { field: 'chest', key: 'chestCm', measure: 'bust', name: 'Bust' },
  { field: 'waist', key: 'waistCm', measure: 'waist', name: 'Waist' },
  { field: 'hips', key: 'hipsCm', measure: 'hips', name: 'Hips' },
];

/** A number counts once she stops typing for this long. */
const PAUSE_MS = 700;

/** Her saved measurements as the form's text. */
function savedForm(record: BodyRecord, units: UnitSystem): BodyForm {
  const text = (cm: number | undefined) => (cm === undefined ? '' : String(round(units === 'metric' ? cm : cmToIn(cm), 1)));
  const { chestCm, waistCm, hipsCm } = record.overrides ?? {};
  return { ...EMPTY_FORM, units, overrides: { ...EMPTY_FORM.overrides, chest: text(chestCm), waist: text(waistCm), hips: text(hipsCm) } };
}

interface GirthFieldsProps {
  record: BodyRecord;
  body: ShopBody;
  units: UnitSystem;
  /** A valid number in cm, or undefined for an emptied field. */
  onSave: (key: GirthKey, cm: number | undefined) => void;
  /** Switches to cm, offered for a number that only makes sense in cm. Absent where the unit switch is on show. */
  onUseCm?: () => void;
}

/** Bust, waist and hips. Typed text stays here; only a valid number, or an emptied field once she leaves it, is saved. */
export function GirthFields({ record, body, units, onSave, onUseCm }: GirthFieldsProps) {
  const [form, setForm] = useState(() => savedForm(record, units));
  const [revealed, setRevealed] = useState<ReadonlySet<FormField>>(() => new Set());
  const inputs = useRef<Partial<Record<Girth['field'], HTMLInputElement | null>>>({});
  /** The field with typing not yet saved: one she only visits must not save its rounded number. */
  const edited = useRef<Girth['field'] | null>(null);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();
  useEffect(() => () => clearTimeout(pause.current), []);

  if (form.units !== units) setForm(switchUnits(form, units));

  const errors = fieldErrors(form);
  const shown = shownErrors(errors, revealed);

  /** Saves the field's number if it's a valid one; an emptied field only when she has left it. */
  function save({ field, key }: Girth, from: BodyForm, left: boolean) {
    const text = from.overrides[field];
    const value = parseNumber(text);
    if (value === undefined ? !left || text !== '' : fieldErrors(from)[field]) return;
    edited.current = null;
    onSave(key, value === undefined || from.units === 'metric' ? value : inToCm(value));
  }
  function type(girth: Girth, typed: string) {
    const text = typed.replace(/[^\d.,]/g, '');
    const next = { ...form, overrides: { ...form.overrides, [girth.field]: text } };
    setForm(next);
    setRevealed((r) => forgetIfFixed(r, girth.field, fieldErrors(next)));
    edited.current = girth.field;
    clearTimeout(pause.current);
    pause.current = setTimeout(() => save(girth, next, false), PAUSE_MS);
  }
  function leave(girth: Girth) {
    setRevealed((r) => reveal(r, [girth.field]));
    if (edited.current !== girth.field) return;
    clearTimeout(pause.current);
    save(girth, form, true);
  }

  /** The form in cm. Only a number that's right in inches is converted: any other stays as she typed it. */
  function inCm(): BodyForm {
    const metric = switchUnits(form, 'metric');
    const overrides = { ...metric.overrides };
    for (const { field } of GIRTHS) if (errors[field]) overrides[field] = form.overrides[field];
    return { ...metric, overrides };
  }
  function useCm(tapped: Girth, next: BodyForm) {
    const stillWrong = fieldErrors(next);
    const fixed = GIRTHS.filter(({ field }) => errors[field] && !stillWrong[field]);
    setForm(next);
    setRevealed((r) => fixed.reduce((left, { field }) => forgetIfFixed(left, field, stillWrong), r));
    onUseCm!();
    for (const girth of fixed) save(girth, next, true);
    // The button goes; the number stays in hand.
    inputs.current[tapped.field]?.focus();
  }

  const unit = units === 'metric' ? 'cm' : 'in';
  return (
    <>
      <div role="group" aria-label="Your measurements" className="girths">
        {GIRTHS.map((girth) => {
          const { field, measure, name } = girth;
          const text = form.overrides[field];
          const estimate = text === '' ? girthField(measure, body, units).estimate : null;
          return (
            <label key={field} className="girths__field">
              {name}
              {estimate && ' est.'}, {unit}
              {estimate && <span className="visually-hidden"> (our estimate: {estimate})</span>}
              <input
                ref={(el) => {
                  inputs.current[field] = el;
                }}
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                value={text}
                placeholder={estimate ?? undefined}
                onChange={(e) => type(girth, e.target.value)}
                onBlur={() => leave(girth)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') leave(girth);
                }}
                aria-invalid={shown[field] ? true : undefined}
                aria-describedby={shown[field] ? `${id}-${field}` : undefined}
              />
            </label>
          );
        })}
      </div>
      {GIRTHS.map((girth) => {
        const { field } = girth;
        if (!shown[field]) return null;
        const cm = units === 'imperial' && onUseCm ? inCm() : null;
        return (
          <div key={field} className="girths__error">
            <FieldError id={`${id}-${field}`} message={shown[field]} />
            {cm && !fieldErrors(cm)[field] && (
              <button type="button" className="your-size__link" onClick={() => useCm(girth, cm)}>
                Use cm
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
