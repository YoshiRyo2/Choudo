import { describe, expect, it } from 'vitest';
import { readyFetchedGarment } from '@choudo/core/domain/links';
import type { SeedGarment } from '@choudo/core/domain/garments/types';
import { NO_PHOTO_RATIOS } from './proportions';
import { estimatedSeed, garmentSeed, soldSizesMatch } from './toGarment';
import { bodyRead, garmentRead, v } from './testReads';

const ctx = { url: 'https://brand.example/products/crew-tee', capturedOn: '2026-11-30', colourName: 'Black' };

function ok(r: SeedGarment | { error: string }): SeedGarment {
  if ('error' in r) throw new Error(r.error);
  return r;
}

const valueOf = (m: SeedGarment['sizes'][number]['measurements'][string & keyof SeedGarment['sizes'][number]['measurements']]) =>
  typeof m === 'number' ? m : m?.value;

describe('garmentSeed', () => {
  it('keeps an inch, flat chart as printed, so core converts once', () => {
    const g = ok(garmentSeed(garmentRead(), ctx));
    expect(g.chart.unit).toBe('in');
    expect(g.chart.girth).toBe('flat');
    expect(g.chart.definitions).toEqual({ length: 'hps' });
    expect(g.source).toMatchObject({ placeholder: false, tier: 'D', url: ctx.url, capturedOn: '2026-11-30' });
    expect(g.source.notes).toBe("Garment measurements read from Brand's page (link-fit test).");
    expect(g.category).toBe('top');
    expect(g.id).toMatch(/^linkfit-[0-9a-f]{8}$/);
    const ready = readyFetchedGarment(g);
    expect(ready).not.toBeNull();
    // 18 in flat, doubled, in cm.
    expect(ready!.sizes[0]!.measurements.chest).toBeCloseTo(18 * 2 * 2.54);
  });

  it('keeps a circumference chart as circumference', () => {
    const read = garmentRead();
    const g = ok(garmentSeed({ ...read, chart: { ...read.chart!, girth: 'circumference', unit: 'cm' } }, ctx));
    expect(g.chart.girth).toBe('circumference');
  });

  it('copies a known sleeve definition, and treats bust as chest', () => {
    const read = garmentRead({ sleeve: 'long', garmentType: 'long-sleeve-tee' });
    const rows = [{ size: 'M', values: { bust: v(20), length: v(28), sleeve: v(24) } }];
    const g = ok(garmentSeed({ ...read, chart: { ...read.chart!, sleeveFrom: 'shoulder_to_cuff', rows } }, ctx));
    expect(g.chart.definitions).toEqual({ length: 'hps', sleeve: 'shoulder_to_cuff' });
    expect(g.sizes).toEqual([{ label: 'M', measurements: { chest: 20, length: 28, sleeve: 24 } }]);
    expect(readyFetchedGarment(g)).not.toBeNull();
  });

  it('draws only the sizes sold, in chart order', () => {
    expect(ok(garmentSeed(garmentRead({ sizesSold: [' l', 'S', 'm '] }), ctx)).sizes.map((s) => s.label)).toEqual(['S', 'M', 'L']);
    expect(ok(garmentSeed(garmentRead(), ctx)).sizes).toHaveLength(5);
  });

  it('draws every chart size when no size sold matches the chart\'s labels', () => {
    const read = garmentRead({ sizesSold: ['Small', 'Medium'] });
    expect(ok(garmentSeed(read, ctx)).sizes).toHaveLength(5);
    expect(soldSizesMatch(read)).toBe(false);
    expect(soldSizesMatch(garmentRead({ sizesSold: ['S'] }))).toBe(true);
    expect(soldSizesMatch(garmentRead())).toBe(true);
    expect(ok(estimatedSeed(bodyRead({ sizesSold: ['0', '2', '4'] }), NO_PHOTO_RATIOS, ctx)).sizes).toHaveLength(3);
  });

  it('matches a size sold with a region before it ("US 0") to the chart\'s "0"', () => {
    const chart = bodyRead().chart!;
    const read = bodyRead({
      chart: { ...chart, rows: ['0', '2', '4', '14'].map((size, i) => ({ size, values: { bust: { ...chart.rows[0]!.values.bust!, value: 32 + i * 2 } } })) },
      sizesSold: ['US 0', 'US 2', 'US 4'],
    });
    expect(soldSizesMatch(read)).toBe(true);
    expect(ok(estimatedSeed(read, NO_PHOTO_RATIOS, ctx)).sizes.map((s) => s.label)).toEqual(['0', '2', '4']);
  });

  it('is the same id for the same link', () => {
    expect(ok(garmentSeed(garmentRead(), ctx)).id).toBe(ok(garmentSeed(garmentRead(), ctx)).id);
    expect(ok(garmentSeed(garmentRead(), { ...ctx, url: 'https://brand.example/other' })).id).not.toBe(ok(garmentSeed(garmentRead(), ctx)).id);
  });

  it('refuses a body chart and a non-top', () => {
    expect(garmentSeed(bodyRead(), ctx)).toHaveProperty('error');
    expect(garmentSeed(garmentRead({ isTop: false }), ctx)).toEqual({ error: 'Tops only in this test.' });
  });

  it('refuses a read with no usable sizes', () => {
    const read = garmentRead();
    expect(garmentSeed({ ...read, chart: { ...read.chart!, rows: [{ size: 'M', values: { chest: v(20) } }] } }, ctx)).toHaveProperty('error');
  });
});

