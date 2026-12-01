import { describe, expect, it } from 'vitest';
import { normaliseRead, READER_SCHEMA, readerInstructions, LOCAL_READER_SCHEMA, localReaderInstructions } from './readerPrompt';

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

  it('keeps "or null" unions to the chart alone, so the API can compile it (a union per chart value was "too large")', () => {
    const unions = JSON.stringify(READER_SCHEMA).split('"anyOf"').length - 1;
    expect(unions).toBe(1);
  });
});

describe('LOCAL_READER_SCHEMA', () => {
  it("asks the local model only what code can't read: no photo, colour or fit-word lists (it looped on photos for 25 minutes)", () => {
    expect(Object.keys(LOCAL_READER_SCHEMA.properties)).toEqual(['found', 'brand', 'name', 'isTop', 'garmentType', 'sleeve', 'neckline', 'sizesSold', 'chart']);
  });

  it('caps every list, so a model that repeats itself stops', () => {
    expect(LOCAL_READER_SCHEMA.properties.sizesSold.maxItems).toBe(20);
    expect(LOCAL_READER_SCHEMA.properties.chart.anyOf[0]!.properties.cells.maxItems).toBe(160);
  });
});

describe('localReaderInstructions', () => {
  it("never asks for photos or colours, and keeps the rule against invented numbers", () => {
    const text = localReaderInstructions();
    expect(text).not.toMatch(/photos:|colours:/);
    expect(text).toMatch(/never invent a number/);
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
  const page = {
    found: 'product',
    brand: 'B',
    name: 'N',
    isTop: true,
    garmentType: 'tee',
    sleeve: 'short',
    neckline: 'unknown',
    colours: [],
    photos: [],
    sizesSold: [],
    fitWords: [],
  };
  const chart = { kind: 'garment', unit: 'cm', girth: 'flat', lengthFrom: 'hps', sleeveFrom: 'unknown' };
  const cell = (size: string, measurement: string, raw: string) => ({ size, measurement, raw, source: `${size} ${raw}`, from: 'text' });

  it('groups chart cells into one row per size, in the order the sizes first appear', () => {
    const read = normaliseRead({
      ...page,
      chart: { ...chart, cells: [cell('S', 'chest', '48'), cell('M', 'chest', '50'), cell('S', 'length', '66'), cell('M', 'length', '68')] },
    });
    expect(read.chart!.rows).toEqual([
      { size: 'S', values: { chest: { raw: '48', source: 'S 48', from: 'text' }, length: { raw: '66', source: 'S 66', from: 'text' } } },
      { size: 'M', values: { chest: { raw: '50', source: 'M 50', from: 'text' }, length: { raw: '68', source: 'M 68', from: 'text' } } },
    ]);
    expect(read.chart!.kind).toBe('garment');
    expect(read.chart).not.toHaveProperty('cells');
  });

  it('leaves out cells for a measurement it does not know or with no number', () => {
    const read = normaliseRead({ ...page, chart: { ...chart, cells: [cell('M', 'inseam', '30'), cell('M', 'chest', ''), cell('M', 'length', '68')] } });
    expect(read.chart!.rows).toEqual([{ size: 'M', values: { length: { raw: '68', source: 'M 68', from: 'text' } } }]);
  });

  it('keeps a sleeveless read: sleeve "none" and its neckline', () => {
    const read = normaliseRead({ ...page, sleeve: 'none', neckline: 'halter', chart: null });
    expect(read.sleeve).toBe('none');
    expect(read.neckline).toBe('halter');
  });

  it('reads "unknown", an empty colour and no sizes as null', () => {
    const read = normaliseRead({
      ...page,
      garmentType: 'unknown',
      sleeve: 'unknown',
      photos: [{ url: 'https://x/p.jpg', shows: 'worn', view: 'front', colour: '' }],
      chart: null,
    });
    expect(read.garmentType).toBeNull();
    expect(read.sleeve).toBeNull();
    expect(read.neckline).toBeNull();
    expect(read.sizesSold).toBeNull();
    expect(read.photos[0]!.colour).toBeNull();
    expect(read.chart).toBeNull();
  });

  it('turns an unknown garment type into null', () => {
    const read = normaliseRead({ found: 'product', garmentType: 'tank-top', chart: null, photos: [], colours: [], fitWords: [] });
    expect(read.garmentType).toBeNull();
  });
});
