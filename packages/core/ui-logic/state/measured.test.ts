import { describe, expect, it } from 'vitest';
import { normalizeGarment, validateSeed, type GarmentType } from '../../domain/garments';
import {
  addMeasured,
  deleteMeasuredText,
  measuredFields,
  measuredFileName,
  measuredGarment,
  measuredJson,
  measuredTypeGroups,
  nextPiece,
  readyMeasured,
  removeMeasured,
  type MeasuredInput,
} from './measured';
import type { StoredMeasured } from './stored';

const TEE: MeasuredInput = {
  tester: 'T01',
  piece: 2,
  type: 'tee',
  sizing: 'mens',
  size: 'M',
  stretch: 'none',
  measurements: { chest: 52, length: 70, sleeve: 20, shoulder: 46 },
};
const DAY = '2026-12-01';

const keys = (type: GarmentType) => measuredFields(type).map((f) => f.key);
const required = (type: GarmentType) => measuredFields(type).filter((f) => f.required).map((f) => f.key);

function ok(input: MeasuredInput) {
  const r = measuredGarment(input, DAY);
  if (!r.ok) throw new Error(JSON.stringify(r.problems));
  return r.garment;
}
function problems(input: MeasuredInput) {
  const r = measuredGarment(input, DAY);
  if (r.ok) throw new Error('expected problems');
  return r.problems;
}

describe('measuredFields', () => {
  it('asks the template’s required keys first, then what its zones compare', () => {
    expect(keys('tee')).toEqual(['chest', 'length', 'waist', 'sleeve', 'shoulder']);
    expect(keys('hoodie')).toEqual(['chest', 'length', 'sleeve', 'hemBand', 'shoulder']);
    expect(keys('jacket').slice(0, 2)).toEqual(['chest', 'length']);
    expect(keys('jacket')).toEqual(expect.arrayContaining(['waist', 'shoulder', 'sleeve']));
    expect(keys('dress').slice(0, 2)).toEqual(['chest', 'length']);
    expect(keys('dress')).toEqual(expect.arrayContaining(['shoulder', 'waist', 'hips', 'hemSweep']));
    expect(keys('skirt')).toEqual(['waist', 'length', 'hips', 'hemSweep']);
    expect(keys('jeans')).toEqual(['waist', 'inseam', 'hips', 'thigh', 'rise', 'legOpening']);
  });

  it('marks only the required keys required', () => {
    expect(required('tee')).toEqual(['chest', 'length']);
    expect(required('sweater')).toEqual(['chest', 'length']);
    expect(required('coat')).toEqual(['chest', 'length']);
    expect(required('dress')).toEqual(['chest', 'length']);
    expect(required('skirt')).toEqual(['waist', 'length']);
    expect(required('chinos')).toEqual(['waist', 'inseam']);
  });

  it('gives a flat-measuring hint per field, the length from the waistband on a skirt', () => {
    const tee = measuredFields('tee');
    expect(tee.find((f) => f.key === 'chest')?.hint).toBe('Lay it flat. Armpit seam to armpit seam, straight across.');
    expect(tee.find((f) => f.key === 'length')?.hint).toMatch(/^From the highest point of the shoulder/);
    expect(measuredFields('skirt').find((f) => f.key === 'length')?.hint).toBe('From the top of the waistband straight down to the hem.');
    for (const t of ['tee', 'jeans', 'skirt', 'dress', 'hoodie', 'leggings'] as const) {
      for (const f of measuredFields(t)) expect(f.hint.length).toBeGreaterThan(10);
    }
  });
});

describe('measuredTypeGroups', () => {
  it('lists every type once, grouped Tops / Outerwear / Dresses / Bottoms', () => {
    expect(measuredTypeGroups().map((g) => g.label)).toEqual(['Tops', 'Outerwear', 'Dresses', 'Bottoms']);
    expect(measuredTypeGroups().flatMap((g) => g.types)).toHaveLength(18);
    expect(measuredTypeGroups()[1]!.types).toEqual(['jacket', 'coat']);
  });
});

