import { describe, expect, it } from 'vitest';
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
    const noUnit: PageTable = { ...GUIDE, context: 'Garment measurements', cells: [['Size', 'Chest', 'Length'], ['S', '50', '70'], ['M', '52', '72']] };
    const plan = planRead({ tables: [noUnit], jsonLd: [], shopify: null, text: '' }, null);
    expect(plan.needsModel).toBe(true);
    expect(plan.skipped).toEqual([{ where: 'size-guide', reason: 'unit unknown' }]);
  });

  it("leaves top-or-not to someone else when the name doesn't say", () => {
    const plan = planRead({ tables: [GUIDE], jsonLd: [{ '@type': 'Product', name: 'The Everyday' }], shopify: null, text: '' }, null);
    expect(plan.parts.some((p) => p.part.isTop !== undefined)).toBe(false);
  });
});
