import { describe, expect, it } from 'vitest';
import { checkSources, parseMeasure } from './sources';
import type { ReaderOutput, Sourced } from './types';

describe('parseMeasure', () => {
  it('rounds a range midpoint instead of printing float noise', () => {
    expect(parseMeasure('83.8–87.6')).toEqual({ value: 85.7, range: [83.8, 87.6] });
    expect(parseMeasure('86.4–90.2')?.value).toBe(88.3);
  });

  it('reads whole numbers and decimals', () => {
    expect(parseMeasure('46')).toEqual({ value: 46, range: null });
    expect(parseMeasure('63.5 cm')).toEqual({ value: 63.5, range: null });
  });

  it('reads fractions, typed or as one character', () => {
    expect(parseMeasure('19 1/2')).toEqual({ value: 19.5, range: null });
    expect(parseMeasure('19½')).toEqual({ value: 19.5, range: null });
    expect(parseMeasure('20 ¼"')).toEqual({ value: 20.25, range: null });
    expect(parseMeasure('3/4')).toEqual({ value: 0.75, range: null });
  });

  it('reads a range as its midpoint, with the range', () => {
    expect(parseMeasure('34–35')).toEqual({ value: 34.5, range: [34, 35] });
    expect(parseMeasure('34-35')).toEqual({ value: 34.5, range: [34, 35] });
    expect(parseMeasure('86 - 90')).toEqual({ value: 88, range: [86, 90] });
    expect(parseMeasure('32½—33½')).toEqual({ value: 33, range: [32.5, 33.5] });
  });

  it('reads a decimal comma as a decimal point', () => {
    expect(parseMeasure('46,5')).toEqual({ value: 46.5, range: null });
    expect(parseMeasure('86,5 - 90,5')).toEqual({ value: 88.5, range: [86.5, 90.5] });
  });

  it('is null for anything that is not a number', () => {
    expect(parseMeasure('M')).toBeNull();
    expect(parseMeasure('')).toBeNull();
    expect(parseMeasure('one size')).toBeNull();
  });
});

const text = (raw: string, source: string): Sourced => ({ raw, source, from: 'text' });

function read(values: Record<string, Record<string, Sourced>>): ReaderOutput {
  return {
    found: 'product',
    brand: 'Brand',
    name: 'Tee',
    isTop: true,
    garmentType: 'tee',
    sleeve: 'short',
    neckline: 'crew',
    colours: [],
    photos: [],
    sizesSold: null,
    fitWords: [],
    chart: {
      kind: 'garment',
      unit: 'in',
      girth: 'flat',
      lengthFrom: 'hps',
      sleeveFrom: 'unknown',
      rows: Object.entries(values).map(([size, v]) => ({ size, values: v })),
    },
  };
}

const PAGE = 'Size guide\n  Chest (pit to pit)   S 19 1/2   M   20 ½  \nBody length: S 27, M 28';

