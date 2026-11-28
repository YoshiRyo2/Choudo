import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { GARMENT_SIZINGS, type GarmentSizing, type GarmentType, type SeedGarment } from '@choudo/core/domain/garments';
import {
  MEASURED_STRETCHES,
  MEASURED_TYPE_LABEL,
  measuredFields,
  measuredTypeGroups,
  nextPiece,
  type MeasuredStretch,
} from '@choudo/core/ui-logic/state/measured';
import type { StoredMeasured } from '@choudo/core/ui-logic/state/stored';
import { Sheet } from '../../components/Sheet';
import {
  checkDraft,
  draftFields,
  emptyDraft,
  fieldError,
  isoDay,
  requiredFilled,
  switchUnit,
  type DraftField,
  type DraftProblem,
  type FormUnit,
  type MeasuredDraft,
} from './measuredForm';
import './MeasuredSheet.css';

interface MeasuredSheetProps {
  /** Garments measured so far: the next piece number comes from them. */
  list: readonly StoredMeasured[];
  /** The Fit test panel's last tester. */
  defaultTester: string;
  defaultUnit: FormUnit;
  onSave: (entry: StoredMeasured) => void;
  onClose: () => void;
}

const SIZING_TEXT: Record<GarmentSizing, string> = { womens: "Women's", mens: "Men's", unisex: 'Unisex' };
const STRETCH_TEXT: Record<MeasuredStretch, string> = { none: 'None', some: 'Some', high: 'A lot' };
const SWATCHES: readonly [string, string][] = [
  ['#9a9a9a', 'Grey'],
  ['#1f1f1f', 'Black'],
  ['#f4f4f2', 'White'],
  ['#1f3a5f', 'Navy'],
  ['#b33a3a', 'Red'],
  ['#3f6b4a', 'Green'],
  ['#c8b48a', 'Beige'],
];

