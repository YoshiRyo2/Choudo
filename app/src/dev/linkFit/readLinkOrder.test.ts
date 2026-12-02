import { describe, expect, it } from 'vitest';
import { mergeRead } from './mergeRead';
import { fitIntentFromWords } from './proportions';
import { planRead } from './readLinkOrder';
import type { PageTable } from './tableChart';

const GUIDE: PageTable = {
  where: 'size-guide',
  context: 'Garment measurements (cm)',
  cells: [
    ['Size', 'Chest width', 'Length'],
    ['S', '50', '70'],
    ['M', '52', '72'],
  ],
};
const SHIPPING: PageTable = { where: 'page', context: 'Delivery', cells: [['Method', 'Cost'], ['Standard', '$5']] };
const SHOPIFY = {
  title: 'Boxy Crew Tee',
  vendor: 'Small Label',
  options: [{ name: 'Size', position: 1, values: ['S', 'M'] }],
  variants: [
    { option1: 'S', available: true },
    { option1: 'M', available: true },
  ],
  images: [],
};

describe('planRead', () => {
  it('reads a Shopify page with a size-guide table by code alone', () => {
    const plan = planRead({ tables: [SHIPPING, GUIDE], jsonLd: [], shopify: SHOPIFY, text: '' }, null);
    expect(plan.needsModel).toBe(false);
    expect(plan.parts.every((p) => p.by === 'code')).toBe(true);
    const chart = plan.parts.find((p) => p.part.chart)?.part.chart;
    expect(chart?.rows.map((r) => r.size)).toEqual(['S', 'M']);
    expect(plan.parts.find((p) => p.part.name)?.part.name).toBe('Boxy Crew Tee');
    expect(plan.skipped).toEqual([{ where: 'page', reason: 'not-a-size-chart' }]);
  });

  it("adds what the name says: a tee is a top", () => {
    const plan = planRead({ tables: [GUIDE], jsonLd: [], shopify: SHOPIFY, text: '' }, null);
    expect(plan.parts.find((p) => p.part.garmentType)?.part).toMatchObject({ isTop: true, garmentType: 'tee', sleeve: 'short' });
  });

  it("reads a sleeveless style from the product's description", () => {
    const top = { ...SHOPIFY, title: 'Betsey Ring Detail Tie Neck Top', body_html: '<p>Halter neckline</p><ul><li>Ring detail</li></ul>' };
    const plan = planRead({ tables: [GUIDE], jsonLd: [], shopify: top, text: '' }, null);
    expect(plan.parts.find((p) => p.part.garmentType)?.part).toMatchObject({ isTop: true, garmentType: 'tee', sleeve: 'none', neckline: 'halter' });
  });

  it('needs the model when there is no chart', () => {
    const plan = planRead({ tables: [], jsonLd: [{ '@type': 'Product', name: 'Ribbed Tank' }], shopify: null, text: 'Ribbed Tank' }, null);
    expect(plan.needsModel).toBe(true);
    expect(plan.parts.find((p) => p.part.name)?.part.name).toBe('Ribbed Tank');
  });

  it('needs the model when there is no name, and reports a table it could not read', () => {
    const noUnit: PageTable = { ...GUIDE, context: 'Garment measurements', cells: [['Size', 'Chest', 'Length'], ['S', '50', '38.5'], ['M', '52', '39']] };
    const plan = planRead({ tables: [noUnit], jsonLd: [], shopify: null, text: '' }, null);
    expect(plan.needsModel).toBe(true);
    expect(plan.skipped).toEqual([{ where: 'size-guide', reason: 'unit unknown' }]);
  });

  it("leaves top-or-not to someone else when the name doesn't say", () => {
    const plan = planRead({ tables: [GUIDE], jsonLd: [{ '@type': 'Product', name: 'The Everyday' }], shopify: null, text: '' }, null);
    expect(plan.parts.some((p) => p.part.isTop !== undefined)).toBe(false);
  });

  it("reads one size's garment measurements off the page text", () => {
    const text = 'Boxy Crew Tee\nMeasurements taken from size Small\n- Chest: 26"\n- Length: 17.5"';
    const plan = planRead({ tables: [], jsonLd: [], shopify: SHOPIFY, text }, null);
    const sample = plan.parts.find((p) => p.part.garmentSample)?.part.garmentSample;
    expect(sample).toMatchObject({ size: 'S', unit: 'in' });
    expect(sample!.values.chest).toEqual({ raw: '26', source: '- Chest: 26"', from: 'text' });
  });

  it("reads them from the description when the page text hasn't them, sourced to the description", () => {
    const shopify = { ...SHOPIFY, body_html: '<p>Measurements taken from size Small</p><p>Length: 17.5"</p>' };
    const plan = planRead({ tables: [], jsonLd: [], shopify, text: 'Boxy Crew Tee' }, null);
    const sample = plan.parts.find((p) => p.part.garmentSample)?.part.garmentSample;
    expect(sample!.values.length).toEqual({ raw: '17.5', source: 'description › "Length: 17.5""', from: 'data' });
  });
});

describe('planRead, fit words in the product name', () => {
  const read = (title: string, body_html = '') => mergeRead(planRead({ tables: [GUIDE], jsonLd: [], shopify: { ...SHOPIFY, title, body_html }, text: '' }, null).parts);

  it('takes a fit word from the name (Edikted So Sweet Baby T Shirt reads slim)', () => {
    const { fitWords } = read('So Sweet Baby T Shirt');
    expect(fitWords).toContainEqual({ raw: 'So Sweet Baby T Shirt', source: 'product name › "So Sweet Baby T Shirt"', from: 'data' });
    expect(fitIntentFromWords(fitWords.map((w) => w.raw))).toBe('slim');
  });

  it('adds no fit word for a name with none', () => {
    expect(read('Organic Cotton VintageSoft T-Shirt').fitWords).toEqual([]);
  });

  it("keeps the description's fit words beside the name's", () => {
    const { fitWords } = read('Boxy Crew Tee', '<p>Relaxed through the body</p>');
    expect(fitWords.map((w) => w.raw)).toEqual(expect.arrayContaining(['Boxy Crew Tee', 'Relaxed through the body']));
  });
});
