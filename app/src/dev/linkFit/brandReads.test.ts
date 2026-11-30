import { describe, expect, it } from 'vitest';
import sizeChart from '@choudo/core/domain/links/__fixtures__/uniqlo-size-charts-E424873-000.json';
import details from '@choudo/core/domain/links/__fixtures__/uniqlo-details-E424873-000.json';
import guide from '@choudo/core/domain/links/__fixtures__/zara-guide-616513993.json';
import search from '@choudo/core/domain/links/__fixtures__/zara-search-04174639.json';
import { parseProductLink, uniqloToSeedGarment, zaraToSeedGarment, type UniqloLink, type ZaraLink } from '@choudo/core/domain/links';
import type { SeedGarment } from '@choudo/core/domain/garments/types';
import { fromUniqlo, fromZara } from './brandReads';
import type { ReaderChart, Sourced } from './types';

const UNIQLO_URL = 'https://www.uniqlo.com/us/en/products/E424873-000/00';
const ZARA_URL = 'https://www.zara.com/us/en/interlock-long-sleeve-t-shirt-p04174639.html?v1=616513993';

/** The chart as size → key → number, to compare with core's seed rows. */
const numbers = (chart: ReaderChart<Sourced>) =>
  chart.rows.map((r) => ({ size: r.size, values: Object.fromEntries(Object.entries(r.values).map(([k, v]) => [k, Number(v.raw)])) }));
const seedNumbers = (g: SeedGarment) =>
  g.sizes.map((s) => ({ size: s.label, values: Object.fromEntries(Object.entries(s.measurements).map(([k, v]) => [k, typeof v === 'number' ? v : v.value])) }));

describe('fromUniqlo', () => {
  const part = fromUniqlo(details, sizeChart, UNIQLO_URL);
  const core = uniqloToSeedGarment(sizeChart, details, parseProductLink(UNIQLO_URL) as UniqloLink, '2026-11-30');
  if (!core.ok) throw new Error('fixture');

  it("has exactly core's sizes and numbers, in cm, sourced from Uniqlo's chart", () => {
    expect(numbers(part.chart!)).toEqual(seedNumbers(core.garment));
    expect(part.chart).toMatchObject({ kind: 'garment', unit: 'cm', girth: 'flat', lengthFrom: 'center_back', sleeveFrom: 'center_back_to_cuff' });
    expect(part.chart!.rows[0]!.values.chest).toEqual({ raw: String(core.garment.sizes[0]!.measurements.chest), source: `Uniqlo size chart › ${core.garment.sizes[0]!.label} › chest`, from: 'data' });
  });

  it('reads the name, brand and cut as core does', () => {
    expect(part).toMatchObject({ brand: 'Uniqlo', name: core.garment.name, isTop: true, garmentType: core.garment.type, sleeve: core.garment.sleeve });
  });

  it('tags a photo with no model as the shirt by itself, one with a model as worn', () => {
    // In the fixture, colour 11's main photo has no model; white's (00) has one.
    const alone = part.photos!.find((p) => p.url.includes('/goods_11_424873'));
    const worn = part.photos!.find((p) => p.url.includes('usgoods_00_424873'));
    expect(alone).toMatchObject({ shows: 'shirt-alone', view: 'front' });
    expect(worn).toMatchObject({ shows: 'worn', colour: 'WHITE', view: 'front' });
    expect(part.photos!.filter((p) => p.shows === 'shirt-alone').length).toBeGreaterThan(0);
  });

  it('lists each colour with its photo', () => {
    expect(part.colours![0]).toMatchObject({ name: 'WHITE' });
    expect(part.colours![0]!.photoUrls[0]).toContain('usgoods_00_424873');
  });
});

describe('fromZara', () => {
  const part = fromZara(search, guide, ZARA_URL);
  const core = zaraToSeedGarment(search, guide, parseProductLink(ZARA_URL) as ZaraLink, '2026-11-30');
  if (!core.ok) throw new Error('fixture');

  it("has exactly core's sizes and numbers, sourced from Zara's guide", () => {
    expect(numbers(part.chart!)).toEqual(seedNumbers(core.garment));
    expect(part.chart).toMatchObject({ kind: 'garment', unit: 'cm', girth: 'flat', lengthFrom: 'hps', sleeveFrom: 'shoulder_to_cuff' });
    expect(part.chart!.rows[0]!.values.length!.source).toMatch(/^Zara size guide › .+ › length$/);
  });

  it("leaves Zara's photos untagged", () => {
    expect(part.photos!.length).toBeGreaterThan(0);
    expect(part.photos!.every((p) => p.shows === 'other')).toBe(true);
  });
});
