/**
 * The answer key: a garment the link-fit reader built against the one Choudo's own
 * Uniqlo / Zara reader builds from the same link. Both go through core's
 * normalizeGarment (cm, full circumferences), then girths are halved so the
 * numbers read as the flat widths most charts print.
 */

import { GIRTH_KEYS, normalizeGarment } from '@choudo/core/domain/garments';
import type { GirthKey, MeasurementKey, SeedGarment, SizeMeasurements } from '@choudo/core/domain/garments/types';

export interface SizeMismatch {
  size: string;
  key: MeasurementKey;
  /** cm, girths flat; NaN when this side has no such size. */
  a: number;
  b: number;
}

const flat = (key: MeasurementKey, cm: number) => ((GIRTH_KEYS as readonly string[]).includes(key as GirthKey) ? cm / 2 : cm);
const label = (s: string) => s.trim().toUpperCase();

function bySize(g: SeedGarment): Map<string, SizeMeasurements> {
  return new Map(normalizeGarment(g).sizes.map((s) => [label(s.label), s.measurements]));
}

/** Every measurement more than `tolCm` apart, and every size only one side has. Keys only one side measures are skipped. */
export function compareSizes(a: SeedGarment, b: SeedGarment, tolCm = 1): SizeMismatch[] {
  const A = bySize(a);
  const B = bySize(b);
  const rows: SizeMismatch[] = [];
  for (const size of [...new Set([...A.keys(), ...B.keys()])]) {
    const ma = A.get(size);
    const mb = B.get(size);
    if (!ma || !mb) {
      const only = (ma ?? mb)!;
      for (const [key, cm] of Object.entries(only) as [MeasurementKey, number][]) {
        const v = flat(key, cm);
        rows.push({ size, key, a: ma ? v : NaN, b: mb ? v : NaN });
      }
      continue;
    }
    for (const key of Object.keys(ma) as MeasurementKey[]) {
      const va = ma[key];
      const vb = mb[key];
      if (va === undefined || vb === undefined) continue;
      if (Math.abs(flat(key, va) - flat(key, vb)) > tolCm) rows.push({ size, key, a: flat(key, va), b: flat(key, vb) });
    }
  }
  return rows;
}
