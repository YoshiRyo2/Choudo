import { describe, expect, it } from 'vitest';
import { capPhotos, MAX_READ_PHOTOS, mergeRead, type ReadPart } from './mergeRead';
import brandy from './__fixtures__/brandy-ava-shopify.json';
import { fromShopify } from './productData';
import type { ReaderChart, Sourced } from './types';

const chart = (source: string): ReaderChart<Sourced> => ({
  kind: 'garment',
  unit: 'cm',
  girth: 'flat',
  lengthFrom: 'hps',
  sleeveFrom: 'unknown',
  rows: [{ size: 'M', values: { chest: { raw: '50', source, from: 'data' } } }],
});

describe('mergeRead', () => {
  it("lets a brand reader's chart win over a code table's", () => {
    const r = mergeRead([
      { by: 'code', part: { name: 'Tee', chart: chart('page table › M › Chest') } },
      { by: 'uniqlo', part: { name: 'Crew Neck T-Shirt', chart: chart('Uniqlo size chart › M › chest') } },
    ]);
    expect(r.chart!.rows[0]!.values.chest!.source).toBe('Uniqlo size chart › M › chest');
    expect(r.chart!.readBy).toBe('uniqlo');
    expect(r.name).toBe('Crew Neck T-Shirt');
    expect(r.readBy).toBe('uniqlo');
  });

  it("fills only what's still empty from the local model", () => {
    const r = mergeRead([
      { by: 'local-model', part: { name: 'Model name', brand: 'Model brand', chart: chart('M 50') } },
      { by: 'code', part: { name: 'Tee', chart: chart('page table › M › Chest') } },
    ]);
    expect(r.name).toBe('Tee');
    expect(r.brand).toBe('Model brand');
    expect(r.chart!.readBy).toBe('code');
    expect(r.readBy).toBe('code');
  });

  it("takes the local model's chart when no other reader found one", () => {
    const r = mergeRead([
      { by: 'code', part: { name: 'Tee', chart: null } },
      { by: 'local-model', part: { chart: chart('M 50') } },
    ]);
    expect(r.chart!.readBy).toBe('local-model');
  });

  it("is a product only with a name; empty fields get the reader's defaults", () => {
    const r = mergeRead([{ by: 'code', part: {} }]);
    expect(r).toMatchObject({ found: 'not-a-product', brand: '', name: '', isTop: false, colours: [], photos: [], sizesSold: null, fitWords: [], chart: null });
    expect(mergeRead([{ by: 'code', part: { name: 'Tee' } }]).found).toBe('product');
  });

  it("makes a description's numbers the only row when one size is sold and no table chart was found", () => {
    const part: ReadPart = {
      name: 'Tee',
      sizesSold: ['One Size'],
      oneSize: { unit: 'in', values: { length: { raw: '22', source: 'description › "Length: 22""', from: 'data' } } },
    };
    const r = mergeRead([{ by: 'code', part }]);
    expect(r.chart).toEqual({
      kind: 'garment',
      unit: 'in',
      girth: 'unknown',
      lengthFrom: 'unknown',
      sleeveFrom: 'unknown',
      rows: [{ size: 'One Size', values: { length: { raw: '22', source: 'description › "Length: 22""', from: 'data' } } }],
      readBy: 'code',
    });
    expect(mergeRead([{ by: 'code', part: { ...part, sizesSold: ['S', 'M'] } }]).chart).toBeNull();
  });

  describe('a single-size garment sample', () => {
    const sample = { size: 'S', unit: 'in' as const, lengthFrom: 'hps' as const, values: { length: { raw: '24.00', source: '24.00"', from: 'text' as const } } };

    it('becomes a one-row garment chart when no reader found a chart', () => {
      const r = mergeRead([{ by: 'code', part: { name: 'Tee', sizesSold: ['XS', 'S', 'M'], garmentSample: sample } }]);
      expect(r.chart).toEqual({
        kind: 'garment',
        unit: 'in',
        girth: 'unknown',
        lengthFrom: 'hps',
        sleeveFrom: 'unknown',
        rows: [{ size: 'S', values: sample.values }],
        readBy: 'code',
      });
      expect(r.garmentSample).toBeNull();
    });

    it("leaves a length's start unknown when the page didn't say", () => {
      const { lengthFrom: _l, ...plain } = sample;
      void _l;
      expect(mergeRead([{ by: 'code', part: { name: 'Tee', garmentSample: plain } }]).chart!.lengthFrom).toBe('unknown');
    });

    it('is kept beside a body chart (Abercrombie), never replacing it', () => {
      const body = { ...chart('size guide table › S › Bust'), kind: 'body' as const };
      const r = mergeRead([{ by: 'code', part: { name: 'Tee', chart: body, garmentSample: sample } }]);
      expect(r.chart!.kind).toBe('body');
      expect(r.garmentSample).toEqual(sample);
    });
  });
});