describe('checkSources', () => {
  it('keeps a text value whose snippet is in the page (spacing and case aside)', () => {
    const r = checkSources(read({ S: { chest: text('19 1/2', 'chest (PIT to pit) S 19 1/2') } }), PAGE);
    expect(r.chart!.rows).toEqual([{ size: 'S', values: { chest: { value: 19.5, range: null, source: 'chest (PIT to pit) S 19 1/2', from: 'text' } } }]);
    expect(r.dropped).toEqual([]);
  });

  it('drops a value whose snippet is not in the page', () => {
    const r = checkSources(read({ S: { chest: text('21', 'Chest S 21'), length: text('27', 'S 27') } }), PAGE);
    expect(r.dropped).toEqual([{ size: 'S', key: 'chest', raw: '21', reason: 'not-in-page' }]);
    expect(Object.keys(r.chart!.rows[0]!.values)).toEqual(['length']);
  });

  it('drops a value whose snippet does not contain it', () => {
    const r = checkSources(read({ M: { length: text('29', 'Body length: S 27, M 28') } }), PAGE);
    expect(r.dropped).toEqual([{ size: 'M', key: 'length', raw: '29', reason: 'not-in-page' }]);
  });

  it('drops a value that is only part of a number in its snippet', () => {
    const r = checkSources(read({ S: { chest: text('19', 'S 19 1/2') } }), PAGE);
    expect(r.dropped).toEqual([{ size: 'S', key: 'chest', raw: '19', reason: 'not-in-page' }]);
    const p = checkSources(read({ M: { chest: text('20', 'M   20 ½') } }), PAGE);
    expect(p.dropped).toEqual([{ size: 'M', key: 'chest', raw: '20', reason: 'not-in-page' }]);
  });

  it('keeps fit words only when their snippet is in the page', () => {
    const r = checkSources(
      { ...read({}), fitWords: [text('Relaxed fit', 'Relaxed fit'), text('Body length', 'body length: S 27'), { raw: 'slim', source: 'slim', from: 'image' }] },
      PAGE,
    );
    expect(r.fitWords.map((w) => w.raw)).toEqual(['Body length', 'slim']);
  });

  it('drops a value with no source', () => {
    const r = checkSources(read({ S: { chest: text('19 1/2', '  ') } }), PAGE);
    expect(r.dropped).toEqual([{ size: 'S', key: 'chest', raw: '19 1/2', reason: 'no-source' }]);
  });

  it('drops every value read from an image: only the local model reads images, and its numbers are never used', () => {
    const lulu = (raw: string) => ({ raw, source: 'https://shop.lululemon.com/p/x', from: 'image' as const });
    const body = read({ '2': { bust: lulu('32') }, '4': { bust: lulu('34'), waist: lulu('26') } });
    const r = checkSources({ ...body, chart: { ...body.chart!, kind: 'body' } }, PAGE);
    expect(r.chart).toBeNull();
    expect(r.dropped).toEqual([
      { size: '2', key: 'bust', raw: '32', reason: 'read-by-model' },
      { size: '4', key: 'bust', raw: '34', reason: 'read-by-model' },
      { size: '4', key: 'waist', raw: '26', reason: 'read-by-model' },
    ]);
  });

  it("drops a local model's chart even when its text snippets are in the page", () => {
    const r0 = read({ S: { length: text('27', 'S 27') }, M: { length: text('28', 'M 28') } });
    const r = checkSources({ ...r0, chart: { ...r0.chart!, readBy: 'local-model' } }, PAGE);
    expect(r.chart).toBeNull();
    expect(r.dropped.map((d) => d.reason)).toEqual(['read-by-model', 'read-by-model']);
  });

  it('lists a model value with no source as read by the model too', () => {
    const r = checkSources(read({ S: { chest: { raw: '50', source: ' ', from: 'image' } } }), PAGE);
    expect(r.dropped).toEqual([{ size: 'S', key: 'chest', raw: '50', reason: 'read-by-model' }]);
  });

  it('keeps a value read from data (a table or JSON) without the text test', () => {
    const r = checkSources(read({ S: { chest: { raw: '50', source: 'size guide table › S › Chest', from: 'data' } } }), PAGE);
    expect(r.chart!.rows[0]!.values.chest).toEqual({ value: 50, range: null, source: 'size guide table › S › Chest', from: 'data' });
  });

  it('drops a data value with an empty source', () => {
    const r = checkSources(read({ S: { chest: { raw: '50', source: '', from: 'data' } } }), PAGE);
    expect(r.dropped).toEqual([{ size: 'S', key: 'chest', raw: '50', reason: 'no-source' }]);
  });

  it('keeps data fit words with a source, without the text test', () => {
    const r = checkSources({ ...read({}), fitWords: [{ raw: 'Relaxed fit', source: 'description › "Relaxed fit"', from: 'data' }] }, PAGE);
    expect(r.fitWords.map((w) => w.raw)).toEqual(['Relaxed fit']);
  });

  it('drops a value that is not a number', () => {
    const r = checkSources(read({ M: { chest: text('M', 'M   20 ½') } }), PAGE);
    expect(r.dropped).toEqual([{ size: 'M', key: 'chest', raw: 'M', reason: 'not-a-number' }]);
  });

  it('removes rows left with no values', () => {
    const r = checkSources(read({ S: { length: text('27', 'S 27') }, XL: { chest: text('23', 'XL 23') } }), PAGE);
    expect(r.chart!.rows.map((row) => row.size)).toEqual(['S']);
  });

  it('passes a read with no chart through', () => {
    const r = checkSources({ ...read({}), chart: null }, PAGE);
    expect(r.chart).toBeNull();
    expect(r.dropped).toEqual([]);
  });
});

