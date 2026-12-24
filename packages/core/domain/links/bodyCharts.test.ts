import { describe, expect, it } from 'vitest';
import { BODY_CHART_KEYS, BODY_CHARTS, BODY_MEASURES, BRAND_KEYS, bodyChartForHost, chartSizesCm, chartsOf, inchesToCm, mainChart, soldSizes } from './bodyCharts';

const hostOf = (url: string) => url.replace(/^https:\/\//, '').split('/')[0]!;
const low = (v: number | readonly [number, number]) => (typeof v === 'number' ? v : v[0]);
const high = (v: number | readonly [number, number]) => (typeof v === 'number' ? v : v[1]);

describe('BODY_CHARTS', () => {
  it.each(BODY_CHART_KEYS)('%s: sizes grow in every measurement, each range is low to high', (key) => {
    const { sizes } = BODY_CHARTS[key];
    expect(sizes.length).toBeGreaterThan(1);
    for (const m of BODY_MEASURES) {
      for (const [i, s] of sizes.entries()) {
        expect(low(s[m]), `${s.label} ${m}`).toBeLessThanOrEqual(high(s[m]));
        if (i > 0) expect(low(s[m]), `${s.label} ${m}`).toBeGreaterThanOrEqual(low(sizes[i - 1]![m]));
      }
    }
  });

  it.each(BODY_CHART_KEYS)('%s: every range sells sizes on the chart, the last range catches the rest', (key) => {
    const chart = BODY_CHARTS[key];
    const labels = chart.sizes.map((s) => s.label);
    for (const r of chart.ranges) for (const s of r.sizes) expect(labels).toContain(s);
    expect(chart.ranges[chart.ranges.length - 1]!.handle).toBeUndefined();
  });

  it.each(BODY_CHART_KEYS)('%s: the store and the source are on its brand’s main chart’s hosts', (key) => {
    const chart = BODY_CHARTS[key];
    const main = mainChart(chart.brand);
    expect(main.hosts).toContain(hostOf(chart.store));
    expect(main.hosts).toContain(hostOf(chart.sourceUrl));
    expect(['in', 'cm']).toContain(chart.unit);
    expect(chart.currency).toBe('USD');
    expect(chart.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it.each(BODY_CHART_KEYS)('%s: copied from the brand’s women’s guide', (key) => {
    expect(BODY_CHARTS[key].sizing).toBe('womens');
  });

  it.each(['princesspolly-letters', 'alo', 'ohpolly', 'ohpolly-alpha', 'whitefox'] as const)('%s: checked on 5 Dec 2026', (key) => {
    expect(BODY_CHARTS[key].checkedOn).toBe('2026-12-05');
  });

  it('every chart belongs to a brand; each brand has one main chart (key = brand), and only main charts have hosts', () => {
    for (const key of BODY_CHART_KEYS) {
      const chart = BODY_CHARTS[key];
      expect(chart.key).toBe(key);
      expect(BRAND_KEYS).toContain(chart.brand);
      if (key !== chart.brand) expect(chart.hosts, key).toEqual([]);
      else expect(chart.hosts.length, key).toBeGreaterThan(0);
    }
    for (const brand of BRAND_KEYS) {
      expect(chartsOf(brand).filter((c) => c.key === brand)).toHaveLength(1);
      expect(mainChart(brand).key).toBe(brand);
    }
    expect(BRAND_KEYS).toEqual(['princesspolly', 'edikted', 'alo', 'ohpolly', 'whitefox', 'meshki']);
    expect(BODY_CHART_KEYS).toEqual(['princesspolly', 'princesspolly-letters', 'edikted', 'alo', 'ohpolly', 'ohpolly-alpha', 'whitefox', 'meshki']);
    expect(chartsOf('princesspolly').map((c) => c.key)).toEqual(['princesspolly', 'princesspolly-letters']);
    expect(chartsOf('ohpolly').map((c) => c.key)).toEqual(['ohpolly', 'ohpolly-alpha']);
    expect(chartsOf('alo').map((c) => c.key)).toEqual(['alo']);
  });

  it('only Oh Polly’s numeric chart names its size option', () => {
    expect(BODY_CHARTS.ohpolly.sizeOption).toBe('US Size');
    for (const key of BODY_CHART_KEYS.filter((k) => k !== 'ohpolly')) expect(BODY_CHARTS[key].sizeOption, key).toBeUndefined();
  });

  it('the new charts are sold in the sizes the plan names', () => {
    expect(BODY_CHARTS['princesspolly-letters'].ranges).toEqual([{ sizes: ['XS/S', 'S/M', 'M/L', 'L/XL'] }]);
    expect(BODY_CHARTS.alo.ranges).toEqual([{ sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', '2XL'] }]);
    expect(BODY_CHARTS.ohpolly.ranges).toEqual([{ sizes: ['0', '2', '4', '6', '8', '10', '12', '14'] }]);
    expect(BODY_CHARTS['ohpolly-alpha'].ranges).toEqual([{ sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'] }]);
    expect(BODY_CHARTS.whitefox.ranges).toEqual([{ sizes: ['3XS', 'XXS', 'XS', 'S', 'M', 'L', 'XL'] }]);
    expect(BODY_CHARTS.whitefox.sizes.map((s) => s.label)).toContain('XXL');
  });

  it('Meshki: copied in cm on 9 Dec 2026, sold XXS–3XL, read from meshki.us links', () => {
    const chart = BODY_CHARTS.meshki;
    expect(chart.checkedOn).toBe('2026-12-09');
    expect(chart.unit).toBe('cm');
    expect(chart.ranges).toEqual([{ sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'] }]);
    expect(chartSizesCm(chart)[0]).toEqual({ label: 'XXS', cm: { bust: [81, 83], waist: [61, 63], hips: [91, 93] } });
    expect(chartSizesCm(chart)[7]).toEqual({ label: '3XL', cm: { bust: [115, 117], waist: [95, 97], hips: [125, 127] } });
    expect(bodyChartForHost('www.meshki.us')?.key).toBe('meshki');
    expect(bodyChartForHost('meshki.us')?.key).toBe('meshki');
  });

  it('finds a chart by host, any case', () => {
    expect(bodyChartForHost('us.princesspolly.com')?.key).toBe('princesspolly');
    expect(bodyChartForHost('EDIKTED.com')?.key).toBe('edikted');
    expect(bodyChartForHost('www.edikted.com')?.key).toBe('edikted');
    // Princess Polly's Australian store sizes differently: not this chart.
    expect(bodyChartForHost('princesspolly.com')).toBeUndefined();
    expect(bodyChartForHost('www.uniqlo.com')).toBeUndefined();
  });

  it('finds the new brands’ main charts by host', () => {
    expect(bodyChartForHost('us.ohpolly.com')?.key).toBe('ohpolly');
    // Oh Polly's UK store: not the US chart.
    expect(bodyChartForHost('www.ohpolly.com')).toBeUndefined();
    expect(bodyChartForHost('www.aloyoga.com')?.key).toBe('alo');
    expect(bodyChartForHost('aloyoga.com')?.key).toBe('alo');
    expect(bodyChartForHost('whitefoxboutique.com')?.key).toBe('whitefox');
    expect(bodyChartForHost('www.whitefoxboutique.com')?.key).toBe('whitefox');
    expect(bodyChartForHost('us.princesspolly.com')?.key).toBe('princesspolly');
  });
});

describe('chartSizesCm', () => {
  it('converts inches to cm with one decimal, points kept as points', () => {
    expect(inchesToCm(31.5)).toBe(80);
    expect(inchesToCm(35.5)).toBe(90.2);
    const edikted = chartSizesCm(BODY_CHARTS.edikted);
    expect(edikted[0]).toEqual({ label: 'XS', cm: { bust: [80, 82.6], waist: [61, 63.5], hips: [83.8, 87.6] } });
    expect(chartSizesCm(BODY_CHARTS.princesspolly)[2]).toEqual({ label: 'US 4', cm: { bust: [86.4, 86.4], waist: [68.6, 68.6], hips: [94, 94] } });
  });

  it('keeps charts printed in cm as printed', () => {
    const alpha = chartSizesCm(BODY_CHARTS['ohpolly-alpha']);
    expect(alpha.find((s) => s.label === 'S')!.cm.bust).toEqual([88, 88]);
    expect(alpha.find((s) => s.label === 'XS')!.cm.bust).toEqual([80, 84]);
    expect(chartSizesCm(BODY_CHARTS.ohpolly)[0]).toEqual({ label: '0', cm: { bust: [80, 80], waist: [60, 60], hips: [88, 88] } });
    expect(chartSizesCm(BODY_CHARTS.whitefox)[0]).toEqual({ label: '3XS', cm: { bust: [72.5, 75.5], waist: [57, 59.5], hips: [82.5, 85.5] } });
  });

  it('converts Alo’s inches', () => {
    expect(chartSizesCm(BODY_CHARTS.alo)[0]!.cm.bust).toEqual([76.2, 81.3]);
  });
});

describe('soldSizes', () => {
  it('picks Princess Polly’s Curve range from the handle, else the regular one', () => {
    expect(soldSizes(BODY_CHARTS.princesspolly, 'yumiko-romper-black-curve').name).toBe('Curve');
    expect(soldSizes(BODY_CHARTS.princesspolly, 'yumiko-romper-black-curve').sizes).toEqual(['US 14', 'US 16', 'US 18', 'US 20']);
    for (const handle of ['yumiko-romper-black', 'yumiko-romper-black-tall', 'gigi-skort-black-petite', 'myaah-3-4-sleeve-curved-hem-top-black']) {
      expect(soldSizes(BODY_CHARTS.princesspolly, handle).sizes, handle).toEqual(['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12']);
    }
    expect(soldSizes(BODY_CHARTS.edikted, 's19743_burgundy').sizes).toEqual(['XS', 'S', 'M', 'L', 'XL']);
  });
});
