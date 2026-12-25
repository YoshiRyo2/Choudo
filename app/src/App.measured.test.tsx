// @vitest-environment jsdom
import './ui/test/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { enterBody } from './ui/test/body';
import { arriveAtApp, browserForward, historySettled } from './ui/test/browserHistory';
import { goToFittingRoom } from './ui/test/fittingRoom';
import { measuredGarment } from '@choudo/core/ui-logic/state/measured';
import { STORAGE_KEYS, type FitTestRecord, type StoredMeasured } from '@choudo/core/ui-logic/state/stored';

const HEIGHT_WEIGHT = { heightCm: 178, weightKg: 75, bodyType: 'mens' };
const stored = <T,>(key: string): T => JSON.parse(localStorage.getItem(key)!) as T;

function storedTee(tester = 'T01', piece = 1): StoredMeasured {
  const r = measuredGarment(
    { tester, piece, type: 'tee', sizing: 'mens', size: 'M', stretch: 'none', measurements: { chest: 52, length: 70, sleeve: 20, shoulder: 46 } },
    '2026-12-01',
  );
  if (!r.ok) throw new Error('bad fixture');
  return { garment: r.garment, tester, savedAt: '2026-12-01T10:00:00.000Z' };
}

function openFittingRoom({ testMode = true, body = HEIGHT_WEIGHT as object, measured = [] as StoredMeasured[] } = {}) {
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(body));
  localStorage.setItem(STORAGE_KEYS.units, JSON.stringify('metric'));
  localStorage.setItem(STORAGE_KEYS.testMode, JSON.stringify(testMode));
  localStorage.setItem(STORAGE_KEYS.measured, JSON.stringify(measured));
  render(<App />);
  goToFittingRoom();
}

const sheet = () => screen.getByRole('dialog');
const type = (label: string | RegExp, value: string) => {
  const field = within(sheet()).getByLabelText(label);
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
};
const fieldLabels = () =>
  [...within(sheet()).getByRole('group', { name: 'Measurements, laid flat' }).querySelectorAll('label')].map((l) => l.textContent);

/** Puts a result on the Fit test panel: just right for each question, kept size M. */
function recordResult() {
  const panel = screen.getByRole('region', { name: 'Test mode' });
  for (const group of within(panel).getAllByRole('group')) {
    const options = within(group).getAllByRole('radio');
    fireEvent.click(options.find((o) => (o as HTMLInputElement).value === 'just-right' || (o as HTMLInputElement).value === 'M') ?? options[0]!);
  }
  fireEvent.click(within(panel).getByRole('button', { name: 'Save result' }));
}

