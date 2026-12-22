/**
 * Checking the matching rules against real people. Testers measure tees they own
 * and say which pairs fit them the same; this reads their answers and scores our
 * limits against them. See data/fit-test/README.md, and run `npm run fit-test`.
 */

import { parseCsv, type CsvRow } from '../csv';
import { round, toCm, type LengthUnit } from '../units';
import { fitDifference, teeFromFlat, withinLimits, type FitDifference, type TeeSize } from './matchEngine';
import type { MatchLimits } from './rules';

/** Two tees one tester compared. */
export interface FitPair {
  tester: string;
  teeA: string;
  teeB: string;
  /** The tester's answer. */
  sameFit: boolean;
  /** What the tape measure says: teeB minus teeA. */
  diff: FitDifference;
}

export interface Agreement {
  total: number;
  agreed: number;
  /** Pairs the tester said fit the same, and how many we'd call a match. */
  sameTotal: number;
  sameAgreed: number;
  /** Pairs the tester said fit differently, and how many we'd leave out. */
  differentTotal: number;
  differentAgreed: number;
}

/** Plausible flat measurements, in cm. Anything outside is almost certainly a mistake. */
const CHEST_FLAT_CM = { min: 35, max: 85 };
const LENGTH_CM = { min: 45, max: 100 };
/** Two tries at the same measurement should land this close together. */
const REMEASURE_CM = 1;

const TEE_COLUMNS = ['tester', 'tee', 'unit', 'chest_1', 'chest_2', 'length_1', 'length_2'];
const PAIR_COLUMNS = ['tester', 'tee_a', 'tee_b', 'same_fit'];

const teeKey = (tester: string, tee: string) => JSON.stringify([tester, tee]);

const isUnit = (unit: string): unit is LengthUnit => unit === 'cm' || unit === 'in';

interface TeeReading {
  /** null when the row can't be used. */
  size: TeeSize | null;
  problems: string[];
}

function readTee(values: Record<string, string>): TeeReading {
  const reject = (...problems: string[]): TeeReading => ({ size: null, problems });

  const unit = (values.unit ?? '').toLowerCase();
  if (!isUnit(unit)) return reject('unit must be cm or in.');

  // Number('') is 0, so treat an empty cell as missing before converting.
  const read = (column: string) => (values[column] ? toCm(Number(values[column]), unit) : NaN);
  const chest = [read('chest_1'), read('chest_2')] as const;
  const length = [read('length_1'), read('length_2')] as const;
  const unreadable = ['chest_1', 'chest_2', 'length_1', 'length_2'].filter((c) => !Number.isFinite(read(c)));
  if (unreadable.length > 0) return reject(...unreadable.map((c) => `${c} is not a number.`));

  // Check each reading on its own: one flat and one all the way round would average
  // out to something that looks plausible.
  const allRound = chest.find((c) => c > CHEST_FLAT_CM.max);
  if (allRound !== undefined) {
    return reject(`chest is ${round(allRound)} cm. Was it measured all the way round instead of flat?`);
  }
  const narrow = chest.find((c) => c < CHEST_FLAT_CM.min);
  if (narrow !== undefined) return reject(`chest is ${round(narrow)} cm, which doesn't look right.`);
  const odd = length.find((l) => l < LENGTH_CM.min || l > LENGTH_CM.max);
  if (odd !== undefined) return reject(`length is ${round(odd)} cm, which doesn't look right.`);

  const chestCm = (chest[0] + chest[1]) / 2;
  const lengthCm = (length[0] + length[1]) / 2;
  const problems: string[] = [];
  // Possible for a boxy tee, so ask rather than reject.
  if (chestCm > lengthCm) {
    problems.push(
      `chest (${round(chestCm)} cm) is wider than the length (${round(lengthCm)} cm). Was it measured flat?`,
    );
  }
  for (const [name, [first, second]] of [['chest', chest], ['length', length]] as const) {
    const gap = round(Math.abs(first - second));
    if (gap > REMEASURE_CM) {
      problems.push(`the two ${name} measurements differ by ${gap} cm. Please measure again.`);
    }
  }
  return { size: teeFromFlat(chestCm, lengthCm), problems };
}

/** Columns the sheet's first line should have but doesn't. */
const missingColumns = (rows: CsvRow[], expected: string[]): string[] => {
  const first = rows[0];
  return first ? expected.filter((column) => !(column in first.values)) : [];
};

/**
 * Read both answer sheets. Rows we can't use are left out and explained in
 * `problems`, so nothing is dropped silently ("unsure" answers are expected, and
 * simply skipped).
 */
