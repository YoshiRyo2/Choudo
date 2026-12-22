import { expect, it } from 'vitest';
import { parseCsv } from './csv';

it('reads rows by header name and trims spaces', () => {
  expect(parseCsv('tester,tee\nT01, blue \n')).toEqual([{ line: 2, values: { tester: 'T01', tee: 'blue' } }]);
});

it('handles spreadsheet exports: byte-order mark, Windows line endings, blank rows', () => {
  expect(parseCsv('\uFEFFtester,tee\r\n\r\n,\r\nT01,blue\r\n')).toEqual([{ line: 4, values: { tester: 'T01', tee: 'blue' } }]);
});

it('keeps commas and doubled quotes inside quoted values', () => {
  expect(parseCsv('tee,note\n"blue, old","says ""L"""\n')[0]?.values).toEqual({ tee: 'blue, old', note: 'says "L"' });
});

it('fills missing trailing cells with empty strings', () => {
  expect(parseCsv('a,b\n1\n')[0]?.values).toEqual({ a: '1', b: '' });
});

it('returns nothing for a file with only a header', () => {
  expect(parseCsv('a,b\n')).toEqual([]);
});
