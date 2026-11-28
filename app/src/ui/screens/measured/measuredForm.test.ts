import { describe, expect, it } from 'vitest';
import { checkDraft, draftInput, emptyDraft, fieldError, isoDay, readNumber, requiredFilled, switchUnit, type MeasuredDraft } from './measuredForm';

const tee = (patch: Partial<MeasuredDraft> = {}): MeasuredDraft => ({
  ...emptyDraft('T01', 1, 'cm'),
  size: 'M',
  values: { chest: '52', length: '70' },
  ...patch,
});

describe('readNumber', () => {
  it('reads numbers, a comma as the decimal point, and tells empty from not a number', () => {
    expect(readNumber('52')).toBe(52);
    expect(readNumber(' 20,5 ')).toBe(20.5);
    expect(readNumber('.5')).toBe(0.5);
    expect(readNumber('')).toBeNull();
    expect(readNumber(undefined)).toBeNull();
    expect(readNumber('52cm')).toBeNaN();
  });
});

describe('inches', () => {
  it('converts to cm with one decimal for the garment', () => {
    const input = draftInput(tee({ unit: 'in', values: { chest: '20.5', length: '27.5' } }));
    expect(input.measurements).toEqual({ chest: 52.1, length: 69.9 });
  });

  it('switching units converts what was typed', () => {
    const inches = switchUnit(tee(), 'in');
    expect(inches.values).toEqual({ chest: '20.5', length: '27.6' });
    expect(switchUnit(inches, 'cm').values).toEqual({ chest: '52.1', length: '70.1' });
    expect(switchUnit(tee({ values: { chest: 'abc' } }), 'in').values).toEqual({ chest: 'abc' });
  });
});

describe('fieldError', () => {
  it('asks for empty required fields, never empty optional ones', () => {
    const d = tee({ values: {} });
    expect(fieldError(d, 'chest')).toBe('Enter the chest.');
    expect(fieldError(d, 'sleeve')).toBeNull();
    expect(fieldError({ ...d, size: '' }, 'size')).toBe('Enter the size on the tag, like M or 8.');
    expect(fieldError({ ...d, piece: '0' }, 'piece')).toMatch(/whole number/);
    expect(fieldError({ ...d, color: 'red' }, 'color')).toMatch(/hex code/);
  });

  it('asks for a number in the form’s unit', () => {
    expect(fieldError(tee({ values: { chest: 'x' } }), 'chest')).toBe('Enter the chest as a number, like 52.');
    expect(fieldError(tee({ unit: 'in', values: { chest: 'x' } }), 'chest')).toBe('Enter the chest as a number, like 20.5.');
  });
});

describe('requiredFilled', () => {
  it('needs the tester, piece, size and the type’s required measurements', () => {
    expect(requiredFilled(tee())).toBe(true);
    expect(requiredFilled(tee({ tester: ' ' }))).toBe(false);
    expect(requiredFilled(tee({ size: '' }))).toBe(false);
    expect(requiredFilled(tee({ values: { chest: '52' } }))).toBe(false);
    // Jeans need the waist and inseam instead.
    expect(requiredFilled(tee({ type: 'jeans' }))).toBe(false);
    expect(requiredFilled(tee({ type: 'jeans', values: { waist: '41', inseam: '81' } }))).toBe(true);
  });
});

describe('checkDraft', () => {
  it('gives the garment for a good draft', () => {
    const r = checkDraft(tee(), '2026-12-01');
    expect(r.ok && r.garment.id).toBe('measured-t01-1');
  });

  it('gives the form’s own problems first, then the catalogue’s', () => {
    expect(checkDraft(tee({ size: '' }), '2026-12-01')).toEqual({ ok: false, problems: [{ field: 'size', text: 'Enter the size on the tag, like M or 8.' }] });
    const r = checkDraft(tee({ values: { chest: '20', length: '70' } }), '2026-12-01');
    expect(r.ok ? null : r.problems[0]?.field).toBe('chest');
  });

  it('dates in local time', () => {
    expect(isoDay(new Date(2026, 11, 1, 23, 30))).toBe('2026-12-01');
  });
});
