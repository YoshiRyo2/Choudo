import { describe, expect, test } from 'vitest';
import {
  BODY_COPY,
  estimateNote,
  GIRTH_NOTE,
  girthHeading,
  moreMeasurementsLabel,
  overrideHint,
  overrideLabel,
} from './bodyText';

describe('Your size copy, as the website says it', () => {
  test('editing, the feed first run and the check first run', () => {
    expect(BODY_COPY).toEqual({
      editing: { title: 'Your size', lede: 'Change anything here and every answer updates.', submit: 'Save' },
      feed: {
        title: 'Clothes from every brand, in your size.',
        lede: 'Tell us your size once. Every piece then says which size to buy.',
        submit: 'Show me clothes that fit',
      },
      check: {
        title: 'Know your size before you buy.',
        lede: 'Tell us your size once. Then paste a product link to see which size to buy.',
        submit: 'Start checking sizes',
      },
    });
  });

  test('the girth fieldset: bust for women’s, chest for men’s, and its note', () => {
    expect(girthHeading('womens')).toBe('Bust, waist and hips');
    expect(girthHeading('mens')).toBe('Chest, waist and hips');
    expect(GIRTH_NOTE).toBe(
      'Optional. With your own numbers, most answers go from a rough guess to Fair or Good. A soft tape over light clothing is enough.',
    );
  });

  test('the More measurements disclosure names bra size for women’s only', () => {
    expect(moreMeasurementsLabel('womens')).toBe('More measurements (inseam, bra size)');
    expect(moreMeasurementsLabel('mens')).toBe('More measurements (inseam)');
  });

  test('an estimate note', () => {
    expect(estimateNote('92', 'cm')).toBe('Our estimate: 92 cm. Leave blank to use it.');
    expect(estimateNote('36.2', 'in')).toBe('Our estimate: 36.2 in. Leave blank to use it.');
  });

  test('labels and hints: a women’s chest is the full bust', () => {
    expect(overrideLabel('chest', 'womens')).toBe('Full bust');
    expect(overrideLabel('chest', 'mens')).toBe('Chest');
    expect(overrideLabel('inseam', 'womens')).toBe('Inseam');
    expect(overrideHint('chest', 'womens')).toBe('Fullest part, tape level all round');
    expect(overrideHint('chest', 'mens')).toBe('Fullest part, under the arms');
    expect(overrideHint('waist', 'mens')).toBe('Where your trousers sit');
    expect(overrideHint('hips', 'womens')).toBe('Fullest part of the seat');
    expect(overrideHint('inseam', 'mens')).toBe('Crotch to floor, no shoes');
  });
});
