import { colors } from '@/theme';

import { mixHex, shadeHex } from './color';

test('mixHex mixes in sRGB like color-mix', () => {
  expect(mixHex('#ffffff', '#000000', 0.5)).toBe('#808080');
  expect(mixHex('#FF0000', '#0000ff', 1)).toBe('#ff0000');
  expect(mixHex('#ff0000', '#0000ff', 0)).toBe('#0000ff');
});

test("mixHex: the arms' fill, form 55% with tint", () => {
  // r: 255 × .55 + 246 × .45 = 250.95 → fb; g: 247 × .55 + 241 × .45 = 244.3 → f4; b: 242 × .55 + 239 × .45 = 240.65 → f1.
  expect(mixHex(colors.form, colors.tint, 0.55)).toBe('#fbf4f1');
});

test('shadeHex scales each channel like CSS brightness(), clamped', () => {
  expect(shadeHex('#ff0000', 0.92)).toBe('#eb0000');
  expect(shadeHex('#808080', 2)).toBe('#ffffff');
  expect(shadeHex('#123456', 0)).toBe('#000000');
});