describe('checkSources, a chest that does not say flat or around', () => {
  const GUIDE = 'Size\tLength (back)\tChest\nS\t24 ¼\t17\nM\t25\t18\nXXL\t27 ¼\t21 ¾\nBig\t30\t26';
  const unknownGirth = (r: ReaderOutput, kind: 'garment' | 'body' = 'garment', unit: 'in' | 'cm' = 'in'): ReaderOutput => ({
    ...r,
    chart: { ...r.chart!, girth: 'unknown', kind, unit },
  });

  it('reads it as flat when every chest is too small to go round anyone (under 65 cm), and says code decided', () => {
    const r = checkSources(unknownGirth(read({ S: { chest: text('17', 'S\t24 ¼\t17') }, XXL: { chest: text('21 ¾', 'XXL\t27 ¼\t21 ¾') } })), GUIDE);
    expect(r.chart!.girth).toBe('flat');
    expect(r.chart!.girthInferred).toContain('65 cm');
  });

  it('reads it as flat from the smallest size, even when a big size is over 65 cm (Uniqlo XXS 47.5 … 3XL 71.5)', () => {
    const sizes: [string, string][] = [['XXS', '47.5'], ['M', '56.5'], ['3XL', '71.5']];
    const page = sizes.map(([size, chest]) => `${size}\t${chest}`).join('\n');
    const values = Object.fromEntries(sizes.map(([size, chest]) => [size, { chest: text(chest, `${size}\t${chest}`) }]));
    const r = checkSources(unknownGirth(read(values), 'garment', 'cm'), page);
    expect(r.chart!.girth).toBe('flat');
    expect(r.chart!.girthInferred).toBe("the page doesn't say; the smallest size's chest is under 65 cm, too small to go round anyone");
  });

  it('leaves it unknown when the smallest chest could go round a body (30 in = 76 cm)', () => {
    const page = 'S\t30\nM\t32';
    const r = checkSources(unknownGirth(read({ S: { chest: text('30', 'S\t30') }, M: { chest: text('32', 'M\t32') } })), page);
    expect(r.chart!.girth).toBe('unknown');
    expect(r.chart!.girthInferred).toBeUndefined();
  });

  it('converts cm charts too, and counts a bust as a chest', () => {
    const page = 'Bust S 44 M 46';
    const r = checkSources(unknownGirth(read({ S: { bust: text('44', 'S 44') }, M: { bust: text('46', 'M 46') } }), 'garment', 'cm'), page);
    expect(r.chart!.girth).toBe('flat');
  });

  it('never reads a body chart as flat: a body chart measures round the body', () => {
    const body = checkSources(unknownGirth(read({ S: { chest: text('17', 'S\t24 ¼\t17') } }), 'body'), GUIDE);
    expect(body.chart!.girth).toBe('circumference');
    const page = 'Bust 2 32 4 34 6 36';
    const flatBody = read({ '2': { bust: text('32', '2 32') }, '4': { bust: text('34', '4 34') }, '6': { bust: text('36', '6 36') } });
    const r = checkSources({ ...flatBody, chart: { ...flatBody.chart!, kind: 'body', girth: 'flat' } }, page);
    expect(r.chart!.girth).toBe('circumference');
    expect(r.chart!.girthInferred).toBe('a body chart measures round the body');
  });

  it('never infers it with no chest at all', () => {
    const noChest = checkSources(unknownGirth(read({ S: { length: text('24 ¼', 'S\t24 ¼\t17') } })), GUIDE);
    expect(noChest.chart!.girth).toBe('unknown');
  });

  it('leaves a girth the page gave alone', () => {
    const r = checkSources(read({ S: { chest: text('19 1/2', 'S 19 1/2') } }), PAGE);
    expect(r.chart!.girth).toBe('flat');
    expect(r.chart!.girthInferred).toBeUndefined();
  });
});
