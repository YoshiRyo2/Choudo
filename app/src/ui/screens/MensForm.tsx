import { useState } from 'react';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { valueOf } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import { hasSizes } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { BodyExtras, type BodyExtrasProps } from './yourSize/BodyExtras';
import { FieldsNote, HeightAndWeight, InseamHint, Measurement, UnitSwitch } from './yourSize/BodyFields';
import { useBodyForm } from './yourSize/useBodyForm';

interface MensFormProps {
  /** Women's until the form is saved: nothing here changes it before that. */
  record: BodyRecord;
  units: UnitSystem;
  /** The record as a men's one: on Save, and once it's saved, with each good number as it's typed. The form stays on show. */
  onSave: (record: BodyRecord) => void;
  onUnitsChange: (units: UnitSystem) => void;
  /** Back to women's clothes, with what was typed. */
  onWomens: (record: BodyRecord) => void;
  extras: BodyExtrasProps;
}

/** Men's clothes: height, weight and measurements in one form, which is the Your size tab once it's saved. */
export function MensForm({ record, units, onSave, onUnitsChange, onWomens, extras }: MensFormProps) {
  const saved = record.bodyType === 'mens' && hasSizes(record);
  const state = useBodyForm({ ...record, bodyType: 'mens' }, units, (next, whole) => {
    if (saved && whole) onSave(next);
  });
  const { form, draft } = state;
  const [asked, setAsked] = useState(false);
  /** What was last saved, to say so until something changes. */
  const [kept, setKept] = useState<BodyRecord | null>(null);
  const missing = (['height', 'weight'] as const).find((field) => valueOf(form, field) === undefined);

  function save() {
    setAsked(true);
    if (!state.check()) return;
    if (missing) {
      state.focus(missing);
      return;
    }
    setAsked(false);
    const next = state.finish();
    setKept(next);
    onSave(next);
  }

  return (
    <main className="your-size">
      <p className="wordmark your-size__wordmark">choudo</p>
      <h1 className="your-size__headline">Your height, weight and measurements.</h1>
      <div className="your-size__lead">
        <p>Our six shop charts are women’s.</p>
      </div>

      <form
        ref={state.element}
        className="body-fields"
        noValidate
        onKeyDown={state.enterHeight}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <HeightAndWeight state={state} />
        <div role="group" aria-label="Your measurements" className="girths">
          <Measurement state={state} field="chest" />
          <Measurement state={state} field="waist" />
          <Measurement state={state} field="hips" />
        </div>
        <FieldsNote state={state} problem={asked && missing ? 'Enter your height and weight to continue.' : undefined}>
          <p role="status">{kept === draft ? 'Saved on this device.' : 'Stays on this device.'}</p>
        </FieldsNote>

        <button type="submit" className="button button--primary body-fields__submit">
          Save
        </button>
        <div className="body-fields__links">
          <button type="button" className="your-size__link" onClick={() => onWomens({ ...draft, bodyType: 'womens' })}>
            Shop women’s clothes
          </button>
          <UnitSwitch
            units={units}
            onChange={(to) => {
              state.switchTo(to);
              onUnitsChange(to);
            }}
          />
        </div>
        {saved && (
          <>
            <div className="girths body-fields__inseam">
              <Measurement state={state} field="inseam" />
            </div>
            <InseamHint />
          </>
        )}
      </form>
      {saved && <BodyExtras {...extras} />}
    </main>
  );
}
