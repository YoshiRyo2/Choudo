import { describe, expect, it } from 'vitest';
import { braSizeProblemText, EMPTY_FORM, inputToForm, parseNumber, switchUnits, type BodyForm } from './bodyForm';
import { DEFAULT_UNITS } from '../state/stored';

const metric: BodyForm = { ...EMPTY_FORM, bodyType: 'mens', heightCm: '176', weight: '85' };

it('a new visitor starts on women’s clothes and ft/lb', () => {
  expect(EMPTY_FORM.bodyType).toBe('womens');
  expect(DEFAULT_UNITS).toBe('imperial');
});

describe('parseNumber', () => {
  it('reads numbers, commas and blanks', () => {
    expect(parseNumber(' 82.5 ')).toBe(82.5);
    expect(parseNumber('82,5')).toBe(82.5);
    expect(parseNumber('')).toBeUndefined();
    expect(parseNumber('abc')).toBeUndefined();
  });
});

describe('other units', () => {
  it('switching units keeps the body the same (within rounding)', () => {
    // Imperial height is shown to the nearest half inch, so allow up to ~1 cm drift.
    const back = switchUnits(switchUnits(metric, 'imperial'), 'metric');
    expect(Math.abs(Number(back.heightCm) - 176)).toBeLessThanOrEqual(1);
    expect(Math.abs(Number(back.weight) - 85)).toBeLessThanOrEqual(0.1);
  });

  // Half-filled: each field converts on its own, nothing typed is lost.
  it('keeps a height typed before the weight', () => {
    const next = switchUnits({ ...EMPTY_FORM, heightCm: '170' }, 'imperial');
    expect(next).toMatchObject({ units: 'imperial', heightFt: '5', heightIn: '7', weight: '' });
  });

  it('keeps a weight and tape numbers typed before the height', () => {
    const next = switchUnits(
      { ...EMPTY_FORM, units: 'imperial', weight: '150', overrides: { ...EMPTY_FORM.overrides, waist: '32' } },
      'metric',
    );
    expect(next).toMatchObject({ units: 'metric', heightCm: '', weight: '68', overrides: { waist: '81.3' } });
  });

  it('keeps text it cannot read as typed', () => {
    const next = switchUnits({ ...metric, overrides: { ...EMPTY_FORM.overrides, hips: 'abc' } }, 'imperial');
    expect(next.overrides.hips).toBe('abc');
  });
});

describe('bra size', () => {
  const womens: BodyForm = { ...metric, bodyType: 'womens' };

  it('says why it can’t read a bra size', () => {
    const form = { ...womens, braSize: '34Q' };
    expect(braSizeProblemText(form)).toMatch(/^Q isn't a US cup size/);
    expect(braSizeProblemText({ ...womens, braSize: '' })).toBeUndefined();
    expect(braSizeProblemText({ ...metric, braSize: '34Q' })).toBeUndefined(); // ignored for men's
  });

  it('shows with its letters, and stays when switching units', () => {
    const input = { heightCm: 165, weightKg: 60, bodyType: 'womens' as const, overrides: { braSize: { band: 32, cup: 'E', system: 'uk' as const } } };
    const form = inputToForm(input, 'metric');
    expect(form.braSize).toBe('32E');
    expect(form.braSystem).toBe('uk');
    expect(switchUnits({ ...womens, braSize: '36B' }, 'imperial').braSize).toBe('36B');
  });
});
