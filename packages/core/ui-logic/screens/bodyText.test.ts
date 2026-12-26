import { expect, test } from 'vitest';
import { overrideLabel } from './bodyText';

test('a women’s chest is the full bust', () => {
  expect(overrideLabel('chest', 'womens')).toBe('Full bust');
  expect(overrideLabel('chest', 'mens')).toBe('Chest');
  expect(overrideLabel('inseam', 'womens')).toBe('Inseam');
});