export function readFitTest(teesCsv: string, pairsCsv: string): { pairs: FitPair[]; problems: string[] } {
  const teeRows = parseCsv(teesCsv);
  const pairRows = parseCsv(pairsCsv);
  const problems = [
    ...missingColumns(teeRows, TEE_COLUMNS).map((c) => `tees.csv: the first line has no "${c}" column.`),
    ...missingColumns(pairRows, PAIR_COLUMNS).map((c) => `pairs.csv: the first line has no "${c}" column.`),
  ];
  if (problems.length > 0) return { pairs: [], problems };

  const tees = new Map<string, TeeSize>();
  for (const { line, values } of teeRows) {
    const report = (problem: string) => problems.push(`tees.csv line ${line}: ${problem}`);
    const { tester = '', tee = '' } = values;
    if (!tester || !tee) {
      report(`${tester ? 'tee' : 'tester'} is blank.`);
      continue;
    }
    const key = teeKey(tester, tee);
    if (tees.has(key)) {
      report(`${tester} already has a tee called "${tee}".`);
      continue;
    }
    const reading = readTee(values);
    reading.problems.forEach(report);
    if (reading.size) tees.set(key, reading.size);
  }

  const pairs: FitPair[] = [];
  const seen = new Set<string>();
  for (const { line, values } of pairRows) {
    const report = (problem: string) => problems.push(`pairs.csv line ${line}: ${problem}`);
    const { tester = '', tee_a: teeA = '', tee_b: teeB = '' } = values;
    const answer = (values.same_fit ?? '').toLowerCase();

    if (!tester) {
      report('tester is blank.');
      continue;
    }
    if (answer === 'unsure') continue;
    if (answer !== 'yes' && answer !== 'no') {
      report('same_fit must be yes, no or unsure.');
      continue;
    }
    if (teeA === teeB) {
      report('a tee is paired with itself.');
      continue;
    }
    const a = tees.get(teeKey(tester, teeA));
    const b = tees.get(teeKey(tester, teeB));
    if (!a || !b) {
      report(`${tester} has no usable tee called "${a ? teeB : teeA}".`);
      continue;
    }
    const key = JSON.stringify([tester, ...[teeA, teeB].sort()]);
    if (seen.has(key)) {
      report('this pair is already listed.');
      continue;
    }
    seen.add(key);
    pairs.push({ tester, teeA, teeB, sameFit: answer === 'yes', diff: fitDifference(a, b) });
  }

  return { pairs, problems };
}

/** How often `limits` gives the same answer as the testers. */
export function scoreAgreement(pairs: FitPair[], limits: MatchLimits): Agreement {
  const same = pairs.filter((p) => p.sameFit);
  const different = pairs.filter((p) => !p.sameFit);
  const sameAgreed = same.filter((p) => withinLimits(p.diff, limits)).length;
  const differentAgreed = different.filter((p) => !withinLimits(p.diff, limits)).length;
  return {
    total: pairs.length,
    agreed: sameAgreed + differentAgreed,
    sameTotal: same.length,
    sameAgreed,
    differentTotal: different.length,
    differentAgreed,
  };
}

/** What the matching must reach before we build on it. */
export const PASS_BAR = { overall: 0.8, eachAnswer: 0.7 };

export type Verdict = 'pass' | 'not-yet' | 'cant-tell';

/**
 * Good enough? "Same" and "different" each have their own bar, because most pairs
 * are different: a tool that never found a match could still score well overall.
 */
export function verdict(a: Agreement): Verdict {
  if (a.sameTotal === 0 || a.differentTotal === 0) return 'cant-tell';
  const passes =
    a.agreed / a.total >= PASS_BAR.overall &&
    a.sameAgreed / a.sameTotal >= PASS_BAR.eachAnswer &&
    a.differentAgreed / a.differentTotal >= PASS_BAR.eachAnswer;
  return passes ? 'pass' : 'not-yet';
}

const STEP_CM = 0.5;
const MAX_CHEST_LIMIT_CM = 4;
const MAX_LENGTH_LIMIT_CM = 6;

/**
 * The tightest limits that agree best with the testers, or null without both
 * "same" and "different" answers to learn from. The two kinds count equally:
 * most pairs are different, so otherwise "never a match" would look good.
 */
export function suggestLimits(pairs: FitPair[]): MatchLimits | null {
  let best: { limits: MatchLimits; score: number } | null = null;
  for (let chestFlatCm = STEP_CM; chestFlatCm <= MAX_CHEST_LIMIT_CM; chestFlatCm += STEP_CM) {
    for (let lengthCm = STEP_CM; lengthCm <= MAX_LENGTH_LIMIT_CM; lengthCm += STEP_CM) {
      const limits = { chestFlatCm, lengthCm };
      const a = scoreAgreement(pairs, limits);
      if (a.sameTotal === 0 || a.differentTotal === 0) return null;
      const score = a.sameAgreed / a.sameTotal + a.differentAgreed / a.differentTotal;
      // Only a real improvement replaces a tighter limit, so ties stay tight.
      if (best === null || score > best.score + 1e-9) best = { limits, score };
    }
  }
  return best?.limits ?? null;
}

/**
 * Split by tester, so limits tuned on one group can be checked on people they
 * weren't tuned on.
 */
export function splitTesters(pairs: FitPair[]): { tune: FitPair[]; check: FitPair[] } {
  const testers = [...new Set(pairs.map((p) => p.tester))].sort();
  const tuning = new Set(testers.slice(0, Math.ceil(testers.length / 2)));
  return {
    tune: pairs.filter((p) => tuning.has(p.tester)),
    check: pairs.filter((p) => !tuning.has(p.tester)),
  };
}
