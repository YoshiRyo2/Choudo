import { describe, expect, it } from 'vitest';
import { BODY_CHART_KEYS, BODY_CHARTS, BODY_MEASURES, bodyChartForHost, chartSizesCm, inchesToCm, soldSizes } from './bodyCharts';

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

  it.each(BODY_CHART_KEYS)('%s: the store and the source are on the chart’s own hosts', (key) => {
    const chart = BODY_CHARTS[key];
    expect(chart.hosts).toContain(hostOf(chart.store));
    expect(chart.hosts).toContain(hostOf(chart.sourceUrl));
    expect(chart.unit).toBe('in');
    expect(chart.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('finds a chart by host, any case', () => {
    expect(bodyChartForHost('us.princesspolly.com')?.key).toBe('princesspolly');
    expect(bodyChartForHost('EDIKTED.com')?.key).toBe('edikted');
    expect(bodyChartForHost('www.edikted.com')?.key).toBe('edikted');
    // Princess Polly's Australian store sizes differently: not this chart.
    expect(bodyChartForHost('princesspolly.com')).toBeUndefined();
    expect(bodyChartForHost('www.uniqlo.com')).toBeUndefined();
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
