import { expect, it } from 'vitest';
import {
  readFitTest,
  scoreAgreement,
  splitTesters,
  suggestLimits,
  verdict,
  type Agreement,
  type FitPair,
} from './fitTest';

const TEES = 'tester,tee,unit,chest_1,chest_2,length_1,length_2\n';
const PAIRS = 'tester,tee_a,tee_b,same_fit\n';
const twoTees = `${TEES}T01,blue,cm,55,55,72,72\nT01,grey,cm,56,56,73,73\n`;

it('averages the two measurements and compares the pair', () => {
  const r = readFitTest(`${TEES}T01,blue,cm,54.5,55.5,72,72\nT01,grey,cm,56,56,73,73\n`, `${PAIRS}T01,blue,grey,yes\n`);
  expect(r).toEqual({
    problems: [],
    pairs: [{ tester: 'T01', teeA: 'blue', teeB: 'grey', sameFit: true, diff: { chestFlatDiffCm: 1, lengthDiffCm: 1 } }],
  });
});

it('converts inches', () => {
  const r = readFitTest(`${TEES}T01,blue,in,20,20,28,28\nT01,grey,cm,50.8,50.8,71.12,71.12\n`, `${PAIRS}T01,blue,grey,yes\n`);
  expect(r.pairs[0]?.diff.chestFlatDiffCm).toBeCloseTo(0);
  expect(r.pairs[0]?.diff.lengthDiffCm).toBeCloseTo(0);
});

it('rejects a chest that looks measured all the way round', () => {
  const r = readFitTest(`${TEES}T01,blue,cm,110,110,72,72\n`, PAIRS);
  expect(r.problems).toEqual(['tees.csv line 2: chest is 110 cm. Was it measured all the way round instead of flat?']);
});

it('warns when two measurements differ by more than 1 cm, but still uses the average', () => {
  const r = readFitTest(`${TEES}T01,blue,cm,54,56,72,72\nT01,grey,cm,55,55,72,72\n`, `${PAIRS}T01,blue,grey,yes\n`);
  expect(r.problems).toEqual(['tees.csv line 2: the two chest measurements differ by 2 cm. Please measure again.']);
  expect(r.pairs).toHaveLength(1);
});

it('reports a missing or unreadable number and skips the tee', () => {
  expect(readFitTest(`${TEES}T01,blue,cm,55,,72,72\n`, PAIRS).problems).toEqual(['tees.csv line 2: chest_2 is not a number.']);
});

it('reports a pair that names a tee the tester did not list', () => {
  const r = readFitTest(twoTees, `${PAIRS}T01,blue,gray,yes\n`);
  expect(r).toEqual({ pairs: [], problems: ['pairs.csv line 2: T01 has no usable tee called "gray".'] });
});

it('skips "unsure" quietly and reports other answers', () => {
  const r = readFitTest(twoTees, `${PAIRS}T01,blue,grey,unsure\nT01,blue,grey,maybe\n`);
  expect(r).toEqual({ pairs: [], problems: ['pairs.csv line 3: same_fit must be yes, no or unsure.'] });
});

it('counts a pair once, even if listed again the other way round', () => {
  const r = readFitTest(twoTees, `${PAIRS}T01,blue,grey,yes\nT01,grey,blue,yes\n`);
  expect(r.pairs).toHaveLength(1);
  expect(r.problems).toEqual(['pairs.csv line 3: this pair is already listed.']);
});

it.each([
  ['cm,25,25,72,72', "chest is 25 cm, which doesn't look right."],
  ['cm,55,55,30,30', "length is 30 cm, which doesn't look right."],
  ['cm,55,55,120,120', "length is 120 cm, which doesn't look right."],
  ['mm,550,550,720,720', 'unit must be cm or in.'],
])('rejects implausible rows: %s', (cells, message) => {
  const r = readFitTest(`${TEES}T01,blue,${cells}\n`, PAIRS);
  expect(r.problems).toEqual([`tees.csv line 2: ${message}`]);
});

it('accepts answers and units in any case', () => {
  const r = readFitTest(twoTees.replaceAll(',cm,', ',CM,'), `${PAIRS}T01,blue,grey,Yes\n`);
  expect(r.problems).toEqual([]);
  expect(r.pairs[0]?.sameFit).toBe(true);
});

it('reports a tee name used twice and keeps the first', () => {
  const r = readFitTest(`${twoTees}T01,blue,cm,60,60,80,80\n`, `${PAIRS}T01,blue,grey,yes\n`);
  expect(r.problems).toEqual(['tees.csv line 4: T01 already has a tee called "blue".']);
  expect(r.pairs[0]?.diff.chestFlatDiffCm).toBe(1);
});

