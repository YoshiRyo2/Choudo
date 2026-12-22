# Prove the Matching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build shirt-to-shirt matching, plus a small test kit that shows whether real people agree with it.

**Architecture:** A new pure module, `domain/match/`, compares one tee's chest and length to another's. A second file in it scores those rules against answers from testers, read from two CSV files. A script prints the result. No screens change in this plan.

**Tech Stack:** TypeScript, Vitest, Vite (already installed). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-21-same-fit-for-less-design.md`, step 1, "Prove the matching"

**Not in this plan:** prices, sorting by savings, the tee spreadsheet importer, and all screens. Each gets its own plan. Until prices exist, matches are sorted by closeness.

## Global Constraints

- Very close fit: chest within 1 cm (measured flat) and length within 1.5 cm.
- Close: chest within 2 cm (measured flat) and length within 3 cm. Anything further off is not shown.
- Each tee contributes at most one size: the one closest to the starting tee.
- Missing numbers are never guessed. No chest, no length, or no clear chest method means no match.
- Placeholder garments never appear in results. Tees only.
- Internally, chest is a full circumference in cm. Flat values are converted at the edge.
- `domain/` is pure TypeScript and never imports from `ui/`.
- Testers are identified by codes (`T01`), never names.
- Run commands from `app/`. `npm run check` must exit 0 before every commit.
- End commit messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` when Claude commits.

## Review Focus

1. A tester measures in inches: values convert, and results match the same tee in cm. (Task 3)
2. A tester enters the chest all the way round instead of flat: the row is rejected with a message, not silently used. (Task 3)
3. A pair names a tee that isn't listed, such as a typo: it's reported with its row number. (Task 3)
4. The CSV comes from Excel or Google Sheets, with a byte-order mark, Windows line endings, quoted commas, or blank rows: it reads normally. (Task 2)
5. Nearly every answer is "different", so always saying "no match" would score well: the report shows "same" and "different" separately. (Tasks 3 and 4)

## Files

| File | Job |
|---|---|
| `app/src/domain/match/rules.ts` | The limits. The only place to tune them. |
| `app/src/domain/match/matchEngine.ts` | Compare two tees, choose the closest size, search the catalogue |
| `app/src/domain/match/fitTest.ts` | Read testers' answers and score the rules against them |
| `app/src/domain/match/index.ts` | Re-exports all three |
| `app/src/domain/csv.ts` | Small CSV reader, reused later by the tee importer |
| `app/scripts/fit-test.mjs` | Prints the report |
| `data/fit-test/` | Instructions, `tees.csv`, `pairs.csv` |

---

### Task 1: Matching rules and search

**Files:**
- Create: `app/src/domain/match/rules.ts`, `matchEngine.ts`, `index.ts`
- Test: `app/src/domain/match/matchEngine.test.ts`

**Interfaces:**
- Consumes: `Garment`, `GARMENTS`, `normalizeGarment` from `../garments`; `inToCm` from `../units`
- Produces:

```ts
// rules.ts
export interface MatchLimits { chestFlatCm: number; lengthCm: number }
export const VERY_CLOSE: MatchLimits; // 1, 1.5
export const CLOSE: MatchLimits;      // 2, 3

// matchEngine.ts
export interface TeeSize { chestCm: number; lengthCm: number } // chest = full circumference
export interface FitDifference { chestFlatDiffCm: number; lengthDiffCm: number } // candidate − target
export type Closeness = 'very-close' | 'close';
export interface TeeMatch { garmentId: string; sizeLabel: string; closeness: Closeness; diff: FitDifference }

export function teeFromFlat(chestFlatCm: number, lengthCm: number): TeeSize;
export function fitDifference(target: TeeSize, candidate: TeeSize): FitDifference;
export function withinLimits(diff: FitDifference, limits: MatchLimits): boolean;
export function closeness(diff: FitDifference): Closeness | null;
export function closestSize(target: TeeSize, garment: Garment): { sizeLabel: string; diff: FitDifference } | null;
export function findMatches(target: TeeSize, garments: readonly Garment[], excludeId?: string): TeeMatch[];
```

- [ ] **Step 1: Write the failing tests**

