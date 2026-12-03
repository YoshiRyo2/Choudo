// Reads the body-chart brands' public product lists into
// packages/core/domain/links/brandProducts.generated.json, for Discover's brand cards. Run by hand on a
// developer's machine, then commit the file: never called by the website, the phone app, CI or the
// fetch service.
//
//   npm run catalogue:sync
//
// One request a second, one retry, and it stops when a store says no: that brand keeps its previous
// products. What a product must have is in core (domain/links/brandProducts.ts).

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

export const SYNC_BRANDS = ['princesspolly', 'edikted'];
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

/** A store's products as cards need them (the newest MAX_PER_BRAND), and how many were left out, by reason. */
export function pickProducts(chart, rawProducts, readShopifyProduct) {
  const dropped = { noKind: 0, noSize: 0, labelMismatch: 0, soldOut: 0, unreadable: 0 };
  const byId = new Map();
  for (const raw of rawProducts) {
    const read = readShopifyProduct(chart, raw);
    if ('product' in read) byId.set(read.product.id, read.product);
    else dropped[read.dropped] += 1;
  }
  const products = [...byId.values()]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id))
    .slice(0, MAX_PER_BRAND);
  return { products, dropped };
}

/** The new file from the previous one and each brand's result. Unchanged products keep the previous date, so the file stays byte-identical. */
export function buildCatalogue(previous, results, fetchedOn) {
  const brands = { ...previous.brands };
  let products = previous.products;
  for (const [key, result] of Object.entries(results)) {
    if (result.failed) continue;
    brands[key] = { count: result.products.length, dropped: result.dropped };
    products = [...products.filter((p) => p.chartKey !== key), ...result.products];
  }
  products = [...products].sort((a, b) => a.chartKey.localeCompare(b.chartKey) || a.id.localeCompare(b.id));
  const sortedBrands = Object.fromEntries(Object.entries(brands).sort(([a], [b]) => a.localeCompare(b)));
  const same = JSON.stringify([sortedBrands, products]) === JSON.stringify([previous.brands, previous.products]);
  return { fetchedOn: same ? previous.fetchedOn : fetchedOn, brands: sortedBrands, products };
}

/** One line per brand: kept and dropped, or why it couldn't be read. */
export function reportLines(results, file) {
  return Object.entries(results).map(([key, result]) => {
    if (result.failed) return `${key}: ${result.failed}. Kept its previous ${file.products.filter((p) => p.chartKey === key).length} products.`;
    const dropped = Object.entries(result.dropped).map(([reason, n]) => `${reason} ${n}`);
    return `${key}: kept ${result.products.length}. Dropped: ${dropped.join(', ')}.`;
  });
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
  const { BODY_CHARTS } = await load('../packages/core/domain/links/bodyCharts.ts');
  const { readShopifyProduct } = await load('../packages/core/domain/links/brandProducts.ts');
  const out = resolve(appDir, '../packages/core/domain/links/brandProducts.generated.json');

  const io = {
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
    get: async (url) => {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000) });
      return { status: response.status, body: await response.text(), retryAfter: Number(response.headers.get('retry-after')) };
    },
  };
  const results = {};
  for (const key of SYNC_BRANDS) {
    const read = await fetchStore(BODY_CHARTS[key].store, io);
    results[key] = read.failed ? read : pickProducts(BODY_CHARTS[key], read.products, readShopifyProduct);
  }
  const file = buildCatalogue(JSON.parse(readFileSync(out, 'utf8')), results, new Date().toISOString().slice(0, 10));
  writeFileSync(out, `${JSON.stringify(file, null, 1)}\n`);
  console.log(reportLines(results, file).join('\n'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await sync();
