/**
 * The answer key: what Choudo's own hand-written reader makes of the same link, for
 * Uniqlo US (through the fetch service's routes, as the website does) and Zara US
 * (straight from this laptop to Zara's own addresses, as the phone does). Null for
 * any other shop. The same fetches feed the brand readers (brandReads.ts). Loaded by
 * the dev server through Vite (ssrLoadModule).
 */

import type { SeedGarment } from '@choudo/core/domain/garments/types';
import { parseProductLink, uniqloToSeedGarment, zaraSizeGuideId, zaraToSeedGarment, zaraUrls, type UniqloLink, type ZaraLink } from '@choudo/core/domain/links';
import { FETCH_SERVICE } from '../../src/links/service';

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return res.json();
}

/** Uniqlo's size-chart and details JSON for a link, through the fetch service's routes. */
export async function uniqloJson(link: UniqloLink): Promise<{ chart: unknown; details: unknown }> {
  const at = `${FETCH_SERVICE}/uniqlo/${link.productCode}`;
  const [chart, details] = await Promise.all([getJson(`${at}/size-chart`), getJson(`${at}/details`)]);
  return { chart, details };
}

/** Zara's search and size-guide JSON for a link, straight from Zara; null when the search has no such product. */
export async function zaraJson(link: ZaraLink): Promise<{ search: unknown; guide: unknown } | null> {
  const search = await getJson(zaraUrls.search(link.seoId));
  const id = zaraSizeGuideId(search, link);
  if (id === null) return null;
  return { search, guide: await getJson(zaraUrls.sizeGuide(id)) };
}

export async function handReaderGarment(url: string): Promise<SeedGarment | null> {
  const link = parseProductLink(url);
  if (!link || link.brand === 'unknown') return null;
  const capturedOn = new Date().toISOString().slice(0, 10);
  if (link.brand === 'uniqlo') {
    const { chart, details } = await uniqloJson(link);
    const r = uniqloToSeedGarment(chart, details, link, capturedOn);
    if (!r.ok) throw new Error(`Choudo's Uniqlo reader: ${r.reason}`);
    return r.garment;
  }
  const json = await zaraJson(link);
  if (!json) throw new Error("Choudo's Zara reader found no product for this link");
  const r = zaraToSeedGarment(json.search, json.guide, link, capturedOn);
  if (!r.ok) throw new Error(`Choudo's Zara reader: ${r.reason}`);
  return r.garment;
}
