/**
 * Reports how well our matching limits agree with real people's answers.
 * Usage: npm run fit-test. How to collect answers: data/fit-test/README.md.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const APP_DIR = fileURLToPath(new URL('..', import.meta.url));
const DATA_DIR = new URL('../../data/fit-test/', import.meta.url);

/** Rounded down to one decimal, so 79.6% never shows as the 80% it didn't reach. */
const percent = (n, total) => `${Math.floor((n * 1000) / total) / 10}%`;
const rate = (n, total) => (total === 0 ? 'none' : `${n} of ${total} (${percent(n, total)})`);
const describe = (limits) => `chest ${limits.chestFlatCm} cm, length ${limits.lengthCm} cm`;
const testersIn = (pairs) => [...new Set(pairs.map((p) => p.tester))].sort();
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const VERDICT_TEXT = {
  pass: 'PASS',
  'not-yet': 'NOT YET',
  'cant-tell': 'CAN\'T TELL: these testers didn\'t give both "same" and "different" answers',
};

function printAgreement(title, a) {
  console.log(title);
  console.log(`  Agreed on ${rate(a.agreed, a.total)}`);
  console.log(`  When testers said "same":       ${rate(a.sameAgreed, a.sameTotal)}`);
  console.log(`  When testers said "different":  ${rate(a.differentAgreed, a.differentTotal)}\n`);
}

function report(match, teesCsv, pairsCsv) {
  const { readFitTest, scoreAgreement, suggestLimits, splitTesters, verdict, CLOSE, PASS_BAR } = match;
  const { pairs, problems } = readFitTest(teesCsv, pairsCsv);
  if (problems.length > 0) {
    console.log(`Fix these first:\n${problems.map((p) => `  ${p}`).join('\n')}\n`);
  }
  if (pairs.length === 0) {
    console.log('No usable answers yet. See data/fit-test/README.md.');
    return;
  }
  console.log(`${plural(pairs.length, 'pair')} from ${plural(testersIn(pairs).length, 'tester')}\n`);

  const { tune, check } = splitTesters(pairs);
  const suggested = suggestLimits(tune);
  if (!suggested || check.length === 0) {
    printAgreement(`Current limits, on everyone: ${describe(CLOSE)}`, scoreAgreement(pairs, CLOSE));
    console.log(
      suggested
        ? 'No verdict yet: we need at least two testers.'
        : 'Not enough answers to suggest limits: we need both "same" and "different".',
    );
    return;
  }

  // Both are scored on the same people, who weren't used to choose the suggestion.
  console.log(`Limits suggested by ${testersIn(tune).join(', ')}`);
  console.log(`Checked on ${testersIn(check).join(', ')}\n`);
  const result = scoreAgreement(check, suggested);
  printAgreement(`Current limits: ${describe(CLOSE)}`, scoreAgreement(check, CLOSE));
  printAgreement(`Suggested limits: ${describe(suggested)}`, result);

  console.log(`Verdict on the suggested limits: ${VERDICT_TEXT[verdict(result)]}`);
  console.log(
    `  To pass: at least ${PASS_BAR.overall * 100}% overall, and ${PASS_BAR.eachAnswer * 100}% for both "same" and "different".`,
  );
  console.log('  This is a small test. If a number is within about 10 points of its bar, ask more people.');
}

// Vite loads the app's TypeScript for us, so the report uses the real rules.
const server = await createServer({
  root: APP_DIR,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const match = await server.ssrLoadModule('/src/domain/match/index.ts');
  const read = (name) => readFile(new URL(name, DATA_DIR), 'utf8');
  report(match, await read('tees.csv'), await read('pairs.csv'));
} finally {
  await server.close();
}
