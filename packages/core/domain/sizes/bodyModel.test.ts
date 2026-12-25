import { describe, expect, it } from 'vitest';
import { BODY_MEASUREMENT_KEYS, estimateBody, INPUT_LIMITS, LEG_KEYS, type BodyInput, type BraSize } from '../body';
import { bodyModel, modelNeeds, type BodyRecord, type WornSize } from './index';

const TOP_M: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const BOTTOMS_L: WornSize = { shop: 'edikted', kind: 'bottoms', size: 'L', fit: 'right' };
const BRA_34C: BraSize = { band: 34, cup: 'C', system: 'us' };
const TALL = { bodyType: 'womens', heightCm: 165.1 } as const;
const near = (cm: number | undefined, expected: number) => expect(Math.abs(cm! - expected), `${cm} is not ${expected}`).toBeLessThanOrEqual(0.05);

describe('bodyModel', () => {
  it('is today’s model for a body with a height and a weight', () => {
    const bodies: BodyInput[] = [
      { ...TALL, weightKg: 64.86 },
      { ...TALL, weightKg: 64.86, overrides: { chestCm: 90, waistCm: 72, inseamCm: 76 } },
      { ...TALL, weightKg: 64.86, overrides: { braSize: BRA_34C } },
      { bodyType: 'mens', heightCm: 178, weightKg: 75, overrides: { chestCm: 98 } },
    ];
    for (const body of bodies) {
      expect(bodyModel(body)).toStrictEqual(estimateBody(body));
      expect(bodyModel(body)).not.toHaveProperty('basis');
    }
  });

  it('works the weight back from her sizes and her height', () => {
    const model = bodyModel({ ...TALL, worn: [TOP_M, BOTTOMS_L] })!;
    near(model.measurements.weightKg, 63.36);
    near(model.measurements.chestCm, 88.3);
    near(model.measurements.hipsCm, 101);
    expect(model.sources).toMatchObject({ chestCm: 'estimated', hipsCm: 'estimated' });
    expect(model.basis).toEqual({
      chestCm: 'worn',
      hipsCm: 'worn',
      waistCm: 'height-and-worn',
      inseamCm: 'height-and-worn',
      ...Object.fromEntries(LEG_KEYS.map((k) => [k, 'height-and-worn'])),
      shoulderWidthCm: 'height',
      armLengthCm: 'height',
      torsoLengthCm: 'height',
    });
  });

  it('works it back from one of the two, which then estimates the other', () => {
    const model = bodyModel({ ...TALL, worn: [TOP_M] })!;
    near(model.measurements.weightKg, 60.01);
    expect(model.basis).toMatchObject({ chestCm: 'worn', hipsCm: 'height-and-worn' });
  });

  it('works it back from a tape measure', () => {
    const model = bodyModel({ ...TALL, overrides: { chestCm: 88.3 } })!;
    near(model.measurements.weightKg, 60.01);
    expect(model.sources.chestCm).toBe('entered');
    expect(model.basis).toMatchObject({ chestCm: 'measurements', hipsCm: 'height-and-measurements', thighCm: 'height-and-measurements' });
  });

  it('says measurements once one of them fed the weight', () => {
    const model = bodyModel({ ...TALL, overrides: { chestCm: 88.3, inseamCm: 76 }, worn: [BOTTOMS_L] })!;
    near(model.measurements.weightKg, 63.36);
    expect(model.basis).toMatchObject({ hipsCm: 'worn', waistCm: 'height-and-measurements', inseamCm: 'measurements' });
  });

  it('keeps a worked-back weight inside the limits', () => {
    expect(bodyModel({ ...TALL, overrides: { hipsCm: 60 } })!.measurements.weightKg).toBe(INPUT_LIMITS.weightKg.min);
  });

  it('uses the same mix as the shop charts when she gave height and weight too', () => {
    const model = bodyModel({ ...TALL, weightKg: 64.86, worn: [TOP_M] })!;
    near(model.measurements.chestCm, 89.01);
    expect(model.measurements.weightKg).toBe(64.86);
    expect(model.basis).toEqual({ chestCm: 'worn' });
  });

  it('takes her top size over a bra size, which still counts for the torso', () => {
    const model = bodyModel({ ...TALL, overrides: { braSize: BRA_34C }, worn: [TOP_M] })!;
    near(model.measurements.chestCm, 88.3);
    expect(model.basis?.chestCm).toBe('worn');
    expect(model.bra).toEqual({ bandIn: 34, cupIn: 3, setsBust: false });
  });

  it('a bust from a bra size doesn’t come through the weight', () => {
    const model = bodyModel({ ...TALL, overrides: { braSize: BRA_34C }, worn: [BOTTOMS_L] })!;
    near(model.measurements.chestCm, 37 * 2.54);
    near(model.measurements.weightKg, 66.7); // from the hips alone
    expect(model.bra?.setsBust).toBe(true);
    expect(model.basis?.chestCm).toBe('bra');
  });

  it('never uses a bra size kept from women’s clothes on a men’s body', () => {
    const mens = { bodyType: 'mens', heightCm: 178, weightKg: 75 } as const;
    expect(bodyModel({ ...mens, overrides: { waistCm: 80, braSize: BRA_34C }, worn: [TOP_M] })).toStrictEqual(
      estimateBody({ ...mens, overrides: { waistCm: 80 } }),
    );
  });

  it('has every measurement as a number', () => {
    const { measurements } = bodyModel({ ...TALL, worn: [BOTTOMS_L] })!;
    for (const key of BODY_MEASUREMENT_KEYS) expect(Number.isFinite(measurements[key]), key).toBe(true);
  });
});

describe('without enough for a model', () => {
  const cases: [string, BodyRecord, 'height' | 'height-and-weight'][] = [
    ['sizes without a height', { bodyType: 'womens', worn: [TOP_M] }, 'height'],
    ['a dress size without a height', { bodyType: 'womens', worn: [{ ...TOP_M, kind: 'dress' }] }, 'height'],
    ['a taped bust', { bodyType: 'womens', overrides: { chestCm: 88 } }, 'height'],
    ['taped hips and a weight', { bodyType: 'womens', weightKg: 60, overrides: { hipsCm: 98 } }, 'height'],
    ['a taped waist', { ...TALL, overrides: { waistCm: 70 } }, 'height-and-weight'],
    ['height alone', TALL, 'height-and-weight'],
    ['height and a bra size', { ...TALL, overrides: { braSize: BRA_34C } }, 'height-and-weight'],
    ['nothing', { bodyType: 'womens' }, 'height-and-weight'],
    ['a men’s body without a weight', { bodyType: 'mens', heightCm: 180, overrides: { chestCm: 100 }, worn: [TOP_M] }, 'height-and-weight'],
  ];
  it.each(cases)('%s: no model, and says what to ask', (_name, record, needs) => {
    expect(bodyModel(record)).toBeNull();
    expect(modelNeeds(record)).toBe(needs);
  });

  it('asks nothing once there is a model', () => {
    expect(modelNeeds({ ...TALL, worn: [TOP_M] })).toBeNull();
    expect(modelNeeds({ ...TALL, weightKg: 60 })).toBeNull();
    expect(modelNeeds({ bodyType: 'mens', heightCm: 180, weightKg: 80 })).toBeNull();
  });
});