describe('measuredGarment', () => {
  it('builds a tier-E, hand-measured seed row that passes the seed checks and grades charted', () => {
    const g = ok(TEE);
    expect(g).toMatchObject({
      id: 'measured-t01-2',
      brand: 'Tester’s closet',
      name: 'T01 · piece 2 · Tee',
      category: 'top',
      type: 'tee',
      sizing: 'mens',
      sleeve: 'short',
      stretch: 'none',
      fitIntent: 'regular',
      source: { placeholder: false, tier: 'E', handMeasured: true, capturedOn: DAY, notes: 'Measured flat by hand in a fit-test session.' },
      chart: { unit: 'cm', girth: 'flat', definitions: { length: 'hps', sleeve: 'shoulder_to_cuff' } },
      sizes: [{ label: 'M', measurements: { chest: 52, length: 70, sleeve: 20, shoulder: 46 } }],
    });
    expect(g.stretchAssumed).toBeUndefined();
    expect(validateSeed([g])).toEqual([]);
    expect(normalizeGarment(g).grade).toBe('charted');
  });

  it('uses the brand and colour when given, and rounds to one decimal', () => {
    const g = ok({ ...TEE, tester: ' t03 ', brand: 'Uniqlo', color: '#1F3A5F', measurements: { chest: 52.04, length: 70.06 } });
    expect(g).toMatchObject({ id: 'measured-t03-2', brand: 'Uniqlo', color: '#1f3a5f', name: 't03 · piece 2 · Tee' });
    expect(g.sizes[0]!.measurements).toEqual({ chest: 52, length: 70.1 });
  });

  it('makes a sleeve of 45 cm or more a long sleeve', () => {
    expect(ok({ ...TEE, type: 'button-up', measurements: { chest: 55, length: 76, sleeve: 62 } }).sleeve).toBe('long');
    expect(ok({ ...TEE, type: 'long-sleeve-tee', measurements: { chest: 52, length: 70, sleeve: 62 } }).sleeve).toBe('long');
  });

  it('says so when a long-sleeve tee’s sleeve is short', () => {
    expect(problems({ ...TEE, type: 'long-sleeve-tee', measurements: { chest: 52, length: 70, sleeve: 20 } })).toEqual([
      { field: 'sleeve', text: 'A long-sleeve tee’s sleeve is usually 45 cm or more. Check the sleeve.' },
    ]);
  });

  it('puts a missing chest on the chest field', () => {
    expect(problems({ ...TEE, measurements: { length: 70 } })).toEqual([{ field: 'chest', text: 'Enter the chest.' }]);
  });

  it('explains a 20 cm chest in words, on the chest field', () => {
    const [p] = problems({ ...TEE, measurements: { chest: 20, length: 70 } });
    expect(p).toEqual({ field: 'chest', text: 'A 20 cm chest is outside what a tee usually measures (37.5–85 cm flat). Check the chest.' });
  });

  it('catches a chest measured the whole way round', () => {
    const [p] = problems({ ...TEE, measurements: { chest: 104, length: 70 } });
    expect(p?.field).toBe('chest');
    expect(p?.text).toMatch(/whole way round/);
  });

  it('catches two measurements that can’t both be right', () => {
    const r = problems({ ...TEE, type: 'skirt', sizing: 'womens', measurements: { waist: 50, hips: 45, length: 50 } });
    expect(r).toEqual([{ field: 'waist', text: 'The waist can’t be wider than the hips. Check both.' }]);
  });

  it('asks for the size, the tester and positive numbers', () => {
    const r = problems({ ...TEE, tester: '', size: ' ', measurements: { chest: 0, length: 70 } });
    expect(r).toEqual(
      expect.arrayContaining([
        { field: 'size', text: 'Enter the size on the tag, like M or 8.' },
        { field: 'chest', text: 'Enter the chest as a number above 0.' },
        { text: 'Enter the tester as letters and numbers, like T01.' },
      ]),
    );
  });

  it('builds bottoms with no length or sleeve definitions, and the thigh at the crotch', () => {
    const g = ok({ ...TEE, type: 'jeans', size: '32x32', measurements: { waist: 42, inseam: 81, hips: 52, thigh: 31, rise: 28 } });
    expect(g.category).toBe('bottom');
    expect(g.sleeve).toBeUndefined();
    expect(g.chart.definitions).toEqual({ thigh: 'at_crotch', rise: 'front' });
    expect(normalizeGarment(g).grade).toBe('charted');
  });

  it('measures a skirt’s length from the waistband', () => {
    const g = ok({ ...TEE, type: 'skirt', sizing: 'womens', size: '8', measurements: { waist: 36, length: 55 } });
    expect(g.chart.definitions).toEqual({ length: 'waist' });
    expect(validateSeed([g])).toEqual([]);
  });

  it('leaves out fields the type doesn’t ask', () => {
    const g = ok({ ...TEE, measurements: { chest: 52, length: 70, inseam: 80 } });
    expect(g.sizes[0]!.measurements).toEqual({ chest: 52, length: 70 });
  });
});

