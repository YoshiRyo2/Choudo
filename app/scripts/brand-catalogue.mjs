// Reads the body-chart brands' public product lists into
// packages/core/domain/links/brandProducts.generated.json, for Discover's brand cards. Run by hand on a
// developer's machine, or weekly by .github/workflows/catalogue-sync.yml (which opens a PR): never
// called by the website, the phone app or the fetch service.
//
//   npm run catalogue:sync
//   npm run catalogue:sync -- --summary <file>   (also adds the report to <file> as Markdown)
//
// One store per brand; each product is read with the brand's chart its sizes use. One request a
// second, one retry, and it stops when a store says no: that brand keeps its previous products. What a
// product must have is in core (domain/links/brandProducts.ts).

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

/** Brand keys (core's BRAND_KEYS); each brand's store is its main chart's. */
export const SYNC_BRANDS = ['princesspolly', 'edikted', 'alo', 'ohpolly', 'whitefox', 'meshki'];
/** Core's DROP_REASONS, in its order (the test checks they match). */
const DROP_KEYS = ['noKind', 'skipped', 'noSize', 'labelMismatch', 'soldOut', 'unreadable'];
export const MAX_PER_BRAND = 200;
const MAX_PAGES = 4;
const USER_AGENT = 'Choudo catalogue sync (Choudo.app@gmail.com)';
/** The longest a store's Retry-After is waited for. */
const MAX_RETRY_WAIT_S = 120;

/**
 * Every product in a store's list, or why it couldn't be read.
 * @param {{ get: (url: string) => Promise<{ status: number, body: string, retryAfter?: number }>, wait: (ms: number) => Promise<void> }} io
 * @returns {Promise<{ products: unknown[] } | { failed: string }>}
 */
export async function fetchStore(storeUrl, { get, wait }) {
  const ask = async (page, delayMs) => {
    await wait(delayMs);
    try {
      const { status, body, retryAfter } = await get(`${storeUrl}/products.json?limit=250&page=${page}`);
      if (status !== 200) return { failed: `HTTP ${status}`, retryAfter };
      const products = JSON.parse(body)?.products;
      if (!Array.isArray(products)) return { failed: 'not a product list' };
      // An empty first page would read as "nothing for sale" and delete the brand's products.
      return page === 1 && products.length === 0 ? { failed: 'no products' } : { products };
    } catch (error) {
      return { failed: error instanceof SyntaxError ? 'not a product list' : String(error?.message ?? error) };
    }
  };

  const all = [];
  let retried = false;
  for (let page = 1; page <= MAX_PAGES; page++) {
    let answer = await ask(page, 1000);
    if (answer.failed && !retried) {
      retried = true;
      answer = await ask(page, Math.max(1, Math.min(answer.retryAfter || 0, MAX_RETRY_WAIT_S)) * 1000);
    }
    if (answer.failed) return { failed: answer.failed };
    if (answer.products.length === 0) break;
    all.push(...answer.products);
  }
  return { products: all };
}

/** A brand's products as cards need them (the newest MAX_PER_BRAND across its charts), and how many were left out, by reason. */
export function pickProducts(brand, rawProducts, readBrandProduct) {
  const dropped = Object.fromEntries(DROP_KEYS.map((reason) => [reason, 0]));
  const byId = new Map();
  for (const raw of rawProducts) {
    const read = readBrandProduct(brand, raw);
    if ('product' in read) byId.set(read.product.id, read.product);
    else dropped[read.dropped] += 1;
  }
  const products = [...byId.values()]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id))
    .slice(0, MAX_PER_BRAND);
  return { products, dropped };
}

/** A product's brand, by its chart (`charts` is core's BODY_CHARTS). */
const brandOf = (product, charts) => charts[product.chartKey]?.brand ?? product.chartKey;

/** How many of a brand's products each chart read, by chart key. */
const countByChart = (products) => {
  const counts = {};
  for (const p of [...products].sort((a, b) => a.chartKey.localeCompare(b.chartKey))) counts[p.chartKey] = (counts[p.chartKey] ?? 0) + 1;
  return counts;
};

const byId = (products) => [...products].sort((a, b) => a.chartKey.localeCompare(b.chartKey) || a.id.localeCompare(b.id));

/**
 * The new file from the previous one and each brand's result: a brand's products are replaced by brand
 * (all its charts together). `checkedOn` is the day a brand's products last changed, so a brand that
 * refused never looks newer than it is. When nothing changed the file stays byte-identical, dates included.
 */
