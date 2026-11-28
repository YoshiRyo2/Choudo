import { useState } from 'react';
import { deleteMeasuredText, type ReadyMeasured } from '@choudo/core/ui-logic/state/measured';
import type { StoredMeasured } from '@choudo/core/ui-logic/state/stored';
import { ConfirmButton } from '../../components/ConfirmButton';
import { MeasuredSheet } from './MeasuredSheet';
import type { FormUnit } from './measuredForm';
import './MeasuredSheet.css';

interface MeasuredPanelProps {
  /** As stored (for the next piece number). */
  list: readonly StoredMeasured[];
  /** The checked ones, shown in the Fitting room. */
  ready: readonly ReadyMeasured[];
  defaultTester: string;
  defaultUnit: FormUnit;
  onSave: (entry: StoredMeasured) => void;
  onDelete: (garmentId: string) => void;
  /** Clear the body, the fit style and the fit reference for the next tester. */
  onNextTester: () => void;
}

/** Test mode: the garments measured in fit-test sessions, and the session's own buttons. */
export function MeasuredPanel({ list, ready, defaultTester, defaultUnit, onSave, onDelete, onNextTester }: MeasuredPanelProps) {
  const [adding, setAdding] = useState(false);
  return (
    <section className="test-panel measured-panel" aria-label="Measured garments">
      <h2 className="test-panel__title">Measured garments</h2>
      {ready.length > 0 ? (
        <ul className="measured-panel__list">
          {ready.map((m) => (
            <li key={m.garment.id} className="measured-panel__item">
              <span>
                {m.garment.name} <span className="num">({m.garment.sizes[0]?.label})</span>
              </span>
              <ConfirmButton label="Delete" confirmLabel={deleteMeasuredText(m.garment)} onConfirm={() => onDelete(m.garment.id)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="test-panel__what">None yet. Measure a tester’s own piece laid flat, then add it.</p>
      )}
      <div className="measured-panel__actions">
        <button type="button" className="button button--primary button--small" onClick={() => setAdding(true)}>
          Add a measured garment
        </button>
        <ConfirmButton
          className="button button--outline button--small"
          label="Start next tester"
          confirmLabel="Clear body, fit style and fit reference?"
          onConfirm={onNextTester}
        />
      </div>
      {adding && (
        <MeasuredSheet
          list={list}
          defaultTester={defaultTester}
          defaultUnit={defaultUnit}
          onClose={() => setAdding(false)}
          onSave={(entry) => {
            onSave(entry);
            setAdding(false);
          }}
        />
      )}
    </section>
  );
}
