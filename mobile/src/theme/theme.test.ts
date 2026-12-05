import { FONT_FILES } from './font-files';
import { colors, fonts, radius, type } from './index';

test('colours are styles.css :root, and the old peach fills are gone', () => {
  expect(colors).toEqual({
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
    inkDisabled: expect.stringMatching(/^#[0-9a-f]{6}$/),
    fieldEdge: '#8b8292',
    placeholder: expect.stringMatching(/^#[0-9a-f]{6}$/),
  });
  expect(colors).not.toHaveProperty('peachSoft');
  expect(colors).not.toHaveProperty('peachTint');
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