describe('mergeRead, a sold-out one-size top (Brandy Melville Ava)', () => {
  it("makes the description's one-size numbers a one-row cm garment chart", () => {
    const part = fromShopify(brandy.shopify, 'https://us.brandymelville.com/products/ava-stay-weird-top');
    const r = mergeRead([{ by: 'code', part }]);
    expect(r.chart).toMatchObject({ kind: 'garment', unit: 'cm' });
    expect(r.chart!.rows).toHaveLength(1);
    expect(r.chart!.rows[0]!.size).toBe('XS/S');
    expect(r.chart!.rows[0]!.values.length?.raw).toBe('52');
    expect(r.chart!.rows[0]!.values.bust?.raw).toBe('39');
  });
});

describe('mergeRead, fit words', () => {
  const word = (raw: string) => ({ raw, source: `description › "${raw}"`, from: 'data' as const });

  it("keeps every code part's fit words, each once", () => {
    const r = mergeRead([
      { by: 'code', part: { fitWords: [word('Relaxed fit')] } },
      { by: 'code', part: { fitWords: [word('Boxy Tee'), word('Relaxed fit')] } },
    ]);
    expect(r.fitWords.map((w) => w.raw)).toEqual(['Relaxed fit', 'Boxy Tee']);
  });

  it("takes the local model's fit words only when code found none", () => {
    expect(mergeRead([{ by: 'code', part: { fitWords: [word('Slim fit')] } }, { by: 'local-model', part: { fitWords: [word('Oversized')] } }]).fitWords.map((w) => w.raw)).toEqual(['Slim fit']);
    expect(mergeRead([{ by: 'code', part: {} }, { by: 'local-model', part: { fitWords: [word('Oversized')] } }]).fitWords.map((w) => w.raw)).toEqual(['Oversized']);
  });
});

describe('capPhotos', () => {
  type Shows = 'shirt-alone' | 'worn' | 'other';
  const photo = (url: string, shows: Shows) => ({ url, shows, view: 'other' as const, colour: null });
  const many = (n: number, prefix: string, shows: Shows) => Array.from({ length: n }, (_, i) => photo(`https://x.com/${prefix}${i}.jpg`, shows));
  const readWith = (photos: ReturnType<typeof photo>[], colours: { name: string; photoUrls: string[] }[] = []) => ({ ...mergeRead([{ by: 'code', part: { name: 'Tee' } }]), photos, colours });

  it('keeps 40 of 115 untagged photos (Gap)', () => {
    expect(MAX_READ_PHOTOS).toBe(40);
    const capped = capPhotos(readWith(many(115, 'o', 'other')));
    expect(capped.photos).toHaveLength(40);
    expect(capped.photos[0]!.url).toBe('https://x.com/o0.jpg');
  });

  it("keeps the reader's shirt-alone photos when they come after 50 others (Uniqlo)", () => {
    const capped = capPhotos(readWith([...many(50, 'o', 'other'), ...many(3, 's', 'shirt-alone')]));
    expect(capped.photos.filter((p) => p.shows === 'shirt-alone').map((p) => p.url)).toEqual(['https://x.com/s0.jpg', 'https://x.com/s1.jpg', 'https://x.com/s2.jpg']);
    expect(capped.photos.filter((p) => p.shows === 'other')).toHaveLength(37);
    expect(capped.photos[0]!.shows).toBe('shirt-alone');
  });

  it("drops a colour's photo cut from the list, keeps one never in it, and caps each colour", () => {
    const photos = many(45, 'o', 'other');
    const kept = photos[0]!.url;
    const cut = photos[44]!.url;
    const elsewhere = 'https://x.com/colour-only.jpg';
    const capped = capPhotos(readWith(photos, [{ name: 'Black', photoUrls: [kept, cut, elsewhere] }, { name: 'White', photoUrls: many(50, 'w', 'other').map((p) => p.url) }]));
    expect(capped.colours[0]!.photoUrls).toEqual([kept, elsewhere]);
    expect(capped.colours[1]!.photoUrls).toHaveLength(40);
  });
});