const entry = (input: MeasuredInput, savedAt = '2026-12-01T10:00:00.000Z'): StoredMeasured => ({
  garment: ok(input),
  tester: input.tester,
  savedAt,
});

describe('the stored list', () => {
  it('adds newest first, one copy per id, and removes by id', () => {
    const a = entry(TEE);
    const b = entry({ ...TEE, piece: 3 });
    const list = addMeasured(addMeasured([a], b), { ...a, savedAt: 'later' });
    expect(list.map((e) => [e.garment.id, e.savedAt])).toEqual([
      ['measured-t01-2', 'later'],
      ['measured-t01-3', '2026-12-01T10:00:00.000Z'],
    ]);
    expect(removeMeasured(list, 'measured-t01-2').map((e) => e.garment.id)).toEqual(['measured-t01-3']);
    // A damaged stored entry never breaks adding, removing or the next piece; it's dropped.
    const damaged = [null, { garment: 1 }, ...list] as unknown as StoredMeasured[];
    expect(removeMeasured(damaged, 'x')).toHaveLength(2);
    expect(addMeasured(damaged, b)).toHaveLength(2);
    expect(nextPiece(damaged, 'T01')).toBe(4);
  });

  it('offers the next free piece number per tester', () => {
    const list = [entry(TEE), entry({ ...TEE, piece: 5 }), entry({ ...TEE, tester: 'T02', piece: 9 })];
    expect(nextPiece(list, 'T01')).toBe(6);
    expect(nextPiece(list, 't02')).toBe(10);
    expect(nextPiece(list, 'T03')).toBe(1);
  });

  it('skips bad entries on load instead of failing the list', () => {
    const good = entry(TEE);
    const broken = { ...good, garment: { ...good.garment, id: 'measured-x-1', sizes: [{ label: 'M', measurements: { length: 70 } }] } };
    const notHand = { ...good, garment: { ...good.garment, id: 'measured-y-1', source: { placeholder: false, tier: 'E', capturedOn: DAY } } };
    const ready = readyMeasured([good, broken, notHand, null, 'junk', { garment: 1 }, good]);
    expect(ready.map((r) => r.garment.id)).toEqual(['measured-t01-2']);
    expect(ready[0]!.garment.grade).toBe('charted');
  });

  it('downloads the seed rows exactly, oldest first, as valid seed data', () => {
    const ready = readyMeasured([entry({ ...TEE, piece: 3 }, '2026-12-02T00:00:00Z'), entry(TEE)]);
    const rows = JSON.parse(measuredJson(ready));
    expect(rows.map((g: { id: string }) => g.id)).toEqual(['measured-t01-2', 'measured-t01-3']);
    expect(rows[0]).toEqual(ok(TEE));
    expect(validateSeed(rows)).toEqual([]);
    expect(measuredFileName(new Date(2026, 11, 1))).toBe('choudo-measured-garments-2026-12-01.json');
  });

  it('names a piece in its delete question', () => {
    expect(deleteMeasuredText(normalizeGarment(ok(TEE)))).toBe('Delete T01 · piece 2?');
  });
});