```ts
const tee = (id: string, sizes: [string, number, number][], extra: Partial<SeedGarment> = {}): Garment =>
  normalizeGarment({
    id, brand: 'Test', name: 'Tee', category: 'top', type: 'tee', sizing: 'mens', color: '#000000',
    sleeve: 'short', stretch: 'none', chart: { unit: 'cm', girth: 'flat' },
    source: { placeholder: false, url: 'https://example.com' },
    sizes: sizes.map(([label, chest, length]) => ({ label, measurements: { chest, length } })),
    ...extra,
  });
const target = teeFromFlat(55, 72);

it('stores a flat chest as a full circumference', () => {
  expect(target).toEqual({ chestCm: 110, lengthCm: 72 });
});

it('reports chest differences flat, as candidate minus target', () => {
  expect(fitDifference(target, teeFromFlat(56, 71))).toEqual({ chestFlatDiffCm: 1, lengthDiffCm: -1 });
});

it.each([
  [1, 1.5, 'very-close'], [-1, -1.5, 'very-close'],
  [1.1, 0, 'close'], [0, 1.6, 'close'], [-2, 3, 'close'],
  [2.1, 0, null], [0, -3.1, null],
])('chest %d, length %d -> %s', (chestFlatDiffCm, lengthDiffCm, expected) => {
  expect(closeness({ chestFlatDiffCm, lengthDiffCm })).toBe(expected);
});

it('treats a difference of exactly 1 cm as very close after inch conversion', () => {
  const chest = inToCm(20), length = inToCm(28);
  expect(closeness(fitDifference(teeFromFlat(chest, length), teeFromFlat(chest + 1, length + 1.5)))).toBe('very-close');
});

it('prefers a size that can be shown over one that is just out of range', () => {
  const g = tee('a', [['S', 55, 75.1], ['M', 56.9, 74.9]]);
  expect(closestSize(target, g)?.sizeLabel).toBe('M');
});

it('returns the closest size even when it is too far off to be a match', () => {
  const g = tee('a', [['S', 45, 60], ['M', 47, 62]]);
  expect(closestSize(target, g)?.sizeLabel).toBe('M');
  expect(findMatches(target, [g])).toEqual([]);
});

it('returns one size per tee, very close first', () => {
  const found = findMatches(target, [
    tee('far', [['M', 56.5, 74]]),
    tee('near', [['M', 54, 72], ['L', 55, 72]]),
  ]);
  expect(found.map((m) => [m.garmentId, m.sizeLabel, m.closeness])).toEqual([
    ['near', 'L', 'very-close'], ['far', 'M', 'close'],
  ]);
});

it('leaves out anything it cannot compare honestly', () => {
  const sizes: [string, number, number][] = [['L', 55, 72]];
  expect(findMatches(target, [
    tee('placeholder', sizes, { source: { placeholder: true } }),
    tee('unknown-chest', sizes, { chart: { unit: 'cm', girth: 'unknown' } }),
    tee('polo', sizes, { type: 'polo' }),
    tee('no-length', [], { sizes: [{ label: 'L', measurements: { chest: 55 } }] }),
  ])).toEqual([]);
});

it('matches Gildan L to Knightweave L in the real catalogue', () => {
  const gildanL = teeFromFlat(inToCm(22), inToCm(30));
  const found = findMatches(gildanL, GARMENTS, 'gildan-5000');
  expect(found.map((m) => [m.garmentId, m.sizeLabel, m.closeness])).toEqual([['knightweave-tee', 'L', 'very-close']]);
});
```

The last test will need updating as real tees are added.

- [ ] **Step 2: Run them**

Run: `npx vitest run src/domain/match/matchEngine.test.ts`
Expected: FAIL, because the module doesn't exist.

- [ ] **Step 3: Implement `rules.ts`, `matchEngine.ts` and `index.ts`**

- `withinLimits` allows 0.001 cm of slack for floating-point error.
- Distance is `max(|chest diff| / CLOSE.chestFlatCm, |length diff| / CLOSE.lengthCm)`. Using the larger of the two, not the sum, guarantees that if any size can be shown, the closest one can.
- `closestSize` returns null unless the garment is a real (non-placeholder) tee with a verified chest and at least one size with both measurements.
- `findMatches` sorts very close before close, then by distance, then by id so the order is stable.