it('reports a tee paired with itself', () => {
  const r = readFitTest(twoTees, `${PAIRS}T01,blue,blue,yes\n`);
  expect(r).toEqual({ pairs: [], problems: ['pairs.csv line 2: a tee is paired with itself.'] });
});

const pair = (sameFit: boolean, c: number, l: number, tester = 'T01'): FitPair =>
  ({ tester, teeA: 'a', teeB: 'b', sameFit, diff: { chestFlatDiffCm: c, lengthDiffCm: l } });

it('scores "same" and "different" answers separately', () => {
  expect(scoreAgreement(
    [pair(true, 0.5, 0.5), pair(true, 2.5, 0), pair(false, 3, 0), pair(false, 1, 1)],
    { chestFlatCm: 2, lengthCm: 3 },
  )).toEqual({ total: 4, agreed: 2, sameTotal: 2, sameAgreed: 1, differentTotal: 2, differentAgreed: 1 });
});

it('suggests the tightest limits that agree best', () => {
  expect(suggestLimits([
    pair(true, 0.5, 0.5), pair(true, 1.5, 1), pair(true, -1.4, 2),
    pair(false, 3, 0), pair(false, 0, 5), pair(false, 4, 4),
  ])).toEqual({ chestFlatCm: 1.5, lengthCm: 2 });
});

it('suggests nothing when every answer is the same', () => {
  expect(suggestLimits([pair(false, 3, 0), pair(false, 0, 5)])).toBeNull();
});

it('splits by tester, so no one is in both groups', () => {
  const { tune, check } = splitTesters(['T03', 'T01', 'T02', 'T01'].map((t) => pair(true, 0, 0, t)));
  expect(tune.map((p) => p.tester).sort()).toEqual(['T01', 'T01', 'T02']);
  expect(check.map((p) => p.tester)).toEqual(['T03']);
});

it.each([
  ['cm,55,110,72,72', 'chest is 110 cm. Was it measured all the way round instead of flat?'],
  ['cm,55,55,72,27', "length is 27 cm, which doesn't look right."],
])('rejects a tee when either reading is impossible, instead of averaging it: %s', (cells, message) => {
  const r = readFitTest(`${TEES}T01,blue,${cells}\n`, PAIRS);
  expect(r.problems[0]).toBe(`tees.csv line 2: ${message}`);
  expect(readFitTest(`${TEES}T01,blue,${cells}\nT01,grey,cm,56,56,73,73\n`, `${PAIRS}T01,blue,grey,yes\n`).pairs).toEqual([]);
});

it('questions a chest wider than the tee is long, in case it was measured all the way round', () => {
  const r = readFitTest(`${TEES}T01,blue,cm,84,84,65,65\n`, PAIRS);
  expect(r.problems).toEqual(['tees.csv line 2: chest (84 cm) is wider than the length (65 cm). Was it measured flat?']);
});

it('explains a missing column once, instead of blaming every row', () => {
  const r = readFitTest('Tester,tee,unit,chest_1,chest_2,length_1,length_2\nT01,a,cm,55,55,72,72\nT01,b,cm,55,55,72,72\n', PAIRS);
  expect(r).toEqual({ pairs: [], problems: ['tees.csv: the first line has no "tester" column.'] });
});

it('reports blank tester codes and tee names', () => {
  const r = readFitTest(`${TEES},blue,cm,55,55,72,72\nT01,,cm,55,55,72,72\n`, `${PAIRS},blue,grey,yes\n`);
  expect(r.problems).toEqual([
    'tees.csv line 2: tester is blank.',
    'tees.csv line 3: tee is blank.',
    'pairs.csv line 2: tester is blank.',
  ]);
});

const agreement = (sameAgreed: number, sameTotal: number, differentAgreed: number, differentTotal: number): Agreement => ({
  total: sameTotal + differentTotal,
  agreed: sameAgreed + differentAgreed,
  sameTotal,
  sameAgreed,
  differentTotal,
  differentAgreed,
});

it.each([
  ['exactly on both bars', agreement(7, 10, 33, 40), 'pass'],
  ['79.6% overall, which rounds up to 80%', agreement(8, 10, 31, 39), 'not-yet'],
  ['high overall but poor on "same"', agreement(3, 9, 41, 41), 'not-yet'],
  ['high overall but poor on "different"', agreement(41, 41, 3, 9), 'not-yet'],
  ['no "same" answers', agreement(0, 0, 20, 20), 'cant-tell'],
  ['no "different" answers', agreement(20, 20, 0, 0), 'cant-tell'],
])('verdict: %s', (_, a, expected) => {
  expect(verdict(a)).toBe(expected);
});