describe('a measured garment in Test mode', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('shows nothing with Test mode off, not even a stored measured garment', () => {
    openFittingRoom({ testMode: false, measured: [storedTee()] });
    expect(screen.queryByRole('button', { name: 'Add a measured garment' })).toBeNull();
    expect(screen.queryByText('T01 · piece 1 · Tee')).toBeNull();
    expect(screen.queryByText('Measured')).toBeNull();
  });

  it('asks the right measurements for each type', () => {
    openFittingRoom();
    fireEvent.click(screen.getByRole('button', { name: 'Add a measured garment' }));
    expect(fieldLabels()).toEqual(['Chest', 'Length', 'Waist (optional)', 'Sleeve (optional)', 'Shoulder (optional)']);
    expect(within(sheet()).getByText('Lay it flat. Armpit seam to armpit seam, straight across.')).toBeTruthy();
    fireEvent.change(within(sheet()).getByLabelText('Type'), { target: { value: 'jeans' } });
    expect(fieldLabels()).toEqual(['Waist', 'Inseam', 'Hips (optional)', 'Thigh (optional)', 'Front rise (optional)', 'Leg opening (optional)']);
    fireEvent.change(within(sheet()).getByLabelText('Type'), { target: { value: 'skirt' } });
    expect(within(sheet()).getByText('From the top of the waistband straight down to the hem.')).toBeTruthy();
  });

  it('shows a field’s problem only after it’s left, and the catalogue’s problems under their fields', () => {
    openFittingRoom();
    fireEvent.click(screen.getByRole('button', { name: 'Add a measured garment' }));
    const chest = within(sheet()).getByLabelText('Chest');
    fireEvent.focus(chest);
    expect(within(sheet()).queryByText('Enter the chest.')).toBeNull();
    fireEvent.blur(chest);
    expect(within(sheet()).getByText('Enter the chest.')).toBeTruthy();

    type('Tester', 'T01');
    type('Size on the tag', 'M');
    type('Chest', '20');
    type('Length', '70');
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Save garment' }));
    const message = within(sheet()).getByText('A 20 cm chest is outside what a tee usually measures (37.5–85 cm flat). Check the chest.');
    expect(within(sheet()).getByLabelText('Chest').getAttribute('aria-describedby')).toContain(message.id);
    expect(stored<unknown[]>(STORAGE_KEYS.measured)).toEqual([]);
  });

  it('saves in cm from inches, puts the garment on the mannequin, and records a fair result with height and weight only', () => {
    openFittingRoom();
    fireEvent.click(screen.getByRole('button', { name: 'Add a measured garment' }));
    // Save looks unavailable until the required fields are in.
    expect(within(sheet()).getByRole('button', { name: 'Save garment' }).getAttribute('aria-disabled')).toBe('true');
    type('Tester', 'T01');
    type('Size on the tag', 'M');
    fireEvent.click(within(sheet()).getByRole('radio', { name: 'in' }));
    type('Chest', '20.5');
    type('Length', '27.5');
    expect(within(sheet()).getByRole('button', { name: 'Save garment' }).getAttribute('aria-disabled')).toBe('false');
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Save garment' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    const [entry] = stored<StoredMeasured[]>(STORAGE_KEYS.measured);
    expect(entry!.garment.sizes[0]!.measurements).toEqual({ chest: 52.1, length: 69.9 });
    expect(entry!.garment.source).toMatchObject({ tier: 'E', handMeasured: true });
    // On the mannequin, in its one size, tagged in the carousel.
    expect(document.querySelector('.fitting__name')?.textContent).toBe('T01 · piece 1 · Tee');
    expect(stored<{ topId: string; topSize: string }>(STORAGE_KEYS.outfit)).toMatchObject({ topId: 'measured-t01-1', topSize: 'M' });
    expect(screen.getAllByText('Measured').length).toBeGreaterThan(0);
    expect(within(screen.getByRole('region', { name: 'Fit' })).getByText(/^Fair confidence/)).toBeTruthy();

    recordResult();
    const [record] = stored<FitTestRecord[]>(STORAGE_KEYS.fitTests);
    expect(record).toMatchObject({ garmentId: 'measured-t01-1', tester: 'T01', size: 'M' });
    expect(record!.prediction).toMatchObject({ confidence: 'fair', confidenceReason: 'estimated-body', garmentSource: 'measured' });
  });

  it('records a good result when every girth the size needs was typed into the body', () => {
    openFittingRoom({ body: { ...HEIGHT_WEIGHT, overrides: { chestCm: 100 } }, measured: [storedTee()] });
    fireEvent.click(screen.getByRole('button', { name: /T01 · piece 1 · Tee/ }));
    expect(within(screen.getByRole('region', { name: 'Fit' })).getByText(/^Good confidence/)).toBeTruthy();
    recordResult();
    const [record] = stored<FitTestRecord[]>(STORAGE_KEYS.fitTests);
    expect(record!.prediction).toMatchObject({ confidence: 'good', confidenceReason: 'own-measurements', garmentSource: 'measured' });
  });

  it('deletes a measured garment only after a named confirmation', () => {
    openFittingRoom({ measured: [storedTee(), storedTee('T01', 2)] });
    const panel = screen.getByRole('region', { name: 'Measured garments' });
    const [first] = within(panel).getAllByRole('button', { name: 'Delete' });
    fireEvent.click(first!);
    expect(stored<unknown[]>(STORAGE_KEYS.measured)).toHaveLength(2);
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete T01 · piece 1?' }));
    expect(stored<StoredMeasured[]>(STORAGE_KEYS.measured).map((e) => e.garment.id)).toEqual(['measured-t01-2']);
  });

  it('starts the next tester after a named confirmation, keeping garments and results', async () => {
    await arriveAtApp();
    localStorage.setItem(STORAGE_KEYS.fitStyle, JSON.stringify('regular'));
    localStorage.setItem(STORAGE_KEYS.anchor, JSON.stringify({ kind: 'measured', chestFlatCm: 53, lengthCm: 74 }));
    openFittingRoom({ measured: [storedTee()] });
    fireEvent.click(screen.getByRole('button', { name: /T01 · piece 1 · Tee/ }));
    recordResult();
    fireEvent.click(screen.getByRole('button', { name: 'Start next tester' }));
    expect(localStorage.getItem(STORAGE_KEYS.body)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear body, fit style and fit reference?' }));
    expect(localStorage.getItem(STORAGE_KEYS.body)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.fitStyle)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.anchor)).toBeNull();
    expect(stored<unknown[]>(STORAGE_KEYS.measured)).toHaveLength(1);
    expect(stored<unknown[]>(STORAGE_KEYS.fitTests)).toHaveLength(1);
    // The next tester starts from the first look.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Know your size before you buy.');
    expect(screen.queryByRole('navigation')).toBeNull();
    await historySettled();
    // The last tester's Fitting room is gone for good.
    await browserForward();
    await historySettled();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Know your size before you buy.');
    enterBody(170, 70);
    await historySettled();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your size, shop by shop.');
    goToFittingRoom();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Fitting room');
  });

  it('skips a damaged stored entry and still shows the rest', () => {
    openFittingRoom({ measured: [{ garment: { id: 'broken' } } as unknown as StoredMeasured, storedTee()] });
    expect(screen.getByRole('button', { name: /T01 · piece 1 · Tee/ })).toBeTruthy();
  });
});
