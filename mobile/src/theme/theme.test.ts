import { FONT_FILES } from './font-files';
import { colors, fonts, light, radius, type } from './index';

test('the phone is a plum room', () => {
  expect(colors).toEqual({
    bg: '#2a2140',
    surface: '#3a2f55',
    tint: '#332849',
    tintStrong: '#3a2f55',
    line: '#51456e',
    ink: '#fdfaf9',
    muted: '#c6bcd2',
    brand: '#ffb59e',
    dark: '#2a2140',
    string: '#ff4326',
    stamp: '#ff8a75',
    tape: '#f2c12e',
    fitGood: '#8fd6b0',
    fitWarn: '#f2b27c',
    fitBad: '#ff9d8f',
    inkDisabled: '#b3aeb8',
    fieldEdge: '#9a8db0',
    placeholder: '#a99dba',
    form: '#332849',
    blush: '#ff9c86',
  });
});

test('drawings keep the light palette, styles.css :root', () => {
  expect(light).toEqual({
    bg: '#fdfaf9',
    surface: '#ffffff',
    ink: '#2a2140',
    muted: '#6b5f73',
    brand: '#ffb59e',
    tintStrong: '#efe8e5',
    tint: '#f6f1ef',
    line: '#ece3e4',
    blush: '#ff9c86',
    stamp: '#c8372d',
    tape: '#f2c12e',
    form: '#fff7f2',
    fitGood: '#2b7353',
    fitWarn: '#a0571a',
    fitBad: '#c8372d',
    inkDisabled: '#b3aeb8',
    fieldEdge: '#8b8292',
    placeholder: '#aea7b2',
  });
});

test('corners are the editorial ones', () => {
  expect(radius).toEqual({ s: 4, m: 6, card: 4, sheet: 6, pill: 999 });
});

test('every font family the theme names is one the layout loads', () => {
  for (const family of Object.values(fonts)) expect(Object.keys(FONT_FILES)).toContain(family);
  expect(Object.keys(FONT_FILES).sort()).toEqual(Object.values(fonts).sort());
});

test('Bodoni Moda for headings, Hanken Grotesk for text', () => {
  expect(fonts.display).toBe('BodoniModa_500Medium');
  expect(fonts.text).toBe('HankenGrotesk_500Medium');
  expect(type.headline).toMatchObject({ fontFamily: fonts.display, fontSize: 36, lineHeight: 40 });
  expect(type.title).toMatchObject({ fontFamily: fonts.display, fontSize: 22, lineHeight: 26 });
  expect(type.body).toMatchObject({ fontFamily: fonts.text, fontSize: 16, lineHeight: 23 });
  expect(type.small).toMatchObject({ fontFamily: fonts.text, fontSize: 13, lineHeight: 19 });
});