/** Test mode: enter a garment just measured flat, in its one size. */
export function MeasuredSheet({ list, defaultTester, defaultUnit, onSave, onClose }: MeasuredSheetProps) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<MeasuredDraft>(() => emptyDraft(defaultTester, nextPiece(list, defaultTester), defaultUnit));
  const [pieceEdited, setPieceEdited] = useState(false);
  // Blur-first: a field shows its message only once it's been left, and hides it while it's being fixed.
  const [touched, setTouched] = useState<ReadonlySet<DraftField>>(new Set());
  const [editing, setEditing] = useState<DraftField | null>(null);
  // Problems the catalogue's checks found on Save, by field; a field's clears when it changes.
  const [problems, setProblems] = useState<DraftProblem[]>([]);

  const ready = requiredFilled(draft);
  const fields = measuredFields(draft.type);
  const unit = draft.unit;

  const change = (field: DraftField | 'type' | null, next: MeasuredDraft) => {
    setDraft(next);
    if (field) setProblems((ps) => ps.filter((p) => p.field !== field));
  };
  const messageFor = (field: DraftField | 'type'): string | null => {
    if (field === editing) return null;
    const own = field !== 'type' && touched.has(field) ? fieldError(draft, field) : null;
    return own ?? problems.find((p) => p.field === field)?.text ?? null;
  };
  const events = (field: DraftField) => ({
    onFocus: () => setEditing(field),
    onBlur: () => {
      setEditing(null);
      setTouched((t) => new Set(t).add(field));
    },
  });
  const errorId = (field: string) => `${id}-${field}-error`;
  const aria = (field: DraftField) => {
    const message = messageFor(field);
    return { 'aria-invalid': message ? true : undefined, 'aria-describedby': message ? errorId(field) : undefined };
  };

  function setTester(tester: string) {
    // The piece number follows the tester until it's typed over.
    change('tester', { ...draft, tester, piece: pieceEdited ? draft.piece : String(nextPiece(list, tester)) });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = checkDraft(draft, isoDay(new Date()));
    if (result.ok) {
      onSave({ garment: result.garment as SeedGarment, tester: draft.tester.trim(), savedAt: new Date().toISOString() });
      return;
    }
    setTouched(new Set(draftFields(draft)));
    setEditing(null);
    setProblems(result.problems);
    // Take the user to the first field with a problem.
    const first = draftFields(draft).find((f) => result.problems.some((p) => p.field === f));
    const el = first ? form.current?.querySelector<HTMLElement>(`[data-field="${first}"]`) : null;
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
      // Focusing hides a message while it's being fixed; keep this one showing.
      setEditing(null);
    }
  }

  const general = problems.filter((p) => !p.field);

  return (
    <Sheet title="Add a measured garment" kicker="Test mode" onClose={onClose}>
      <form ref={form} className="measured-form" onSubmit={submit} noValidate>
        <p className="measured-form__intro">Measure the tester’s own piece laid flat, in the size on its tag.</p>

        <div className="measured-form__row">
          <Field id={`${id}-tester`} label="Tester" message={messageFor('tester')} errorId={errorId('tester')}>
            <input
              id={`${id}-tester`}
              data-field="tester"
              value={draft.tester}
              onChange={(e) => setTester(e.target.value)}
              placeholder="T01"
              autoComplete="off"
              required
              data-autofocus={draft.tester === '' ? true : undefined}
              {...events('tester')}
              {...aria('tester')}
            />
          </Field>
          <Field id={`${id}-piece`} label="Piece" message={messageFor('piece')} errorId={errorId('piece')}>
            <input
              id={`${id}-piece`}
              data-field="piece"
              inputMode="numeric"
              value={draft.piece}
              onChange={(e) => {
                setPieceEdited(true);
                change('piece', { ...draft, piece: e.target.value });
              }}
              autoComplete="off"
              required
              {...events('piece')}
              {...aria('piece')}
            />
          </Field>
        </div>

        <Field id={`${id}-type`} label="Type" message={messageFor('type')} errorId={errorId('type')}>
          <select
            id={`${id}-type`}
            data-field="type"
            value={draft.type}
            onChange={(e) => change('type', { ...draft, type: e.target.value as GarmentType })}
          >
            {measuredTypeGroups().map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.types.map((t) => (
                  <option key={t} value={t}>
                    {MEASURED_TYPE_LABEL[t]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>

        <Choices
          legend="Sizing"
          name={`${id}-sizing`}
          options={GARMENT_SIZINGS.map((s) => [s, SIZING_TEXT[s]])}
          value={draft.sizing}
          onChange={(sizing) => change(null, { ...draft, sizing })}
        />

        <div className="measured-form__row">
          <Field id={`${id}-size`} label="Size on the tag" message={messageFor('size')} errorId={errorId('size')}>
            <input
              id={`${id}-size`}
              data-field="size"
              value={draft.size}
              onChange={(e) => change('size', { ...draft, size: e.target.value })}
              placeholder="M"
              autoComplete="off"
              required
              data-autofocus={draft.tester !== '' ? true : undefined}
              {...events('size')}
              {...aria('size')}
            />
          </Field>
          <Field id={`${id}-brand`} label="Brand (optional)">
            <input
              id={`${id}-brand`}
              value={draft.brand}
              onChange={(e) => change(null, { ...draft, brand: e.target.value })}
              placeholder="Tester’s closet"
              autoComplete="off"
            />
          </Field>
        </div>

        <Choices
          legend="Stretch"
          name={`${id}-stretch`}
          options={MEASURED_STRETCHES.map((s) => [s, STRETCH_TEXT[s]])}
          value={draft.stretch}
          onChange={(stretch) => change(null, { ...draft, stretch })}
        />

        <fieldset className="measured-form__colour">
          <legend>Colour (optional)</legend>
          <div className="measured-form__swatches">
            {SWATCHES.map(([hex, name]) => (
              <button
                key={hex}
                type="button"
                className="measured-form__swatch"
                style={{ background: hex }}
                aria-label={name}
                aria-pressed={draft.color.toLowerCase() === hex}
                onClick={() => change('color', { ...draft, color: hex })}
              />
            ))}
            <label className="visually-hidden" htmlFor={`${id}-color`}>
              Colour hex code
            </label>
            <input
              id={`${id}-color`}
              data-field="color"
              className="measured-form__hex num"
              value={draft.color}
              onChange={(e) => change('color', { ...draft, color: e.target.value })}
              autoComplete="off"
              spellCheck={false}
              {...events('color')}
              {...aria('color')}
            />
          </div>
          {messageFor('color') && (
            <p id={errorId('color')} className="field-error">
              {messageFor('color')}
            </p>
          )}
        </fieldset>

        <Choices
          legend="Units"
          name={`${id}-unit`}
          options={[
            ['cm', 'cm'],
            ['in', 'in'],
          ]}
          value={unit}
          onChange={(u) => change(null, switchUnit(draft, u))}
        />

        <fieldset className="measured-form__measurements">
          <legend>Measurements, laid flat</legend>
          {fields.map((f) => (
            <Field
              key={f.key}
              id={`${id}-${f.key}`}
              label={f.required ? f.label : `${f.label} (optional)`}
              hint={f.hint}
              message={messageFor(f.key)}
              errorId={errorId(f.key)}
            >
              <div className="measured-form__number">
                <input
                  id={`${id}-${f.key}`}
                  data-field={f.key}
                  className="num"
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft.values[f.key] ?? ''}
                  onChange={(e) => change(f.key, { ...draft, values: { ...draft.values, [f.key]: e.target.value } })}
                  required={f.required}
                  {...events(f.key)}
                  {...aria(f.key)}
                  aria-describedby={[`${id}-${f.key}-hint`, aria(f.key)['aria-describedby']].filter(Boolean).join(' ')}
                />
                <span aria-hidden="true">{unit}</span>
              </div>
            </Field>
          ))}
        </fieldset>

        <div className="measured-form__actions">
          {/* Never a dead button: with something missing, a click shows what. */}
          <button type="submit" className="button button--primary" aria-disabled={!ready}>
            Save garment
          </button>
          <button type="button" className="button button--quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
        {general.length > 0 && (
          <div role="alert" className="measured-form__general">
            {general.map((p) => (
              <p key={p.text} className="field-error">
                {p.text}
              </p>
            ))}
          </div>
        )}
      </form>
    </Sheet>
  );
}

function Field({
  id,
  label,
  hint,
  message,
  errorId,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  message?: string | null;
  errorId?: string;
  children: ReactNode;
}) {
  return (
    <div className={`measured-field${message ? ' is-invalid' : ''}`}>
      <label htmlFor={id} className="measured-field__label">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="measured-field__hint">
          {hint}
        </p>
      )}
      {children}
      {message && (
        <p id={errorId} className="field-error">
          {message}
        </p>
      )}
    </div>
  );
}

function Choices<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="test-choices">
      <legend>{legend}</legend>
      <div className="test-choices__row">
        {options.map(([v, text]) => (
          <label key={v} className={`test-choice${v === value ? ' is-selected' : ''}`}>
            <input type="radio" name={name} value={v} checked={v === value} onChange={() => onChange(v)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