- [ ] **Step 4: Run `npm run check`**

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/domain/match
git commit -m "Add shirt-to-shirt matching: closest size per tee, very close / close limits"
```

---

### Task 2: CSV reader

**Files:**
- Create: `app/src/domain/csv.ts`
- Test: `app/src/domain/csv.test.ts`

**Interfaces:**
- Produces:

```ts
export interface CsvRow { line: number; values: Record<string, string> } // line is 1-based; the header is line 1
export function parseCsv(text: string): CsvRow[];
```

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- [ ] **Step 2: Run `npx vitest run src/domain/csv.test.ts`**

Expected: FAIL, because the module doesn't exist.

- [ ] **Step 3: Implement `parseCsv`**

Parse one line at a time. Line breaks inside quoted values aren't supported; say so in the file comment.

- [ ] **Step 4: Run `npm run check`**

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/domain/csv.ts src/domain/csv.test.ts
git commit -m "Add a small CSV reader that copes with spreadsheet exports"
```

---

### Task 3: Read and score testers' answers

**Files:**
- Create: `app/src/domain/match/fitTest.ts`
- Modify: `app/src/domain/match/index.ts` (add the export)
- Test: `app/src/domain/match/fitTest.test.ts`

**Interfaces:**
- Consumes: `parseCsv` (Task 2); `teeFromFlat`, `fitDifference`, `withinLimits`, `FitDifference`, `MatchLimits` (Task 1); `toCm` from `../units`
- Produces:

```ts
export interface FitPair { tester: string; teeA: string; teeB: string; sameFit: boolean; diff: FitDifference }
export interface Agreement {
  total: number; agreed: number;
  sameTotal: number; sameAgreed: number;           // testers said "same"
  differentTotal: number; differentAgreed: number; // testers said "different"
}
export function readFitTest(teesCsv: string, pairsCsv: string): { pairs: FitPair[]; problems: string[] };
export function scoreAgreement(pairs: FitPair[], limits: MatchLimits): Agreement;
export function suggestLimits(pairs: FitPair[]): MatchLimits | null;
export function splitTesters(pairs: FitPair[]): { tune: FitPair[]; check: FitPair[] };
```

File formats:

```
tees.csv    tester,tee,unit,chest_1,chest_2,length_1,length_2     (chest flat; each measured twice)
pairs.csv   tester,tee_a,tee_b,same_fit                            (yes, no, or unsure)
```

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- [ ] **Step 2: Run `npx vitest run src/domain/match/fitTest.test.ts`**

Expected: FAIL, because the module doesn't exist.

- [ ] **Step 3: Implement `fitTest.ts`**

- Accept a flat chest from 35 to 85 cm and a length from 45 to 100 cm, after conversion. A chest above 85 gets the message in the tests. Other out-of-range values get `tees.csv line N: <chest|length> is X cm, which doesn't look right.` Skip the tee in both cases.
- `unit` must be `cm` or `in`; otherwise report `tees.csv line N: unit must be cm or in.` and skip the tee.
- Round numbers in messages to one decimal place.
- `suggestLimits` tries chest limits 0.5 to 4 and length limits 0.5 to 6, in steps of 0.5. It picks the highest average of the "same" and "different" agreement rates, so a lopsided set of answers can't win by always saying one thing. Ties go to the smaller chest limit, then the smaller length limit. It returns null if either kind of answer is missing.
- `splitTesters` sorts tester codes and puts the first half in `tune`, rounding up.

- [ ] **Step 4: Run `npm run check`**

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/domain/match
git commit -m "Score the matching rules against testers' own answers"
```

---

### Task 4: Test kit and report

**Files:**
- Create: `app/scripts/fit-test.mjs`, `data/fit-test/README.md`, `data/fit-test/tees.csv`, `data/fit-test/pairs.csv`
- Modify: `app/package.json` (add `"fit-test": "node scripts/fit-test.mjs"`)

**Interfaces:**
- Consumes: everything Task 3 produces, plus `CLOSE` from Task 1

- [ ] **Step 1: Create the two CSV files with only their header lines** (formats in Task 3)

- [ ] **Step 2: Write `data/fit-test/README.md`** with this text for testers:

```markdown
# Do these two tees fit the same?

**Answer first, measure second.** Once you've seen the numbers, it's hard not to
let them sway you.

