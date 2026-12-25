import type { BodyMeasure } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { girthField } from '@choudo/core/ui-logic/screens/yourSize';
import { FieldError } from '../../components/NumberInput';
import { errorId, LineField } from './BodyFields';
import type { Girths } from './useGirths';
import { GIRTH_FIELDS, type GirthField } from './useTypedGirths';

const GIRTHS: Record<GirthField, { measure: BodyMeasure; name: string }> = {
  chest: { measure: 'bust', name: 'Bust' },
  waist: { measure: 'waist', name: 'Waist' },
  hips: { measure: 'hips', name: 'Hips' },
};

/** Bust, waist and hips: her own number, or our estimate in its place. */
export function GirthFields({ state, body }: { state: Girths; body: ShopBody }) {
  const { form, shown } = state;
  const unit = form.units === 'metric' ? 'cm' : 'in';
  return (
    <>
      <div role="group" aria-label="Your measurements" className="girths">
        {GIRTH_FIELDS.map((field) => {
          const { measure, name } = GIRTHS[field];
          const text = form.overrides[field];
          const estimate = text === '' ? girthField(measure, body, form.units).estimate : null;
          return (
            <LineField
              key={field}
              state={state}
              field={field}
              label={
                <>
                  {name}
                  {estimate && ' est.'}, {unit}
                  {estimate && <span className="visually-hidden"> (our estimate: {estimate})</span>}
                </>
              }
              value={text}
              placeholder={estimate ?? undefined}
              patch={(typed) => ({ overrides: { ...form.overrides, [field]: typed } })}
              onEnter={() => state.enter(field)}
            />
          );
        })}
      </div>
      {GIRTH_FIELDS.map(
        (field) =>
          shown[field] && (
            <div key={field} className="girths__error">
              <FieldError id={errorId(field)} message={shown[field]} />
              {state.offersCm(field) && (
                <button
                  type="button"
                  className="your-size__link"
                  onClick={() => {
                    state.useCm();
                    // The button goes; the number stays in hand.
                    state.focus(field);
                  }}
                >
                  Use cm
                </button>
              )}
            </div>
          ),
      )}
    </>
  );
}
