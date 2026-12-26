import type { KeyboardEvent, ReactNode } from 'react';
import { ALL_FIELDS, type FormField } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { BodyForm, OverrideField } from '@choudo/core/ui-logic/screens/bodyForm';
import { overrideLabel } from '@choudo/core/ui-logic/screens/bodyText';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { FieldError } from '../../components/NumberInput';
import { SegmentedControl } from '../../components/SegmentedControl';
import { numberText } from '../../state/typing';
import type { BodyFormState } from './useBodyForm';
import '../YourSize.css';
import './BodyFields.css';

/** Each field's message has a fixed id, so its input can point at it: one of these forms is on show at a time. */
export const errorId = (field: FormField) => `body-${field}-error`;
const INSEAM_HINT = 'body-inseam-hint';

interface LineFieldProps {
  state: Pick<BodyFormState, 'shown' | 'edit' | 'leave'>;
  field: FormField;
  /** With its unit: "Chest, in". */
  label: ReactNode;
  value: string;
  patch: (text: string) => Partial<BodyForm>;
  /** A bra size: letters too. */
  text?: boolean;
  hintId?: string;
  placeholder?: string;
  onEnter?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

/** A number on a line, as on Your size. */
export function LineField({ state, field, label, value, patch, text, hintId, placeholder, onEnter }: LineFieldProps) {
  const wrong = state.shown[field] !== undefined;
  return (
    <label className="girths__field">
      {label}
      <input
        data-field={field}
        inputMode={text ? undefined : 'decimal'}
        autoCapitalize={text ? 'characters' : undefined}
        enterKeyHint="done"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          const typed = text ? e.target.value : numberText(e.target.value);
          state.edit(field, patch(typed), typed.trim() === '');
        }}
        onBlur={() => state.leave(field)}
        onKeyDown={onEnter && ((e) => e.key === 'Enter' && onEnter(e))}
        aria-invalid={wrong || undefined}
        aria-describedby={[wrong && errorId(field), hintId].filter(Boolean).join(' ') || undefined}
      />
    </label>
  );
}

export function HeightAndWeight({ state, heightOnly }: { state: BodyFormState; heightOnly?: boolean }) {
  const { form } = state;
  const metric = form.units === 'metric';
  return (
    <div role="group" aria-label={heightOnly ? 'Height' : 'Height and weight'} className="girths">
      {metric ? (
        <LineField state={state} field="height" label="Height, cm" value={form.heightCm} patch={(heightCm) => ({ heightCm })} />
      ) : (
        <>
          <LineField state={state} field="height" label="Feet" value={form.heightFt} patch={(heightFt) => ({ heightFt })} />
          <LineField state={state} field="height" label="Inches" value={form.heightIn} patch={(heightIn) => ({ heightIn })} />
        </>
      )}
      {!heightOnly && (
        <LineField state={state} field="weight" label={metric ? 'Weight, kg' : 'Pounds'} value={form.weight} patch={(weight) => ({ weight })} />
      )}
    </div>
  );
}

export function Measurement({ state, field }: { state: BodyFormState; field: OverrideField }) {
  const { form } = state;
  return (
    <LineField
      state={state}
      field={field}
      label={`${overrideLabel(field, form.bodyType)}, ${form.units === 'metric' ? 'cm' : 'in'}`}
      value={form.overrides[field]}
      patch={(text) => ({ overrides: { ...form.overrides, [field]: text } })}
      hintId={field === 'inseam' ? INSEAM_HINT : undefined}
    />
  );
}

export function BraSize({ state }: { state: BodyFormState }) {
  const { form } = state;
  return (
    <>
      <LineField state={state} field="braSize" label="Bra size" value={form.braSize} patch={(braSize) => ({ braSize })} text />
      <SegmentedControl
        label="Cup letters"
        value={form.braSystem}
        options={[
          { value: 'us', label: 'US' },
          { value: 'uk', label: 'UK' },
        ]}
        onChange={(braSystem) => state.edit('braSize', { braSystem })}
      />
    </>
  );
}

/** What the inseam is: her trousers' own, the usual guess, is a different number. */
export function InseamHint() {
  return (
    <p id={INSEAM_HINT} className="body-fields__hint">
      Inseam is from crotch to floor, no shoes.
    </p>
  );
}

/** One line under the fields: what's wrong, or else what's given. */
export function FieldsNote({ state, problem, children }: { state: BodyFormState; problem?: string; children: ReactNode }) {
  const wrong = ALL_FIELDS.filter((field) => state.shown[field]);
  return (
    <div className="body-fields__note">
      {wrong.map((field) => (
        <FieldError key={field} id={errorId(field)} message={state.shown[field]} />
      ))}
      <FieldError message={problem} />
      {wrong.length === 0 && !problem && children}
    </div>
  );
}

export function UnitSwitch({ units, onChange }: { units: UnitSystem; onChange: (units: UnitSystem) => void }) {
  return (
    <SegmentedControl
      label="Units"
      hideLabel
      value={units}
      options={[
        { value: 'metric', label: 'cm, kg' },
        { value: 'imperial', label: 'ft, lb' },
      ]}
      onChange={onChange}
    />
  );
}
