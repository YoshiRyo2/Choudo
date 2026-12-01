import { describe, expect, it } from 'vitest';
import { bestChart, chartFromTable, twinUnits, unitByMagnitude, type PageTable } from './tableChart';
import uniqloTables from './__fixtures__/uniqlo-E482766-tables.json';

const chartOf = (t: PageTable) => {
  const r = chartFromTable(t);
  if (!('chart' in r)) throw new Error(`skipped: ${r.skip.reason}`);
  return r.chart;
};

/** Uniqlo's drawer: sizes as rows, every measurement in cm and in inches. */
const UNIQLO: PageTable = {
  where: 'size-guide',
  context: 'Product measurements',
  cells: [
    ['Size', 'Length (back)', 'Length (back)', 'Shoulder width', 'Shoulder width', 'Chest', 'Chest', 'Sleeve Length (center back)', 'Sleeve Length (center back)'],
    ['', 'cm', 'in', 'cm', 'in', 'cm', 'in', 'cm', 'in'],
    ['S', '64', '25 1/4', '43', '17', '48', '19', '41', '16 1/4'],
    ['M', '66', '26', '45', '17 3/4', '50', '19 3/4', '42', '16 1/2'],
    ['L', '68', '26 3/4', '47', '18 1/2', '53', '21', '43', '17'],
  ],
};

describe('chartFromTable', () => {
  it('reads a table with sizes as rows and both units in cm only', () => {
    const chart = chartOf(UNIQLO);
    expect(chart).toMatchObject({ kind: 'garment', unit: 'cm', girth: 'unknown', lengthFrom: 'center_back', sleeveFrom: 'center_back_to_cuff' });
    expect(chart.rows.map((r) => r.size)).toEqual(['S', 'M', 'L']);
    expect(chart.rows[1]!.values).toEqual({
      length: { raw: '66', source: 'size guide table › M › Length (back) cm', from: 'data' },
      shoulder: { raw: '45', source: 'size guide table › M › Shoulder width cm', from: 'data' },
      chest: { raw: '50', source: 'size guide table › M › Chest cm', from: 'data' },
      sleeve: { raw: '42', source: 'size guide table › M › Sleeve Length (center back) cm', from: 'data' },
    });
  });

  it('reads cm when the units are rows, never a mix', () => {
    const chart = chartOf({
      where: 'page',
      context: 'Garment measurements',
      cells: [
        ['', 'S', 'M'],
        ['Chest (cm)', '96', '100'],
        ['Chest (in)', '37 3/4', '39 1/4'],
        ['Length (in)', '27', '28'],
        ['Length (cm)', '68', '71'],
      ],
    });
    expect(chart.unit).toBe('cm');
    expect(chart.rows[0]!.values).toEqual({
      chest: { raw: '96', source: 'page table › S › Chest (cm)', from: 'data' },
      length: { raw: '68', source: 'page table › S › Length (cm)', from: 'data' },
    });
  });

  it('reads a body chart with sizes as columns the same as rows', () => {
    const chart = chartOf({
      where: 'size-guide',
      context: 'Body measurements',
      cells: [
        ['Size', 'US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12'],
        ['Bust (in)', '31', '32', '33', '34', '35.5', '37', '38.5'],
        ['Waist (in)', '24', '25', '26', '27', '28.5', '30', '31.5'],
        ['Hips (in)', '34', '35', '36', '37', '38.5', '40', '41.5'],
      ],
    });
    expect(chart).toMatchObject({ kind: 'body', unit: 'in', girth: 'circumference', lengthFrom: 'unknown', sleeveFrom: 'unknown' });
    expect(chart.rows.map((r) => r.size)).toEqual(['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12']);
    expect(chart.rows[4]!.values.bust).toEqual({ raw: '35.5', source: 'size guide table › US 8 › Bust (in)', from: 'data' });
    expect(Object.keys(chart.rows[0]!.values)).toEqual(['bust', 'waist', 'hips']);
  });

  const PIT: PageTable = {
    where: 'page',
    context: 'Measurements (inches)',
    cells: [
      ['Size', 'Pit to pit', 'Length'],
      ['S', '20', '28'],
      ['M', '21', '29'],
      ['L', '22', '30'],
    ],
  };

  it('reads a pit-to-pit table as a flat garment chart', () => {
    const chart = chartOf(PIT);
    expect(chart).toMatchObject({ kind: 'garment', unit: 'in', girth: 'flat', lengthFrom: 'unknown' });
    expect(chart.rows[2]!.values.chest).toEqual({ raw: '22', source: 'page table › L › Pit to pit', from: 'data' });
  });

  it('reads the same table with no unit anywhere as inches from its lengths (28–30 is no cm length)', () => {
    expect(chartOf({ ...PIT, context: 'Measurements' }).unit).toBe('in');
  });

  it('never guesses a unit: no unit anywhere and lengths of 38–40, which could be either, is skipped', () => {
    const between: PageTable = { ...PIT, context: 'Measurements', cells: [PIT.cells[0]!, ['S', '20', '38.5'], ['M', '21', '39'], ['L', '22', '39.5']] };
    expect(chartFromTable(between)).toEqual({ skip: { where: 'page', reason: 'unit unknown' } });
  });

  it('reads a unit printed in every value', () => {
    const chart = chartOf({ ...PIT, context: 'Measurements', cells: PIT.cells.map((row, i) => (i === 0 ? row : row.map((c, j) => (j ? `${c}"` : c)))) });
    expect(chart.unit).toBe('in');
  });

  it('skips a table with no sizes', () => {
    expect(
      chartFromTable({
        where: 'page',
        context: 'Shipping',
        cells: [
          ['Method', 'Cost', 'Days'],
          ['Standard', '$5', '5-7'],
          ['Express', '$15', '2'],
        ],
      }),
    ).toEqual({ skip: { where: 'page', reason: 'not-a-size-chart' } });
  });

  it('skips a table of sizes with no measurement it knows', () => {
    expect(
      chartFromTable({
        where: 'size-guide',
        context: 'International sizes (cm)',
        cells: [
          ['US', 'UK', 'EU'],
          ['S', '8', '36'],
          ['M', '10', '38'],
        ],
      }),
    ).toEqual({ skip: { where: 'size-guide', reason: 'no measurements' } });
  });

  it('reads length from the high point of the shoulder and a sleeve from the shoulder', () => {
    const chart = chartOf({
      where: 'page',
      context: 'cm',
      cells: [
        ['Size', 'Chest width', 'Body length (HPS)', 'Sleeve from shoulder'],
        ['S', '50', '70', '20'],
        ['M', '52', '72', '21'],
      ],
    });
    expect(chart).toMatchObject({ girth: 'flat', lengthFrom: 'hps', sleeveFrom: 'shoulder_to_cuff' });
  });
});

