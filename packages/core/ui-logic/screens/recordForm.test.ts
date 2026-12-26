import { describe, expect, it } from 'vitest';
import type { BodyRecord, WornSize } from '../../domain/sizes';
import { feetInchesToCm, inToCm, lbToKg } from '../../domain/units';
import { recordToForm, inUnits, withField } from './recordForm';

const HER: BodyRecord = { bodyType: 'womens' };
const WORN: WornSize[] = [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }];

describe('recordToForm', () => {
  it('leaves blank what she hasn’t given', () => {
    const form = recordToForm(HER, 'imperial');
    expect([form.heightFt, form.heightIn, form.heightCm, form.weight, form.braSize]).toEqual(['', '', '', '', '']);
    expect(recordToForm({ ...HER, heightCm: 165 }, 'metric')).toMatchObject({ heightCm: '165', weight: '' });
    expect(recordToForm({ ...HER, weightKg: 60 }, 'metric')).toMatchObject({ heightCm: '', weight: '60' });
  });

  it('fills in the rest in her units', () => {
    const record: BodyRecord = {
      bodyType: 'mens',
      heightCm: 177.8,
      weightKg: 80,
      overrides: { chestCm: 101.6, inseamCm: 81.28 },
    };
    expect(recordToForm(record, 'imperial')).toMatchObject({
      heightFt: '5',
      heightIn: '10',
      weight: '176.4',
      bodyType: 'mens',
      overrides: { chest: '40', waist: '', hips: '', inseam: '32' },
    });
  });
});

describe('withField', () => {
  const typed = (record: BodyRecord, patch: Partial<ReturnType<typeof recordToForm>>, units: 'metric' | 'imperial' = 'imperial') => ({
    ...recordToForm(record, units),
    ...patch,
  });

  it('keeps one typed field, in cm and kg, and everything else as it was', () => {
    const record = { ...HER, weightKg: 60.123, worn: WORN };
    expect(withField(record, typed(record, { heightFt: '5', heightIn: '5' }), 'height')).toEqual({ ...record, heightCm: feetInchesToCm(5, 5) });
    expect(withField(HER, typed(HER, { weight: '143' }), 'weight')).toEqual({ ...HER, weightKg: lbToKg(143) });
    const form = recordToForm(HER, 'imperial');
    expect(withField(HER, { ...form, overrides: { ...form.overrides, inseam: '30' } }, 'inseam')).toEqual({ ...HER, overrides: { inseamCm: inToCm(30) } });
  });

  it('takes an emptied field out', () => {
    const record: BodyRecord = { ...HER, heightCm: 165, weightKg: 60, overrides: { inseamCm: 76 } };
    const empty = recordToForm(HER, 'metric');
    expect(withField(record, empty, 'height')).toEqual({ ...HER, weightKg: 60, overrides: { inseamCm: 76 } });
    expect(withField(record, empty, 'weight')).toEqual({ ...HER, heightCm: 165, overrides: { inseamCm: 76 } });
    expect(withField(record, empty, 'inseam')).toEqual({ ...HER, heightCm: 165, weightKg: 60 });
  });

  it('never keeps a half-typed or impossible number: the last good one stays', () => {
    const record: BodyRecord = { ...HER, weightKg: 65 };
    expect(withField(record, typed(record, { weight: '14' }), 'weight')).toBe(record);
    expect(withField(record, typed(record, { weight: '1.2.3' }), 'weight')).toBe(record);
  });

  it('feet without inches are half a height, until she says they’re feet sharp', () => {
    const record: BodyRecord = { ...HER, heightCm: 170 };
    const half = typed(HER, { heightFt: '5' });
    expect(withField(HER, half, 'height')).toBe(HER);
    expect(withField(record, half, 'height')).toBe(record);
    expect(withField(record, half, 'height', { feetSharp: true })).toEqual({ ...HER, heightCm: feetInchesToCm(5, 0) });
    expect(withField(HER, typed(HER, { heightFt: '5', heightIn: '0' }), 'height')).toEqual({ ...HER, heightCm: feetInchesToCm(5, 0) });
    expect(withField(HER, typed(HER, { heightCm: '165' }, 'metric'), 'height')).toEqual({ ...HER, heightCm: 165 });
  });

  it('reads a bra size with its letters', () => {
    const form = typed(HER, { braSize: '34dd', braSystem: 'uk' });
    expect(withField(HER, form, 'braSize')).toEqual({ ...HER, overrides: { braSize: { band: 34, cup: 'DD', system: 'uk' } } });
    expect(withField(HER, { ...form, braSize: '34' }, 'braSize')).toBe(HER);
    const kept = withField(HER, form, 'braSize');
    expect(withField(kept, { ...form, braSize: '' }, 'braSize')).toEqual(HER);
  });
});

describe('inUnits', () => {
  it('shows the record’s numbers in the new units, and leaves as typed one that only makes sense there', () => {
    const record = { ...HER, weightKg: lbToKg(143) };
    const form = { ...recordToForm(record, 'imperial'), heightFt: '165' };
    expect(inUnits(record, form, 'metric', ['height'])).toMatchObject({ units: 'metric', heightCm: '165', weight: '64.9' });
  });

  it('a number only rounding put out of range reads back exactly', () => {
    const record = { ...HER, overrides: { hipsCm: 180 } };
    const form = recordToForm(record, 'imperial');
    expect(form.overrides.hips).toBe('70.9');
    expect(inUnits(record, form, 'metric', []).overrides.hips).toBe('180');
  });

  it('does the same for a measurement and a weight, and back to feet', () => {
    const metric = { ...recordToForm(HER, 'metric'), heightCm: '5', weight: '15' };
    expect(inUnits(HER, metric, 'imperial', ['height', 'weight'])).toMatchObject({ heightFt: '5', heightIn: '', weight: '15' });
    const record = { ...HER, overrides: { waistCm: inToCm(33) } };
    const form = recordToForm(record, 'imperial');
    const wide = { ...form, overrides: { ...form.overrides, chest: '101' } };
    expect(inUnits(record, wide, 'metric', ['chest']).overrides).toMatchObject({ chest: '101', waist: '83.8' });
  });

  it('a bra size has no units: it stays as typed', () => {
    const form = { ...recordToForm(HER, 'imperial'), braSize: '34', braSystem: 'uk' as const };
    expect(inUnits(HER, form, 'metric', [])).toMatchObject({ braSize: '34', braSystem: 'uk' });
  });
});
