// The daily health check (.github/workflows/health-check.yml): asks each address Choudo reads for one known
// product and runs the same reader the app runs, so a brand changing its answer shows up the day it happens,
// not when a user pastes a link. Run by hand too:
//
//   npm run health:check
//   npm run health:check -- --summary <file>   (also adds the report to <file> as Markdown)
//
// Three outcomes per check:
//   ok       the address answered and Choudo's reader read it.
//   blocked  the brand turned this computer away (403 / 429 / no answer). A warning: GitHub's runners are not
//            a phone, and a store may refuse them on a given day. Only the phone's direct reads can be blocked;
//            the fetch service answering anything but a readable 200 means the website is broken.
//   broken   the address answered, but Choudo can't read it (the reader would fail for users too), or the test
//            product is gone (pick a new one below). Fails the run, so GitHub emails the repo owner.
// Only product codes go out, never a body.

import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { SYNC_BRANDS } from './brand-catalogue.mjs';

/** A Uniqlo US tee that the fixtures and the worker's smoke test also use. */
export const UNIQLO_TEST_CODE = 'E424873-000';
/** A Zara US top (the fixtures' and the smoke test's). */
export const ZARA_TEST_SEO_ID = '04174639';
/** Choudo's fetch service: app/src/links/service.ts's FETCH_SERVICE. */
export const FETCH_SERVICE = 'https://choudo-fetch.ryodyoshida.workers.dev';
/** The Shopify stores the brand feed reads: the catalogue sync's own list, so a new brand is checked too. */
export const HEALTH_BRANDS = SYNC_BRANDS;
/**
 * Of a store's first page, accessories aside, at least this share must be understood (read, or said to be sold out),
 * or its reader is called broken. Not the share on sale: a page can be nearly all sold out (Edikted, Dec 2026).
 */
export const MIN_UNDERSTOOD_SHARE = 0.1;
const TURNED_AWAY = new Set([403, 429]);
const USER_AGENT = 'Choudo health check (Choudo.app@gmail.com)';

const ok = (name, detail) => ({ name, status: 'ok', detail });
const blocked = (name, detail) => ({ name, status: 'blocked', detail });
const broken = (name, detail) => ({ name, status: 'broken', detail });