/** Uniqlo's real drawer (captured 30 Nov 2026): tabs "Product Size / Body Size", a "CM IN" toggle showing inches. */
const DRAWER_TAIL = ' Click here for measuring instructions. CM IN · Compare Sizes Compare all product measurements with previous purchases On-Model Product Length Guide';
const UNIQLO_DRAWER: PageTable = {
  where: 'size-guide',
  context: `Product Size Body Size The dimensions shown below are the actual measurements of the product.${DRAWER_TAIL}`,
  cells: [
    ['Size', 'Length (back)', 'Shoulder width (seam to seam)', 'Chest', 'Sleeve Length (center back)'],
    ['XXS', '22 ¾', '13 ½', '15', '12 ¾'],
    ['M', '25', '14 ¾', '18', '14'],
    ['XXL', '27 ¼', '16 ¼', '21 ¾', '15 ½'],
  ],
};
const UNIQLO_BODY: PageTable = {
  where: 'size-guide',
  context: `Product Size Body Size The dimensions shown below are body size measurements that correspond with a product's size.${DRAWER_TAIL}`,
  cells: [
    ['Size', 'Bust', 'Waist', 'Hip'],
    ['XXS', '29 ½ - 32 29 ½ to 32', '22 ½ - 24 ¾ 22 ½ to 24 ¾', '32 ¾ - 35 32 ¾ to 35'],
    ['XXL', '41 ¼ - 43 ¾ 41 ¼ to 43 ¾', '34 ¼ - 36 ½ 34 ¼ to 36 ½', '44 ½ - 46 ¾ 44 ½ to 46 ¾'],
  ],
};

describe("Uniqlo's real size-guide drawer", () => {
  it("reads the product's actual measurements as a garment chart, though the tabs say Body Size", () => {
    expect(chartOf(UNIQLO_DRAWER).kind).toBe('garment');
    expect(chartOf(UNIQLO_BODY).kind).toBe('body');
  });

  it('reads inches when a "CM IN" toggle names both units and the values are fractions', () => {
    expect(chartOf(UNIQLO_DRAWER).unit).toBe('in');
    expect(chartOf(UNIQLO_BODY).unit).toBe('in');
  });

  it('reads cm from the lengths when both units are named and the values are plain numbers', () => {
    const plain: PageTable = { ...UNIQLO_DRAWER, cells: [UNIQLO_DRAWER.cells[0]!, ['S', '61', '43', '48', '41'], ['M', '64', '45', '51', '42']] };
    expect(chartOf(plain).unit).toBe('cm');
  });

  it('never guesses when both units are named and the numbers could be either', () => {
    // No length; a flat chest of 48–51 cm could as well be a 48–51 in circumference.
    const noLength: PageTable = { ...UNIQLO_DRAWER, cells: [['Size', 'Shoulder width', 'Chest'], ['S', '43', '48'], ['M', '45', '51']] };
    expect(chartFromTable(noLength)).toEqual({ skip: { where: 'size-guide', reason: 'unit unknown' } });
  });
});