export function buildCatalogue(previous, results, fetchedOn, charts) {
  // Brands from before they had dates of their own were all read on the file's.
  const brands = Object.fromEntries(Object.entries(previous.brands).map(([brand, entry]) => [brand, { checkedOn: previous.fetchedOn, ...entry }]));
  let products = previous.products;
  let changed = false;
  for (const [brand, result] of Object.entries(results)) {
    if (result.failed) continue;
    const entry = { count: result.products.length, byChart: countByChart(result.products), dropped: result.dropped };
    const { checkedOn: _, ...before } = previous.brands[brand] ?? {};
    const itsProducts = previous.products.filter((p) => brandOf(p, charts) === brand);
    if (JSON.stringify([entry, byId(result.products)]) === JSON.stringify([before, byId(itsProducts)])) continue;
    changed = true;
    brands[brand] = { ...entry, checkedOn: fetchedOn };
    products = [...products.filter((p) => brandOf(p, charts) !== brand), ...result.products];
  }
  if (!changed) return previous;
  return { fetchedOn, brands: Object.fromEntries(Object.entries(brands).sort(([a], [b]) => a.localeCompare(b))), products: byId(products) };
}

/**
 * One line per brand: kept (by chart), how many have a photo on a host cards show (a brand whose photos
 * are elsewhere shows no cards), and dropped by reason; or why it couldn't be read.
 */
export function reportLines(results, file, { charts, imageHosts }) {
  const shown = (url) => imageHosts.some((host) => url.startsWith(`https://${host}/`));
  return Object.entries(results).map(([brand, result]) => {
    if (result.failed) return `${brand}: ${result.failed}. Kept its previous ${file.products.filter((p) => brandOf(p, charts) === brand).length} products.`;
    const kept = result.products.length;
    const byChart = Object.entries(countByChart(result.products)).map(([chart, n]) => `${chart} ${n}`);
    const photos = result.products.filter((p) => p.photos.some(shown)).length;
    const dropped = Object.entries(result.dropped).map(([reason, n]) => `${reason} ${n}`);
    return `${brand}: kept ${kept}${byChart.length > 0 ? ` (${byChart.join(', ')})` : ''}; ${photos} of ${kept} with a photo on ${imageHosts.join(' or ')}. Dropped: ${dropped.join(', ')}.`;
  });
}

/** The file after `--summary`, or null. */
export function summaryPath(argv) {
  const at = argv.indexOf('--summary');
  return at >= 0 && argv[at + 1] ? argv[at + 1] : null;
}

/** Adds the report lines to `file` as Markdown (the weekly Action's step summary and PR body). */
export function writeSummary(file, lines, date) {
  appendFileSync(file, `## Catalogue sync, ${date}\n\n${lines.map((line) => `- ${line}`).join('\n')}\n`);
}

/** A GitHub Actions warning per brand that couldn't be read: a store saying no never fails the run. */
export function warningLines(results) {
  return Object.entries(results).flatMap(([brand, result]) =>
    result.failed ? [`::warning::${brand} couldn’t be read (${result.failed}): kept its previous products.`] : [],
  );
}

/** What's wrong with a generated file, as messages (npm run data:check). */
export function catalogueProblems(file, charts) {
  return file.products.flatMap((p) => {
    const chart = charts[p.chartKey];
    if (!chart) return [`${p.id}: no body chart called ${p.chartKey}`];
    const labels = chart.sizes.map((s) => s.label);
    return [
      ...[...new Set([...p.sizes, ...p.sizesInStock])].filter((s) => !labels.includes(s)).map((s) => `${p.id}: size ${s} isn't on ${chart.name}'s chart`),
      ...p.photos.filter((url) => !url.startsWith('https://')).map((url) => `${p.id}: photo ${url} isn't https`),
    ];
  });
}

async function sync() {
  const appDir = fileURLToPath(new URL('..', import.meta.url));
  const load = async (path) => (await runnerImport(resolve(appDir, path), { configFile: false, logLevel: 'silent' })).module;
  const { BODY_CHARTS, mainChart } = await load('../packages/core/domain/links/bodyCharts.ts');
  const { readBrandProduct } = await load('../packages/core/domain/links/brandProducts.ts');
  const { BRAND_IMAGE_HOSTS } = await load('../packages/core/ui-logic/state/brandFeed.ts');
  const out = resolve(appDir, '../packages/core/domain/links/brandProducts.generated.json');

  const io = {
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
    get: async (url) => {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000) });
      return { status: response.status, body: await response.text(), retryAfter: Number(response.headers.get('retry-after')) };
    },
  };
  const results = {};
  for (const brand of SYNC_BRANDS) {
    const read = await fetchStore(mainChart(brand).store, io);
    results[brand] = read.failed ? read : pickProducts(brand, read.products, readBrandProduct);
  }
  const today = new Date().toISOString().slice(0, 10);
  const file = buildCatalogue(JSON.parse(readFileSync(out, 'utf8')), results, today, BODY_CHARTS);
  writeFileSync(out, `${JSON.stringify(file, null, 1)}\n`);
  const lines = reportLines(results, file, { charts: BODY_CHARTS, imageHosts: BRAND_IMAGE_HOSTS });
  console.log(lines.join('\n'));
  const summary = summaryPath(process.argv);
  if (summary) {
    writeSummary(summary, lines, today);
    // Only in a workflow: there they become annotations.
    for (const line of warningLines(results)) console.log(line);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await sync();
