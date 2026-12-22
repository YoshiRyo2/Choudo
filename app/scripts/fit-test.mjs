/**
 * Reports how well our matching limits agree with real people's answers.
 * Usage: npm run fit-test. How to collect answers: data/fit-test/README.md.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const APP_DIR = fileURLToPath(new URL('..', import.meta.url));
const DATA_DIR = new URL('../../data/fit-test/', import.meta.url);

const rate = (n, total) => (total === 0 ? 'none' : `${n} of ${total} (${Math.round((n / total) * 100)}%)`);
const describe = (limits) => `chest ${limits.chestFlatCm} cm, length ${limits.lengthCm} cm`;
const testersIn = (pairs) => [...new Set(pairs.map((p) => p.tester))].sort();
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** ['T01', 'T02', 'T03'] -> "T01-T03" */
function range(testers) {
  return testers.length === 1 ? testers[0] : `${testers[0]}-${testers.at(-1)}`;
}

function report({ readFitTest, scoreAgreement, suggestLimits, splitTesters, CLOSE }, teesCsv, pairsCsv) {
  const { pairs, problems } = readFitTest(teesCsv, pairsCsv);
  if (problems.length > 0) {
    console.log(`Fix these first:\n${problems.map((p) => `  ${p}`).join('\n')}\n`);
  }
  if (pairs.length === 0) {
    console.log('No answers yet. See data/fit-test/README.md.');
    return;
  }

  console.log(`${plural(pairs.length, 'pair')} from ${plural(testersIn(pairs).length, 'tester')}\n`);

  const now = scoreAgreement(pairs, CLOSE);
  console.log(`Current limits: ${describe(CLOSE)}`);
  console.log(`  Agreed on ${rate(now.agreed, now.total)}`);
  console.log(`  When testers said "same":       ${rate(now.sameAgreed, now.sameTotal)}`);
  console.log(`  When testers said "different":  ${rate(now.differentAgreed, now.differentTotal)}\n`);

  const { tune, check } = splitTesters(pairs);
  const suggested = suggestLimits(tune);
  if (!suggested) {
    console.log('Not enough answers to suggest limits: we need both "same" and "different".');
    return;
  }
  console.log(`Suggested from ${range(testersIn(tune))}: ${describe(suggested)}`);
  if (check.length === 0) {
    console.log('  Not checked yet: we need at least two testers.');
    return;
  }
  const c = scoreAgreement(check, suggested);
  console.log(
    `  Checked on ${range(testersIn(check))}: agreed on ${rate(c.agreed, c.total)}, ` +
      `same ${rate(c.sameAgreed, c.sameTotal)}, different ${rate(c.differentAgreed, c.differentTotal)}`,
  );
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
