import { describe, expect, it } from 'vitest';
import { rawFromOldCache, recheck, type RawRead } from './recheck';
import type { ReaderOutput } from './types';

function garment(chestRaw: string): ReaderOutput {
  return {
    found: 'product',
    brand: 'Brand',
    name: 'Tee',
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
      unit: 'in',
      girth: 'unknown',
      lengthFrom: 'hps',
      sleeveFrom: 'unknown',
      rows: [{ size: 'M', values: { chest: { raw: chestRaw, source: 'M 18', from: 'text' } } }],
    },
  };
}

describe('recheck', () => {
  it('runs the checks again on a saved read, so a code fix applies to it', () => {
    const saved: RawRead = { raw: garment('18'), checkText: 'Chest M 18', photos: [], readBy: 'code', localModel: 'not-needed' };
    const read = recheck(saved);
    expect(read.chart!.girth).toBe('flat');
    expect(read.chart!.rows[0]!.values.chest!.value).toBe(18);
  });

  it('carries who read it onto the result', () => {
    const saved: RawRead = { raw: garment('18'), checkText: 'Chest M 18', photos: [], readBy: 'uniqlo', localModel: 'not-needed' };
    expect(recheck(saved).readBy).toBe('uniqlo');
  });
});

describe('rawFromOldCache', () => {
  const page = 'https://shop.example/p/1\nstatus 200\nCrew Tee | Shop\n\nCrew Tee\nChest M 18';

  it("checks against the page text without its 4 header lines, then the size guide's", () => {
    const raw = rawFromOldCache({ found: 'product', name: 'Crew Tee' }, page, 'Size guide M 18', ['https://img/1.jpg']);
    expect(raw.checkText).toBe('Crew Tee\nChest M 18\nSize guide M 18');
    expect(raw.photos).toEqual(['https://img/1.jpg']);
  });

  it("says Claude read it (saved before the free reader)", () => {
    const raw = rawFromOldCache({ found: 'product', name: 'Crew Tee' }, page, null, []);
    expect(raw.readBy).toBe('claude-saved');
    expect(raw.raw.name).toBe('Crew Tee');
    expect(raw.checkText).toBe('Crew Tee\nChest M 18\n');
  });

  it("keeps an old read's chart rows: the Claude reader saved them already grouped", () => {
    const old = { ...garment('18'), chart: { ...garment('18').chart!, girth: 'flat' } };
    const raw = rawFromOldCache(old, page, null, []);
    expect(raw.raw.chart!.rows).toEqual(old.chart.rows);
    expect(recheck(raw).chart!.rows[0]!.values.chest!.value).toBe(18);
  });
});
