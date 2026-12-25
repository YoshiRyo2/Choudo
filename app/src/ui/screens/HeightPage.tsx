import type { BodyRecord } from '@choudo/core/domain/sizes';
import { hasSizes } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { BodyExtras, type BodyExtrasProps } from './yourSize/BodyExtras';
import { BraSize, FieldsNote, HeightAndWeight, InseamHint, Measurement, UnitSwitch } from './yourSize/BodyFields';
import { useBodyForm } from './yourSize/useBodyForm';

interface HeightPageProps {
  record: BodyRecord;
  units: UnitSystem;
  /** Opened from a page that has sizes: a bra size, an inseam and the rest can be added too. */
  adding: boolean;
  /** Every good number as it's typed, so leaving by the browser's Back keeps it. */
  onChange: (record: BodyRecord) => void;
  onUnitsChange: (units: UnitSystem) => void;
  /** Back to Your size. */
  onDone: () => void;
  onMens: () => void;
  extras: BodyExtrasProps;
}

/** Height and weight, for a woman who doesn't know her measurements or wants a surer answer. */
export function HeightPage({ record, units, adding, onChange, onUnitsChange, onDone, onMens, extras }: HeightPageProps) {
  const state = useBodyForm(record, units, (draft) => onChange(draft));

  return (
    <main className="your-size">
      <p className="wordmark your-size__wordmark">choudo</p>
      <h1 className="your-size__headline">{adding ? 'Add height, weight or bra size.' : 'Use your height and weight.'}</h1>

      <form
        ref={state.element}
        className="body-fields"
        noValidate
        onKeyDown={state.enterHeight}
        onSubmit={(e) => {
          e.preventDefault();
          if (!state.check()) return;
          state.finish();
          onDone();
        }}
      >
        <HeightAndWeight state={state} />
        {adding && (
          <>
            <div className="girths">
              <BraSize state={state} />
              <Measurement state={state} field="inseam" />
            </div>
            <InseamHint />
          </>
        )}
        <FieldsNote state={state}>
          <p>Stays on this device.</p>
        </FieldsNote>

        {hasSizes(state.finished) && (
          <button type="submit" className="button button--primary body-fields__submit your-size__fill">
            See my sizes
          </button>
        )}
        <div className="body-fields__links">
          <button type="button" className="your-size__link" onClick={onDone}>
            Back
          </button>
          <button type="button" className="your-size__link" onClick={onMens}>
            Shop men’s clothes
          </button>
        </div>
        <UnitSwitch
          units={units}
          onChange={(to) => {
            state.switchTo(to);
            onUnitsChange(to);
          }}
        />
      </form>
      {adding && <BodyExtras {...extras} />}
    </main>
  );
}
