import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { feetInchesToCm, inToCm, lbToKg } from '@choudo/core/domain/units';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { field, forgetField, leave, next, text, type } from '@/tests/typing';

import { MensForm } from './mens-form';

const HERS: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
const HIS: BodyRecord = { bodyType: 'mens', heightCm: 177.8, weightKg: 80.123, overrides: { chestCm: 101.6, inseamCm: 81.28 } };
const [SAVED, STAYS] = ['Saved on this device.', 'Stays on this device.'] as const;

const onSave = jest.fn<void, [BodyRecord]>();
const onWomens = jest.fn<void, [BodyRecord]>();
let change: (to: Partial<{ record: BodyRecord; units: UnitSystem }>) => Promise<void>;

function Route({ start, saved }: { start: BodyRecord; saved: boolean }) {
  const [at, setAt] = useState({ record: start, units: 'imperial' as UnitSystem });
  change = (to) => act(() => setAt((now) => ({ ...now, ...to })));
  return (
    <MensForm
      record={at.record}
      saved={saved}
      units={at.units}
      onSave={(record) => {
        onSave(record);
        setAt((now) => ({ ...now, record }));
      }}
      onUnitsChange={(units) => setAt((now) => ({ ...now, units }))}
      onWomens={onWomens}
      extras={{ reference: { line: 'None yet.', isSet: false, onChange: () => {}, onRemove: () => {} }, onAbout: () => {} }}
    />
  );
}
const open = (start: BodyRecord, saved = start.bodyType === 'mens') => render(<Route start={start} saved={saved} />);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const status = () => (screen.queryByText(SAVED) ? SAVED : screen.queryByText(STAYS) ? STAYS : null);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  forgetField();
});
afterEach(() => jest.useRealTimers());

test('before it’s saved: six numbers, Save, the way back to women’s, nothing more', async () => {
  await open(HERS);
  expect(screen.getByRole('header', { name: 'Your height, weight and measurements.' })).toBeTruthy();
  expect(screen.getByText('Our six shop charts are women’s.')).toBeTruthy();
  for (const name of ['Feet', 'Inches', 'Pounds', 'Chest, inches', 'Waist, inches', 'Hips, inches']) expect(field(name)).toBeTruthy();
  expect(screen.queryByLabelText('Inseam, inches')).toBeNull();
  expect(screen.queryByText('Your fit reference')).toBeNull();
  expect(status()).toBe(STAYS);
});

test('Save needs a height and a weight', async () => {
  await open(HERS);
  await type('Feet', '5');
  await type('Inches', '10');
  await press('Save');
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByText('Enter your height and weight to continue.')).toBeTruthy();
  await type('Pounds', '165');
  expect(screen.queryByText('Enter your height and weight to continue.')).toBeNull();
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockClear();
  await press('Save');
  expect(onSave.mock.calls).toEqual([[{ bodyType: 'mens', worn: HERS.worn, heightCm: feetInchesToCm(5, 10), weightKg: lbToKg(165) }]]);
  expect(status()).toBe(SAVED);
  expect(announce).toHaveBeenCalledWith(SAVED, { queue: true });
});

test('Save waits for an impossible number to be fixed', async () => {
  await open(HIS);
  await type('Chest, inches', '4');
  await press('Save');
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByText('Chest should be 24–71 in.')).toBeTruthy();
});

describe('once it’s saved', () => {
  test('filled in, with the inseam and the rest at the foot', async () => {
    await open(HIS);
    expect(['Feet', 'Inches', 'Chest, inches', 'Inseam, inches'].map(text)).toEqual(['5', '10', '40', '32']);
    expect(screen.getByRole('header', { name: 'Your fit reference' })).toBeTruthy();
    expect(status()).toBe(SAVED);
  });

  test('each good number is kept as it’s typed; the line says so while nothing waits', async () => {
    await open(HIS);
    await type('Chest, inches', '4');
    expect([onSave.mock.calls.length, status()]).toEqual([0, STAYS]);
    await type('Chest, inches', '44');
    expect(onSave).toHaveBeenLastCalledWith({ ...HIS, overrides: { ...HIS.overrides, chestCm: inToCm(44) } });
    expect(status()).toBe(SAVED);
    await type('Chest, inches', '');
    expect(status()).toBe(STAYS);
    await leave();
    expect(onSave).toHaveBeenLastCalledWith({ ...HIS, overrides: { inseamCm: 81.28 } });
    expect(status()).toBe(SAVED);
  });

  test('a height being typed over never leaves the record without one', async () => {
    await open(HIS);
    await type('Inches', '');
    await type('Feet', '');
    await leave();
    await type('Feet', '6');
    await type('Chest, inches', '44');
    await leave();
    expect([onSave.mock.calls.length, status()]).toEqual([0, STAYS]);
    await type('Inches', '1');
    expect(onSave).toHaveBeenLastCalledWith({ ...HIS, heightCm: feetInchesToCm(6, 1), overrides: { ...HIS.overrides, chestCm: inToCm(44) } });
  });

  test('from the weight, Next goes through the measurements', async () => {
    await open(HIS);
    await type('Pounds', '180');
    await next('chest', 'Chest, inches');
    await next('waist', 'Waist, inches');
    await next('hips', 'Hips, inches');
    await next('inseam', 'Inseam, inches');
    expect(screen.queryByText(/^Next/)).toBeNull();
  });

  test('units changed on another tab: his numbers in them, and nothing saved', async () => {
    await open(HIS);
    await change({ units: 'metric' });
    expect(text('Chest, centimetres')).toBe('101.6');
    expect(onSave).not.toHaveBeenCalled();
  });
});

test('the switch to women’s keeps what was typed and the sizes she wears, not half a height', async () => {
  await open(HERS);
  await type('Feet', '5');
  await type('Hips, inches', '39');
  await press('Shop women’s clothes');
  expect(onSave).not.toHaveBeenCalled();
  expect(onWomens.mock.calls).toEqual([[{ ...HERS, overrides: { hipsCm: inToCm(39) } }]]);
});
