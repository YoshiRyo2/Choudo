import { describe, expect, it } from 'vitest';
import type { SeedGarment } from '@choudo/core/domain/garments/types';
import { compareSizes } from './compare';
import fixture from './__fixtures__/uniqlo-E482766.json';
import uniqloTables from './__fixtures__/uniqlo-E482766-tables.json';
import { mergeRead } from './mergeRead';
import { planRead, type CodeCapture } from './readLinkOrder';
import { recheck } from './recheck';
import { garmentSeed } from './toGarment';
import type { ReaderChart, Sourced } from './types';

function tee(unit: 'cm' | 'in', girth: 'flat' | 'circumference', sizes: [string, number, number][]): SeedGarment {
  return {
    id: `t-${unit}-${girth}`,
    brand: 'B',
    name: 'Tee',
    category: 'top',
    type: 'tee',
    sizing: 'unisex',
    color: '#222222',
    sleeve: 'short',
    stretch: 'none',
    fitIntent: 'regular',
    source: { placeholder: false, tier: 'D', url: 'https://x.com/p', capturedOn: '2026-11-30' },
    chart: { unit, girth, definitions: { length: 'hps' } },
    sizes: sizes.map(([label, chest, length]) => ({ label, measurements: { chest, length } })),
  };
}

const flatCm = tee('cm', 'flat', [
  ['S', 48.26, 68.58],
  ['M', 50.8, 71.12],
]);

describe('compareSizes', () => {
  it('finds nothing between identical garments', () => {
    expect(compareSizes(flatCm, flatCm)).toEqual([]);
  });

  it('compares an inch chart with its cm twin in cm', () => {
    const flatIn = tee('in', 'flat', [
      ['S', 19, 27],
      ['M', 20, 28],
    ]);
    expect(compareSizes(flatIn, flatCm)).toEqual([]);
  });

  it('compares a circumference chart with its flat twin, flat', () => {
    const round = tee('cm', 'circumference', [
      ['S', 96.52, 68.58],
      ['M', 101.6, 71.12],
    ]);
    expect(compareSizes(round, flatCm)).toEqual([]);
  });

  it('reports a 2 cm chest difference, as flat widths', () => {
    const off = tee('cm', 'flat', [
      ['S', 48.26, 68.58],
      ['M', 52.8, 71.12],
    ]);
    const rows = compareSizes(off, flatCm);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ size: 'M', key: 'chest' });
    expect(rows[0]!.a).toBeCloseTo(52.8);
    expect(rows[0]!.b).toBeCloseTo(50.8);
  });

  it('reports a size only one side has, with NaN for the other', () => {
    const more = tee('cm', 'flat', [
      ['S', 48.26, 68.58],
      ['M', 50.8, 71.12],
      ['L', 53.34, 73.66],
    ]);
    const rows = compareSizes(more, flatCm);
    expect(rows.map((r) => [r.size, r.key])).toEqual([
      ['L', 'chest'],
      ['L', 'length'],
    ]);
    expect(Number.isNaN(rows[0]!.b)).toBe(true);
  });
});

describe('the answer key on Uniqlo E482766 (a cm chart that never says flat)', () => {
  const ctx = { url: fixture.url, capturedOn: '2026-12-01', colourName: 'BLACK' };
  const facts = { name: 'Waffle Henley Neck T-Shirt | Long Sleeve', isTop: true, garmentType: 'long-sleeve-tee' as const, sleeve: 'long' as const, sizesSold: null };

  it("the code reader's chart matches Choudo's Uniqlo reader: chests not halved", () => {
    const capture = fixture.capture as CodeCapture;
    const tables = capture.tables.map((t) => t.cells.map((r) => r.join('\t')).join('\n')).join('\n\n');
    const code = recheck({ raw: mergeRead(planRead(capture, null).parts), checkText: `${capture.text}\n${tables}`, photos: [], readBy: 'code', localModel: 'not-needed' });
    expect(code.chart!.girth).toBe('flat');
    const uniqlo = recheck({
      raw: mergeRead([{ by: 'uniqlo', part: { chart: fixture.uniqloChart as ReaderChart<Sourced> } }]),
      checkText: '',
      photos: [],
      readBy: 'uniqlo',
      localModel: 'not-needed',
    });
    const a = garmentSeed({ ...code, ...facts }, ctx);
    const b = garmentSeed({ ...uniqlo, ...facts }, ctx);
    if ('error' in a || 'error' in b) throw new Error('error' in a ? a.error : (b as { error: string }).error);
    expect(compareSizes(a, b)).toEqual([]);
  });

  it.each([
    ['inch, inch and cm tables', uniqloTables.inchAndCm],
    ['cm-only tables under a CM IN toggle', uniqloTables.cmOnly],
  ])('the code read from the %s is cm and matches the Uniqlo reader', (_, tables) => {
    const capture = { ...(fixture.capture as CodeCapture), tables: tables as CodeCapture['tables'] };
    const code = recheck({ raw: mergeRead(planRead(capture, null).parts), checkText: capture.text, photos: [], readBy: 'code', localModel: 'not-needed' });
    expect(code.chart?.unit).toBe('cm');
    const uniqlo = recheck({
      raw: mergeRead([{ by: 'uniqlo', part: { chart: fixture.uniqloChart as ReaderChart<Sourced> } }]),
      checkText: '',
      photos: [],
      readBy: 'uniqlo',
      localModel: 'not-needed',
    });
    const a = garmentSeed({ ...code, ...facts }, ctx);
    const b = garmentSeed({ ...uniqlo, ...facts }, ctx);
    if ('error' in a || 'error' in b) throw new Error('error' in a ? a.error : (b as { error: string }).error);
    expect(compareSizes(a, b)).toEqual([]);
  });
});
