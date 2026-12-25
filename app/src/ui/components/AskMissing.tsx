import { useEffect, useId, useRef, useState } from 'react';
import type { PieceKind } from '@choudo/core/domain/links';
import { shopBody, tellSize, type BodyRecord, type Need } from '@choudo/core/domain/sizes';
import { fieldErrors, forgetIfFixed, reveal, shownErrors, type FormField } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { BodyForm, OverrideField } from '@choudo/core/ui-logic/screens/bodyForm';
import { recordToForm, withField } from '@choudo/core/ui-logic/screens/recordForm';
import { askMissing } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import { columns } from '../screens/yourSize/ShopRow';
import '../screens/YourSize.css';
import './AskMissing.css';
import { FieldError } from './NumberInput';

const NAME = { chest: 'Chest', waist: 'Waist', hips: 'Hips' } as const;

/** A number counts once she stops typing for this long. */
const PAUSE_MS = 700;

interface AskMissingProps {
  /** The kind of piece on show, and what it can't be sized without. */
  kind: PieceKind;
  need: Need;
  record: BodyRecord;
  units: UnitSystem;
  onChange: (record: BodyRecord) => void;
}

/**
 * Stands where a piece's size would be until we know enough: her other size at a shop she named, or the
 * measurements. Either is saved with the rest of her details, and whatever shows this can then size the piece.
 */
export function AskMissing({ kind, need, record, units, onChange }: AskMissingProps) {
  const { heading, pick, fields } = askMissing(kind, need, shopBody(record));
  const [form, setForm] = useState(() => recordToForm(record, units));
  const [revealed, setRevealed] = useState<ReadonlySet<FormField>>(() => new Set());
  // One tap can both save a typed number (its field loses focus) and pick a size: each must see the other's change.
  const latest = useRef(record);
  latest.current = record;
  /** Typed and not saved yet. */
  const pending = useRef<OverrideField | null>(null);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();
  useEffect(() => () => clearTimeout(pause.current), []);

  const shown = shownErrors(fieldErrors(form), revealed);

  function save(next: BodyRecord) {
    latest.current = next;
    onChange(next);
  }
  /** Saves the number typed in a field: nothing for a wrong one, and an emptied field only when she has left it. */
  function saveField(field: OverrideField, from: BodyForm, left: boolean) {
    const emptied = from.overrides[field].trim() === '';
    if (emptied && !left) return;
    pending.current = null;
    const before = latest.current;
    const next = withField(before, from, field);
    if (next.overrides?.[`${field}Cm`] === before.overrides?.[`${field}Cm`]) return;
    if (!emptied) track('measurement-typed');
    save(next);
  }
  function type(field: OverrideField, typed: string) {
    const next = { ...form, overrides: { ...form.overrides, [field]: typed.replace(/[^\d.,]/g, '') } };
    setForm(next);
    setRevealed((r) => forgetIfFixed(r, field, fieldErrors(next)));
    pending.current = field;
    clearTimeout(pause.current);
    pause.current = setTimeout(() => saveField(field, next, false), PAUSE_MS);
  }
  function leave(field: OverrideField) {
    setRevealed((r) => reveal(r, [field]));
    if (pending.current !== field) return;
    clearTimeout(pause.current);
    saveField(field, form, true);
  }

  return (
    <div role="group" aria-labelledby={`${id}-heading`} className="ask-missing">
      <p id={`${id}-heading`} className="ask-missing__heading">
        {heading}
      </p>
      {pick && (
        <div className="shop-row__sizes" style={{ gridTemplateColumns: `repeat(${columns(pick.sizes.length)}, minmax(0, 1fr))` }}>
          {pick.sizes.map(({ size, label }) => (
            <button
              key={size}
              type="button"
              onClick={() => {
                track('worn-size-added');
                save(tellSize(latest.current, { shop: pick.shop, kind: pick.kind, size, fit: 'right' }));
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="girths">
        {fields.map((field) => (
          <label key={field} className="girths__field">
            {field === 'chest' && record.bodyType === 'womens' ? 'Bust' : NAME[field]}, {form.units === 'metric' ? 'cm' : 'in'}
            <input
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              value={form.overrides[field]}
              onChange={(e) => type(field, e.target.value)}
              onBlur={() => leave(field)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') leave(field);
              }}
              aria-invalid={shown[field] ? true : undefined}
              aria-describedby={shown[field] ? `${id}-${field}` : undefined}
            />
          </label>
        ))}
      </div>
      {fields.map((field) => shown[field] && <FieldError key={field} id={`${id}-${field}`} message={shown[field]} />)}
    </div>
  );
}
