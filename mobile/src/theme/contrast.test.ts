import { colors } from './index';

/** WCAG 2.1 relative luminance of #rrggbb. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

test('the ratio is WCAG’s', () => {
  expect(ratio('#000000', '#ffffff')).toBeCloseTo(21);
});

test.each(['bg', 'surface', 'tint'] as const)('text on %s is at least 4.5:1', (ground) => {
  for (const text of ['ink', 'muted', 'fitGood', 'fitWarn', 'fitBad', 'stamp', 'placeholder'] as const)
    expect(ratio(colors[text], colors[ground])).toBeGreaterThanOrEqual(4.5);
  expect(ratio(colors.fieldEdge, colors[ground])).toBeGreaterThanOrEqual(3);
});

test('dark text on the tag and the tape', () => {
  expect(ratio(colors.dark, colors.brand)).toBeGreaterThanOrEqual(7);
  expect(ratio(colors.dark, colors.tape)).toBeGreaterThanOrEqual(7);
});

test('a button’s label on its fill, ready or not', () => {
  expect(ratio(colors.surface, colors.ink)).toBeGreaterThanOrEqual(4.5);
  expect(ratio(colors.surface, colors.inkDisabled)).toBeGreaterThanOrEqual(4.5);
});
