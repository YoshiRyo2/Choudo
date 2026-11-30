/** Hand-built reads for the link-fit tests. */

import type { CheckedRead, CheckedValue } from './types';

export const v = (value: number, range: [number, number] | null = null): CheckedValue => ({
  value,
  range,
  source: `src ${value}`,
  from: 'text',
});

/** A garment chart in inches, flat, XS–XL. */
export function garmentRead(over: Partial<CheckedRead> = {}): CheckedRead {
  const sizes = ['XS', 'S', 'M', 'L', 'XL'];
  return {
    found: 'product',
    brand: 'Brand',
    name: 'Crew Tee',
    isTop: true,
    garmentType: 'tee',
    sleeve: 'short',
    neckline: 'crew',
    colours: [{ name: 'Black', photoUrls: [] }],
    photos: [],
    sizesSold: null,
    fitWords: [],
    chart: {
      kind: 'garment',
      unit: 'in',
      girth: 'flat',
      lengthFrom: 'hps',
      sleeveFrom: 'unknown',
      rows: sizes.map((size, i) => ({ size, values: { chest: v(18 + i), length: v(27 + i) } })),
    },
    dropped: [],
    ...over,
  };
}

/** A body chart in inches (bust ranges), S–L. */
export function bodyRead(over: Partial<CheckedRead> = {}): CheckedRead {
  return {
    ...garmentRead(),
    brand: 'Princess Polly',
    chart: {
      kind: 'body',
      unit: 'in',
      girth: 'circumference',
      lengthFrom: 'unknown',
      sleeveFrom: 'unknown',
      rows: [
        { size: 'S', values: { bust: v(32.5, [32, 33]) } },
        { size: 'M', values: { bust: v(34.5, [34, 35]) } },
        { size: 'L', values: { bust: v(36.5, [36, 37]) } },
      ],
    },
    ...over,
  };
}
