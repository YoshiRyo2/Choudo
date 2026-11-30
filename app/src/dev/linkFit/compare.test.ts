import { describe, expect, it } from 'vitest';
import type { SeedGarment } from '@choudo/core/domain/garments/types';
import { compareSizes } from './compare';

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