/** A non-200 from a brand asked directly: turned away is "blocked", anything else "broken". */
const directFailure = (name, what, answer) =>
  answer.status === 0 || TURNED_AWAY.has(answer.status)
    ? blocked(name, `${what} ${answer.status === 0 ? `didn't answer (${answer.error})` : `answered ${answer.status}`}`)
    : broken(name, `${what} answered ${answer.status}`);

/** Uniqlo's size chart and details for the test product, read as the app reads a pasted link. */
async function checkUniqloAt(name, urls, { get, core, today, direct }) {
  const [chart, details] = await Promise.all([get(urls.sizeChart), get(urls.details)]);
  if (details.status === 404 && core.isMissingProduct(chart.status === 200 ? chart.body : null, details.body)) {
    return broken(name, `Uniqlo no longer has ${UNIQLO_TEST_CODE}: pick another product code for UNIQLO_TEST_CODE in app/scripts/health-check.mjs`);
  }
  for (const [what, answer] of [['size chart', chart], ['details', details]]) {
    if (answer.status !== 200) return direct ? directFailure(name, `Uniqlo's ${what}`, answer) : broken(name, `the ${what} route answered ${answer.status || answer.error}`);
  }
  const link = { brand: 'uniqlo', region: 'us', productCode: UNIQLO_TEST_CODE, url: `https://www.uniqlo.com/us/en/products/${UNIQLO_TEST_CODE}` };
  return readGarment(name, 'Uniqlo', core.uniqloToSeedGarment(chart.body, details.body, link, today), core);
}

/** The phone's read: Uniqlo directly. */
export const checkUniqlo = (io) => checkUniqloAt('Uniqlo (phone)', io.core.uniqloUrls(UNIQLO_TEST_CODE), { ...io, direct: true });

/** The website's read: Uniqlo through the fetch service. */
export const checkUniqloService = (io) =>
  checkUniqloAt(
    'Uniqlo through the fetch service (website)',
    { sizeChart: `${FETCH_SERVICE}/uniqlo/${UNIQLO_TEST_CODE}/size-chart`, details: `${FETCH_SERVICE}/uniqlo/${UNIQLO_TEST_CODE}/details` },
    { ...io, direct: false },
  );

/** The phone's Zara read: the search, then the chosen colour's size guide. */
export async function checkZara({ get, core, today }) {
  const name = 'Zara (phone)';
  const link = { brand: 'zara', region: 'us', seoId: ZARA_TEST_SEO_ID, url: `https://www.zara.com/us/en/x-p${ZARA_TEST_SEO_ID}.html` };
  const search = await get(core.zaraUrls.search(ZARA_TEST_SEO_ID));
  if (search.status !== 200) return directFailure(name, "Zara's search", search);
  if (core.isMissingZara(search.body, ZARA_TEST_SEO_ID)) {
    return broken(name, `Zara's search no longer finds ${ZARA_TEST_SEO_ID}: pick another for ZARA_TEST_SEO_ID in app/scripts/health-check.mjs`);
  }
  const guideId = core.zaraSizeGuideId(search.body, link);
  if (guideId === null) return broken(name, "Zara's search answered but the reader finds no colour to ask the size guide for");
  const guide = await get(core.zaraUrls.sizeGuide(guideId));
  if (guide.status === 404 && core.isMissingZaraGuide(guide.body)) return broken(name, `Zara has no size guide for ${guideId} any more: pick another ZARA_TEST_SEO_ID`);
  if (guide.status !== 200) return directFailure(name, "Zara's size guide", guide);
  return readGarment(name, 'Zara', core.zaraToSeedGarment(search.body, guide.body, link, today), core);
}

/** A reader's result as a check: read, and the chart passes the seed checks (as the app requires). */
function readGarment(name, brand, result, core) {
  if (!result.ok) return broken(name, `${brand} answered but the reader says ${result.reason}`);
  if (core.readyFetchedGarment(result.garment) === null) return broken(name, `${brand} answered but the chart fails the seed checks`);
  return ok(name, `${result.garment.name}, sizes ${result.garment.sizes.map((s) => s.label).join(' ')}`);
}

const safeJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** One Shopify store's first page, read with the brand's charts as the catalogue sync reads it. */
export async function checkStore(brand, { get, core }) {
  const name = `${brand} store (brand feed)`;
  const answer = await get(`${core.mainChart(brand).store}/products.json?limit=250&page=1`);
  if (answer.status !== 200) return directFailure(name, 'the store', answer);
  const products = safeJson(answer.body)?.products;
  if (!Array.isArray(products)) return broken(name, 'the store answered 200 but not with a product list');
  if (products.length === 0) return broken(name, 'the store answered with no products');
  const count = { read: 0, soldOut: 0, notClothes: 0, unclear: 0 };
  for (const raw of products) count[core.productReading(brand, raw)] += 1;
  // Accessories are known by a word alone, so they say nothing about the sizes and stock still reading.
  const judged = products.length - count.notClothes;
  const understood = count.read + count.soldOut;
  if (understood < Math.ceil(judged * MIN_UNDERSTOOD_SHARE)) {
    return broken(name, `only ${understood} of ${judged} products understood, accessories aside: the store's answer may have changed shape`);
  }
  const rest = [[count.soldOut, 'sold out'], [count.notClothes, 'not clothes'], [count.unclear, 'left out for another reason']];
  return ok(name, [`${count.read} of ${products.length} products read`, ...rest.flatMap(([n, what]) => (n > 0 ? [`${n} ${what}`] : []))].join(', '));
}

/** Every check, one after another (one request a second to each store). */
export async function runChecks(io) {
  const results = [await checkUniqlo(io), await checkUniqloService(io), await checkZara(io)];
  for (const brand of HEALTH_BRANDS) {
    await io.wait(1000);
    results.push(await checkStore(brand, io));
  }
  return results;
}

const MARK = { ok: '✅', blocked: '⚠️', broken: '❌' };

/** One line per check. */
export const reportLines = (results) => results.map((r) => `${MARK[r.status]} ${r.name}: ${r.detail}`);

/** GitHub Actions annotations: broken is an error, blocked a warning. */
export const annotationLines = (results) =>
  results.flatMap((r) =>
    r.status === 'broken' ? [`::error title=${r.name}::${r.detail}`] : r.status === 'blocked' ? [`::warning title=${r.name}::${r.detail}`] : [],
  );

/** The run fails only when something is broken. */
export const exitCode = (results) => (results.some((r) => r.status === 'broken') ? 1 : 0);

/** The file after `--summary`, or null. */
export function summaryPath(argv) {
  const at = argv.indexOf('--summary');
  return at >= 0 && argv[at + 1] ? argv[at + 1] : null;
}

async function main() {
  const appDir = fileURLToPath(new URL('..', import.meta.url));
  const load = async (path) => (await runnerImport(resolve(appDir, path), { configFile: false, logLevel: 'silent' })).module;
  const core = await load('../packages/core/domain/links/index.ts');
  const io = {
    core,
    today: new Date().toISOString().slice(0, 10),
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
    get: async (url) => {
      try {
        const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
        return { status: response.status, body: await response.text() };
      } catch (error) {
        return { status: 0, body: '', error: String(error?.message ?? error) };
      }
    },
  };
  const results = await runChecks(io);
  const lines = reportLines(results);
  console.log(lines.join('\n'));
  const summary = summaryPath(process.argv);
  if (summary) {
    appendFileSync(summary, `## Health check, ${io.today}\n\n${lines.map((line) => `- ${line}`).join('\n')}\n`);
    for (const line of annotationLines(results)) console.log(line);
  }
  process.exitCode = exitCode(results);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
