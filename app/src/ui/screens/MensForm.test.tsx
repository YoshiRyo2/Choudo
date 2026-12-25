// @vitest-environment jsdom
import '../test/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { feetInchesToCm, inToCm, lbToKg } from '@choudo/core/domain/units';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { MensForm } from './MensForm';

const HERS: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
const HIS: BodyRecord = { bodyType: 'mens', heightCm: 177.8, weightKg: 80.123, overrides: { chestCm: 101.6, inseamCm: 81.28 } };

function open(record: BodyRecord, { units = 'imperial' as UnitSystem, testMode = true } = {}) {
  const onSave = vi.fn<(record: BodyRecord) => void>();
  const onWomens = vi.fn<(record: BodyRecord) => void>();
  const onReference = vi.fn();
  function App() {
    const [kept, setKept] = useState(record);
    const [shown, setShown] = useState(units);
    return (
      <MensForm
        record={kept}
        units={shown}
        onSave={(next) => {
          onSave(next);
          setKept(next);
        }}
        onUnitsChange={setShown}
        onWomens={onWomens}
        extras={{
          reference: { line: 'No fit reference yet.', isSet: false, onChange: onReference, onRemove: () => {} },
          onAbout: () => {},
          testMode: testMode ? { on: false, onChange: () => {} } : undefined,
        }}
      />
    );
  }
  render(<App />);
  return { onSave, onWomens, onReference };
}
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const names = () => screen.getAllByRole('textbox').map((el) => el.closest('label')!.textContent);
const buttons = () => screen.getAllByRole('button').map((b) => b.textContent);
const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const MEASURES = ['Feet', 'Inches', 'Pounds', 'Chest, in', 'Waist, in', 'Hips, in'];

it('a first visit has the form, the unit switch and the way back, nothing more', () => {
  open({ bodyType: 'womens' });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your height, weight and measurements.');
  expect(screen.getByText('Our six shop charts are women’s.')).toBeTruthy();
  expect(names()).toEqual(MEASURES);
  expect(buttons()).toEqual(['Save', 'Shop women’s clothes']);
  expect(screen.getByRole('radio', { name: 'cm, kg' })).toBeTruthy();
});

describe('Save', () => {
  it('needs a height and a weight, and goes to the first one missing', () => {
    const { onSave } = open({ bodyType: 'womens', heightCm: 177.8 });
    tap('Save');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Enter your height and weight to continue.');
    expect(document.activeElement).toBe(field('Pounds'));
    type('Pounds', '176');
    expect(screen.queryByRole('alert')).toBeNull();
    tap('Save');
    expect(onSave).toHaveBeenCalledWith({ bodyType: 'mens', heightCm: 177.8, weightKg: lbToKg(176) });
  });

  it('stays, says it’s saved until the next change, and keeps the sizes she wears', () => {
    const { onSave } = open(HERS);
    type('Feet', '5');
    type('Inches', '10');
    type('Pounds', '176');
    type('Chest, in', '40');
    tap('Save');
    expect(onSave).toHaveBeenCalledWith({
      bodyType: 'mens',
      worn: HERS.worn,
      heightCm: feetInchesToCm(5, 10),
      weightKg: lbToKg(176),
      overrides: { chestCm: inToCm(40) },
    });
    expect(screen.getByRole('status').textContent).toBe('Saved on this device.');
    type('Waist, in', '33');
    expect(screen.getByRole('status').textContent).toBe('Stays on this device.');
  });

  it('waits for an impossible number to be fixed', () => {
    const { onSave } = open(HIS);
    type('Chest, in', '4');
    tap('Save');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Chest should be 24–71 in.');
    expect(document.activeElement).toBe(field('Chest, in'));
  });

  it('leaves a number nobody touched exactly as it was', () => {
    const { onSave } = open(HIS);
    type('Waist, in', '33');
    tap('Save');
    expect(onSave).toHaveBeenCalledWith({ ...HIS, overrides: { ...HIS.overrides, waistCm: inToCm(33) } });
  });
});

describe('once saved', () => {
  it('opens filled in, with the inseam and the rest at the foot', () => {
    open(HIS);
    expect(names()).toEqual([...MEASURES, 'Inseam, in']);
    expect([field('Feet').value, field('Inches').value, field('Chest, in').value, field('Inseam, in').value]).toEqual(['5', '10', '40', '32']);
    expect(buttons()).toEqual(['Save', 'Shop women’s clothes', 'Add a tee you like', 'About Choudo']);
    expect(screen.getByRole('checkbox', { name: /^Test mode/ })).toBeTruthy();
  });

  it('has no Test mode on the public site', () => {
    open(HIS, { testMode: false });
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('keeps good typing when leaving for the fit reference', () => {
    const { onSave, onReference } = open(HIS);
    type('Waist, in', '33');
    tap('Add a tee you like');
    expect(onSave).toHaveBeenCalledWith({ ...HIS, overrides: { ...HIS.overrides, waistCm: inToCm(33) } });
    expect(onReference).toHaveBeenCalledOnce();
  });
});

it('the switch to women’s keeps what was typed', () => {
  const { onSave, onWomens } = open(HERS);
  type('Feet', '5');
  type('Inches', '5');
  type('Hips, in', '39');
  tap('Shop women’s clothes');
  expect(onSave).not.toHaveBeenCalled();
  expect(onWomens).toHaveBeenCalledWith({ ...HERS, heightCm: feetInchesToCm(5, 5), overrides: { hipsCm: inToCm(39) } });
});