describe('bestChart', () => {
  const BODY_ON_PAGE: PageTable = {
    where: 'page',
    context: 'Body measurements (cm)',
    cells: [
      ['Size', 'Bust', 'Waist', 'Hips'],
      ['XS', '80', '62', '86'],
      ['S', '84', '66', '90'],
      ['M', '88', '70', '94'],
      ['L', '92', '74', '98'],
    ],
  };
  const SHIPPING: PageTable = { where: 'page', context: '', cells: [['Method', 'Cost'], ['Standard', '$5']] };

  it("picks the size guide's garment chart over a body chart on the page", () => {
    const { chart, skipped } = bestChart([SHIPPING, BODY_ON_PAGE, UNIQLO]);
    expect(chart!.kind).toBe('garment');
    expect(chart!.rows[0]!.values.chest!.source).toBe('size guide table › S › Chest cm');
    expect(skipped).toEqual([{ where: 'page', reason: 'not-a-size-chart' }]);
  });

  it('picks a garment chart over a body chart in the same place', () => {
    const garment: PageTable = { ...UNIQLO, where: 'page' };
    expect(bestChart([BODY_ON_PAGE, garment]).chart!.kind).toBe('garment');
  });

  it('is null with nothing readable, every table listed as skipped', () => {
    expect(bestChart([SHIPPING])).toEqual({ chart: null, skipped: [{ where: 'page', reason: 'not-a-size-chart' }] });
  });
});

describe("Edikted's chart printed twice under an in / cm toggle", () => {
  const header = ['Size', 'Bust', 'Waist', 'Hip'];
  const inches: PageTable = {
    where: 'page',
    context: 'Measurement unit in cm',
    cells: [header, ['XS', '31.5–32.5', '24–25', '33–34.5'], ['S', '32.5–34', '25–27', '35–36.5'], ['M', '34–35.5', '27.5–29.5', '37–38.5']],
  };
  const cm: PageTable = {
    where: 'page',
    context: 'Size Bust Waist Hip XS 31.5–32.5 24–25 33–34.5',
    cells: [header, ['XS', '80–82.5', '61–63.5', '83.8–87.6'], ['S', '82.5–86.4', '63.5–68.6', '88.9–92.7'], ['M', '86.4–90.2', '69.8–74.9', '94–97.8']],
  };

  it('finds the units from the two tables (2.54 apart) and reads the cm one', () => {
    expect(twinUnits([inches, cm])).toEqual(new Map([[0, 'in'], [1, 'cm']]));
    const { chart, skipped } = bestChart([inches, cm]);
    expect(skipped).toEqual([]);
    expect(chart?.unit).toBe('cm');
    expect(chart?.rows[0]?.values.bust?.raw).toBe('80–82.5');
  });

  it('reads one such table alone by its magnitude: busts of 80 and up are cm, of 31–36 inches', () => {
    expect(bestChart([cm]).chart?.unit).toBe('cm');
    expect(bestChart([inches]).chart?.unit).toBe('in');
  });

  it('pairs tables whose sizes are numbers (only the measurements are compared)', () => {
    const numbered = (t: PageTable): PageTable => ({ ...t, cells: t.cells.map((r, i) => (i === 0 ? r : [String(i * 2), ...r.slice(1)])) });
    expect(twinUnits([numbered(inches), numbered(cm)])).toEqual(new Map([[0, 'in'], [1, 'cm']]));
  });

  it("doesn't pair two tables of different charts", () => {
    const other: PageTable = { ...cm, cells: cm.cells.map((r, i) => (i === 0 ? r : [r[0]!, '90', '70', '95'])) };
    expect(twinUnits([inches, other]).size).toBe(0);
  });
});