1. Pick about five tees you own. Include some you love and some you don't.
2. Try them on. For each pair, answer: "Going only by fit, not looks or fabric,
   do these two fit me the same?" Yes, no, or unsure. Write your answers down,
   and don't change them later.
3. Now lay each tee flat and smooth it out without stretching it. Measure to the
   nearest half centimeter or quarter inch.
   - Chest: straight across, armpit to armpit.
   - Length: from the top of the shoulder, right by the collar, down to the hem.
4. Measure everything a second time, without looking at your first numbers.
```

Below it, add a note for Ryo and Derek: give each tester a code (`T01`), don't put names in these files, and run `npm run fit-test` from `app/`. Five tees make ten pairs.

- [ ] **Step 3: Write `scripts/fit-test.mjs`**

Load the app's code with Vite, which was checked and works with the installed version:

```js
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const match = await server.ssrLoadModule('/src/domain/match/index.ts');
```

Close the server when done, including after an error. Find the CSV files relative to the script, not the current folder. Print problems first, then the report. (Changed after review: the report now checks current and suggested limits on the same testers and ends with a verdict. The sample below is the original design.)

```
100 pairs from 10 testers

Current limits: chest 2 cm, length 3 cm
  Agreed on 81 of 100 (81%)
  When testers said "same":       24 of 30 (80%)
  When testers said "different":  57 of 70 (81%)

Suggested from T01-T05: chest 1.5 cm, length 2.5 cm
  Checked on T06-T10: agreed on 41 of 50 (82%), same 12 of 15 (80%), different 29 of 35 (83%)
```

- With no pairs, print `No answers yet. See data/fit-test/README.md.` and exit 0.
- When `suggestLimits` returns null, print `Not enough answers to suggest limits: we need both "same" and "different".`
- Show a rate with a zero total as `none`, never `NaN%`.

- [ ] **Step 4: Check it by hand**

Run: `npm run fit-test`
Expected: `No answers yet. See data/fit-test/README.md.`

Temporarily add three tees for `T01` and three for `T02`, with a mix of yes and no pairs, and run it again. Expected: a full report with no `NaN`. Then restore the header-only files and confirm with `git diff --stat` that nothing was left behind.

- [ ] **Step 5: Run `npm run check`, then commit**

```bash
git add scripts/fit-test.mjs package.json ../data/fit-test
git commit -m "Add the fit test kit: tester instructions, answer sheets and report"
```

---

### Task 5: Update the project description

**Files:**
- Modify: `CLAUDE.md`, `README.md`

- [ ] **Step 1: Update `CLAUDE.md`**

- Replace the opening description with the spec's: give Choudo a tee that fits you perfectly, and it shows cheaper tees that fit the same way, with the exact size to buy. Say that the app's visible name is still Nimbus until the new home screen is built.
- Link the spec as the source of truth for the product.
- Add `match/`, `csv.ts` and `data/fit-test/` to the layout, and `npm run fit-test` to the commands.
- Add the matching limits to the fit rules, pointing to `match/rules.ts`.
- Leave the hard constraints as they are. They still hold.

- [ ] **Step 2: Update `README.md`** so its problem, users, scope and success criteria match the spec

- [ ] **Step 3: Commit**

```bash
git add ../CLAUDE.md ../README.md
git commit -m "Describe Choudo as same-fit-for-less in CLAUDE.md and README"
```

---

### Task 6: Run the test with real people (Ryo and Derek)

- [ ] **Step 1:** Try it on yourselves first, as `T01` and `T02`. Fix any confusing instructions before asking anyone else.
- [ ] **Step 2:** Collect answers from ten people in total, then run `npm run fit-test`.
- [ ] **Step 3: Decide**

| Result on the second half of testers | What to do |
|---|---|
| At least 80% overall, and at least 70% for both "same" and "different" | The matching works. Put the suggested limits in `CLOSE`, choose a tighter `VERY_CLOSE` to go with them, update the limit tests, and plan the screens. |
| Below that | Look at the pairs we got wrong. If chest and length were close but the fit wasn't, try adding shoulder width before building screens. |

`npm run fit-test` prints this verdict. Ten testers is a small test: within about 10 points of a bar, ask more people first.

The 80% comes from the spec. The 70% floor is added here so that always answering "different" can't pass.
