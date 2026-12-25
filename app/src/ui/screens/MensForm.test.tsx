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

  const withHers: BodyRecord = { ...HIS, worn: HERS.worn };

  it('keeps each good number as it’s typed, never a half-typed one, with everything else', () => {
    const { onSave } = open(withHers);
    type('Chest, in', '4');
    expect(onSave).not.toHaveBeenCalled();
    type('Chest, in', '44');
    expect(onSave).toHaveBeenLastCalledWith({ ...withHers, overrides: { ...HIS.overrides, chestCm: inToCm(44) } });
  });

  it('takes an emptied field out only once he leaves it', () => {
    const { onSave } = open(HIS);
    type('Chest, in', '');
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.blur(field('Chest, in'));
    expect(onSave).toHaveBeenLastCalledWith({ ...HIS, overrides: { inseamCm: 81.28 } });
  });

  it('feet with no inches wait for Save, and hold nothing else up', () => {
    const { onSave } = open(HIS);
    type('Inches', '');
    fireEvent.blur(field('Inches'));
    expect(onSave).not.toHaveBeenCalled();
    type('Chest, in', '44');
    const chest = { ...HIS, overrides: { ...HIS.overrides, chestCm: inToCm(44) } };
    expect(onSave).toHaveBeenLastCalledWith(chest);
    tap('Save');
    expect(onSave).toHaveBeenLastCalledWith({ ...chest, heightCm: feetInchesToCm(5, 0) });
    expect(screen.getByRole('status').textContent).toBe('Saved on this device.');
    fireEvent.blur(field('Inches'));
    expect(screen.getByRole('status').textContent).toBe('Saved on this device.');
  });

  it('or for Enter in the blank Inches; in Feet it goes there', () => {
    const { onSave } = open(HIS);
    type('Inches', '');
    fireEvent.keyDown(field('Feet'), { key: 'Enter' });
    expect(document.activeElement).toBe(field('Inches'));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.keyDown(field('Inches'), { key: 'Enter' });
    expect(onSave).toHaveBeenLastCalledWith({ ...HIS, heightCm: feetInchesToCm(5, 0) });
  });

  it('cleared and typed again, a half-typed number never takes the saved one out', () => {
    const { onSave } = open(withHers);
    type('Chest, in', '4');
    type('Chest, in', '');
    type('Chest, in', '4');
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.blur(field('Chest, in'));
    expect(onSave).not.toHaveBeenCalled();
    // With another good number, the chest is still his.
    type('Waist, in', '33');
    expect(onSave).toHaveBeenLastCalledWith({ ...withHers, overrides: { ...HIS.overrides, waistCm: inToCm(33) } });
    type('Chest, in', '');
    fireEvent.blur(field('Chest, in'));
    expect(onSave).toHaveBeenLastCalledWith({ ...withHers, overrides: { inseamCm: 81.28, waistCm: inToCm(33) } });
  });

  it('Save with a field just cleared, and still in it, says it’s saved', () => {
    const { onSave } = open(withHers);
    type('Chest, in', '');
    fireEvent.submit(field('Chest, in').closest('form')!);
    expect(onSave).toHaveBeenLastCalledWith({ ...withHers, overrides: { inseamCm: 81.28 } });
    expect(screen.getByRole('status').textContent).toBe('Saved on this device.');
    fireEvent.blur(field('Chest, in'));
    expect(screen.getByRole('status').textContent).toBe('Saved on this device.');
  });

  it.each(['', '1'])('waits while the weight is “%s”, then keeps it all', (weight) => {
    const { onSave } = open(HIS);
    type('Pounds', weight);
    fireEvent.blur(field('Pounds'));
    type('Chest, in', '44');
    fireEvent.blur(field('Chest, in'));
    expect(onSave).not.toHaveBeenCalled();
    type('Pounds', '180');
    expect(onSave).toHaveBeenLastCalledWith({ ...HIS, weightKg: lbToKg(180), overrides: { ...HIS.overrides, chestCm: inToCm(44) } });
  });

  /** His height typed over: emptied and left, then feet with no inches yet. */
  function halfHeight() {
    type('Inches', '');
    type('Feet', '');
    fireEvent.blur(field('Feet'));
    type('Feet', '6');
    fireEvent.blur(field('Feet'));
  }

  it.each([
    ['Pounds', '190', { weightKg: lbToKg(190) }],
    ['Chest, in', '44', { overrides: { ...HIS.overrides, chestCm: inToCm(44) } }],
  ])('a height being typed over never leaves the record without one: %s waits for it', (name, value, typed) => {
    const { onSave } = open(HIS);
    halfHeight();
    type(name, value);
    fireEvent.blur(field(name));
    expect(onSave).not.toHaveBeenCalled();
    type('Inches', '1');
    expect(onSave).toHaveBeenLastCalledWith({ ...HIS, ...typed, heightCm: feetInchesToCm(6, 1) });
  });

  it('nor an emptied number while the height waits, a unit change, or Enter in the blank Inches without a weight', () => {
    const { onSave } = open(HIS);
    halfHeight();
    type('Chest, in', '');
    fireEvent.blur(field('Chest, in'));
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    type('Waist, cm', '84');
    fireEvent.click(screen.getByRole('radio', { name: 'ft, lb' }));
    expect(onSave).not.toHaveBeenCalled();
    type('Feet', '6');
    type('Pounds', '');
    fireEvent.blur(field('Pounds'));
    fireEvent.keyDown(field('Inches'), { key: 'Enter' });
    expect(onSave).not.toHaveBeenCalled();
    type('Pounds', '190');
    expect(onSave).toHaveBeenLastCalledWith({ ...HIS, heightCm: feetInchesToCm(6, 0), weightKg: lbToKg(190), overrides: { inseamCm: 81.28, waistCm: 84 } });
  });

  it('clearing the weight to type it again says nothing after a good Save', () => {
    open(HIS);
    tap('Save');
    type('Pounds', '');
    expect(screen.queryByRole('alert')).toBeNull();
    tap('Save');
    expect(screen.getByRole('alert').textContent).toBe('Enter your height and weight to continue.');
  });

  it('a chest at the limit, untouched, is neither faulted nor changed by a unit switch', () => {
    // 180 cm shows as 70.9 in, which reads back just over 180.
    const big: BodyRecord = { ...HIS, overrides: { chestCm: 180 } };
    const { onSave } = open(big);
    fireEvent.blur(field('Chest, in'));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(field('Chest, cm').value).toMatch(/^180/);
    expect(onSave).not.toHaveBeenCalled();
    tap('Save');
    expect(onSave).toHaveBeenLastCalledWith(big);
  });
});

it('the switch to women’s leaves out feet with no inches', () => {
  const { onWomens } = open(HERS);
  type('Feet', '5');
  tap('Shop women’s clothes');
  expect(onWomens).toHaveBeenCalledWith(HERS);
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