describe('sleeveless tops', () => {
  it('builds a halter, a cami and a strapless top as a sleeveless tee core accepts', () => {
    for (const neckline of ['halter', 'cami', 'strapless'] as const) {
      const g = ok(garmentSeed(garmentRead({ sleeve: 'none', neckline }), ctx));
      expect(g).toMatchObject({ type: 'tee', sleeve: 'none', neckline });
      expect(readyFetchedGarment(g), neckline).not.toBeNull();
    }
  });

  it('draws sleeve "none" alone as a cami, and a sleeveless neckline with no sleeve as sleeveless', () => {
    expect(ok(garmentSeed(garmentRead({ sleeve: 'none', neckline: null }), ctx))).toMatchObject({ sleeve: 'none', neckline: 'cami' });
    expect(ok(garmentSeed(garmentRead({ sleeve: null, neckline: 'strapless' }), ctx))).toMatchObject({ type: 'tee', sleeve: 'none', neckline: 'strapless' });
  });

  it('keeps a sleeve the read names over a sleeveless neckline', () => {
    const long = ok(garmentSeed(garmentRead({ sleeve: 'long', garmentType: 'long-sleeve-tee', neckline: 'halter' }), ctx));
    expect(long).toMatchObject({ type: 'long-sleeve-tee', sleeve: 'long' });
    expect(long.neckline).toBeUndefined();
    expect(readyFetchedGarment(long)).not.toBeNull();
  });

  it('keeps sleeves on a shirt or a knit, and tees as they were', () => {
    const shirt = ok(garmentSeed(garmentRead({ garmentType: 'button-up', sleeve: 'none', neckline: 'halter' }), ctx));
    expect(shirt).toMatchObject({ type: 'button-up', sleeve: 'short' });
    expect(shirt.neckline).toBeUndefined();
    expect(ok(garmentSeed(garmentRead({ neckline: 'v' }), ctx))).toMatchObject({ type: 'tee', sleeve: 'short', neckline: 'v' });
    expect(ok(garmentSeed(garmentRead({ sleeve: null, garmentType: 'long-sleeve-tee' }), ctx))).toMatchObject({ sleeve: 'long' });
  });
});

describe('estimatedSeed', () => {
  it('adds the fit words\' ease to the bust midpoint, and the photo\'s length', () => {
    const g = ok(estimatedSeed(bodyRead({ fitWords: [{ raw: 'Relaxed fit', source: 'Relaxed fit', from: 'text' }] }), { lengthToChestFlat: 1.3, sleeveToChestFlat: null }, ctx));
    const m = g.sizes.find((s) => s.label === 'M')!.measurements;
    expect(valueOf(m.chest)).toBeCloseTo(34.5 * 2.54 + 8, 1);
    expect(valueOf(m.length)).toBeCloseTo(((34.5 * 2.54 + 8) / 2) * 1.3, 1);
    expect(m.sleeve).toBeUndefined();
    expect(g.fitIntent).toBe('relaxed');
    expect(g.source.tier).toBe('F');
    expect(g.source.notes).toBe("Estimated from Princess Polly's body chart and the photo's proportions (link-fit test).");
    expect(g.chart).toEqual({ unit: 'cm', girth: 'circumference', definitions: { length: 'hps', sleeve: 'shoulder_to_cuff' } });
    expect(readyFetchedGarment(g)).not.toBeNull();
  });

  it('gives a long sleeve its photo ratio', () => {
    const g = ok(estimatedSeed(bodyRead({ sleeve: 'long', garmentType: 'long-sleeve-tee' }), { lengthToChestFlat: 1.3, sleeveToChestFlat: 1.4 }, ctx));
    const m = g.sizes[0]!.measurements;
    expect(valueOf(m.sleeve)).toBeCloseTo((valueOf(m.chest)! / 2) * 1.4, 1);
    expect(readyFetchedGarment(g)).not.toBeNull();
  });

  it('gives no sleeve without a photo, and still makes a garment', () => {
    const g = ok(estimatedSeed(bodyRead({ sleeve: 'long', garmentType: 'long-sleeve-tee' }), NO_PHOTO_RATIOS, ctx));
    expect(g.sizes.every((s) => s.measurements.sleeve === undefined)).toBe(true);
    expect(readyFetchedGarment(g)).not.toBeNull();
  });

  it('refuses a garment chart and a non-top', () => {
    expect(estimatedSeed(garmentRead(), NO_PHOTO_RATIOS, ctx)).toHaveProperty('error');
    expect(estimatedSeed(bodyRead({ isTop: false }), NO_PHOTO_RATIOS, ctx)).toEqual({ error: 'Tops only in this test.' });
  });
});
