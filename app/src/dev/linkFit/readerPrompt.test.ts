import { describe, expect, it } from 'vitest';
import { normaliseRead, READER_SCHEMA, readerInstructions } from './readerPrompt';

describe('READER_SCHEMA', () => {
  it('requires the found flag, the chart and the photos', () => {
    expect(READER_SCHEMA.required).toEqual(expect.arrayContaining(['found', 'chart', 'photos']));
  });

  it('closes every object (structured outputs need additionalProperties: false)', () => {
    const open: string[] = [];
    const walk = (node: unknown, at: string) => {
      if (!node || typeof node !== 'object') return;
      const n = node as Record<string, unknown>;
      if (n.type === 'object' && n.additionalProperties !== false) open.push(at);
      for (const [k, child] of Object.entries(n)) walk(child, `${at}.${k}`);
    };
    walk(READER_SCHEMA, 'schema');
    expect(open).toEqual([]);
  });
});

describe('readerInstructions', () => {
  it('asks for the exact snippet and never an invented number', () => {
    const text = readerInstructions();
    expect(text).toContain('exact snippet');
    expect(text).toContain('never invent');
  });
});

describe('normaliseRead', () => {
  it('drops null chart values so a missing measurement is absent', () => {
    const read = normaliseRead({
      found: 'product',
      brand: 'B',
      name: 'N',
      isTop: true,
      garmentType: 'tee',
      sleeve: 'short',
      neckline: null,
      colours: [],
      photos: [],
      sizesSold: null,
      fitWords: [],
      chart: {
        kind: 'garment',
        unit: 'cm',
        girth: 'flat',
        lengthFrom: 'hps',
        sleeveFrom: 'unknown',
        rows: [{ size: 'M', values: { chest: { raw: '50', source: 'M 50', from: 'text' }, waist: null } }],
      },
    });
    expect(read.chart!.rows[0]!.values).toEqual({ chest: { raw: '50', source: 'M 50', from: 'text' } });
  });

  it('turns an unknown garment type into null', () => {
    const read = normaliseRead({ found: 'product', garmentType: 'tank-top', chart: null, photos: [], colours: [], fitWords: [] });
    expect(read.garmentType).toBeNull();
  });
});