describe("Zara's US size guide, opened on IN and then switched to CM", () => {
  const context = 'CM IN · Consult how we measure the garment · PRODUCT DIMENSIONS Measurements may show slight variations due to the production process. The garment is measured flat';
  const head = ['ZONE', 'S', 'M', 'L'];
  const inches: PageTable = {
    where: 'size-guide',
    context,
    cells: [head, ['Chest', '18.1', '18.9', '19.7'], ['Front length', '22.8', '23.6', '24.4'], ['Sleeve length', '7.5', '7.7', '7.9'], ['Back width', '16.7', '17.1', '17.5'], ['Arm circumference', '5.7', '6.1', '6.5']],
  };
  const cm: PageTable = {
    where: 'size-guide',
    context,
    cells: [head, ['Chest', '46', '48', '50'], ['Front length', '58', '60', '62'], ['Sleeve length', '19', '19.5', '20'], ['Back width', '42.5', '43.5', '44.5'], ['Arm circumference', '14.5', '15.5', '16.5']],
  };

  it('reads inches alone from the lengths (22.8–24.4 is no cm length)', () => {
    expect(bestChart([inches]).chart?.unit).toBe('in');
  });

  it('reads the cm table, flat, once both are captured', () => {
    const { chart, skipped } = bestChart([inches, cm]);
    expect(skipped).toEqual([]);
    expect(chart?.unit).toBe('cm');
    expect(chart?.girth).toBe('flat');
    expect(chart?.rows.map((r) => [r.size, r.values.chest?.raw])).toEqual([['S', '46'], ['M', '48'], ['L', '50']]);
  });
});

describe("Uniqlo E482766's CM / IN size guide (1 Dec re-run)", () => {
  const [inchPage, inchGuide, cmGuide] = uniqloTables.inchAndCm as PageTable[];
  const cmOnly = uniqloTables.cmOnly as PageTable[];

  it('pairs the inch table (25 ¾, 14 ¾, 18 ¾…) with its cm twin (65.5, 37.5, 47.5…)', () => {
    expect(twinUnits([inchGuide!, cmGuide!])).toEqual(new Map([[0, 'in'], [1, 'cm']]));
  });

  it('reads the cm-only table under a "CM IN" toggle as cm', () => {
    expect(cmOnly[0]!.context).toContain('CM IN');
    const chart = chartOf(cmOnly[0]!);
    expect(chart.unit).toBe('cm');
    expect(chart.rows[0]).toMatchObject({ size: 'XXS', values: { chest: { raw: '47.5' } } });
  });

  it('picks a cm garment chart from the inch, inch, cm tables', () => {
    const { chart, skipped } = bestChart([inchPage!, inchGuide!, cmGuide!]);
    expect(skipped).toEqual([]);
    expect(chart).toMatchObject({ kind: 'garment', unit: 'cm' });
    expect(chart!.rows[0]!.values.chest!.raw).toBe('47.5');
  });
});

describe('unitByMagnitude', () => {
  const rows = (key: 'bust' | 'length' | 'chest', values: number[]) => values.map((v) => ({ values: { [key]: v } }));

  it('reads a plus-size body chart in inches (busts 44–60) as inches, never cm', () => {
    expect(unitByMagnitude('body', rows('bust', [44, 48, 52, 56, 60]))).toBe('in');
  });

  it('reads a body chart with busts of 80–140 as cm', () => {
    expect(unitByMagnitude('body', rows('bust', [80, 100, 120, 140]))).toBe('cm');
  });

  it('gives no unit for busts of 58–70, which could be either', () => {
    expect(unitByMagnitude('body', rows('bust', [58, 62, 66, 70]))).toBeNull();
  });

  it('reads garment lengths of 20–30 as inches and of 65–80 as cm', () => {
    expect(unitByMagnitude('garment', rows('length', [20, 25, 30]))).toBe('in');
    expect(unitByMagnitude('garment', rows('length', [65, 72, 80]))).toBe('cm');
  });

  it('reads a garment without length from its chest only when no inch chart could print it', () => {
    expect(unitByMagnitude('garment', rows('chest', [18, 20, 24]))).toBe('in');
    expect(unitByMagnitude('garment', rows('chest', [92, 100, 108]))).toBe('cm');
    expect(unitByMagnitude('garment', rows('chest', [46, 50, 54]))).toBeNull();
  });

  it("gives no unit for a cm crop top's lengths of 32–36, which an inch top could print too", () => {
    expect(unitByMagnitude('garment', rows('length', [32, 34, 36]))).toBeNull();
  });

  it('gives no unit for a bottoms chart (waist or hips, no chest): a 40–42 in pants length is no cm top length', () => {
    const pants = [40, 41, 42].map((length, i) => ({ values: { waist: 28 + i * 2, hips: 38 + i * 2, length } }));
    expect(unitByMagnitude('garment', pants)).toBeNull();
  });

  it('gives no unit with no numbers', () => {
    expect(unitByMagnitude('garment', [])).toBeNull();
  });
});
