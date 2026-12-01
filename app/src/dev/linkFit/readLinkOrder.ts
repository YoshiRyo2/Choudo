/**
 * What code can read off a captured page, in order: Shopify's product JSON, the
 * JSON-LD Product, the best size-chart table, and what the name says. The server
 * puts Choudo's brand readers before these and asks the local model only when
 * code found no chart or no name.
 */

import type { ProductLink } from '@choudo/core/domain/links';
import { mergeRead, type ReadPart } from './mergeRead';
import { FIT_WORDS, fromJsonLd, fromShopify, singleSizeMeasures, textFacts } from './productData';
import { bestChart, type PageTable, type TableSkip } from './tableChart';
import type { GarmentSample, ReadBy, Sourced } from './types';

/** A control clicked looking for the size guide: its text, and whether what it opened was kept as the guide. */
export interface SizeGuideTry {
  text: string;
  kept: boolean;
}

/** The parts of a page capture code reads (openPage.ts's PageCapture has them all). */
export interface CodeCapture {
  tables: PageTable[];
  jsonLd: unknown[];
  shopify: unknown | null;
  text: string;
  /** Every control clicked looking for the size guide (none saved before 1 Dec). */
  sizeGuideTried?: SizeGuideTry[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Breadcrumb names and the shop's product type: what the page files the product under. */
function filedUnder(capture: CodeCapture): string {
  const words: string[] = [];
  const shop = isObject(capture.shopify) && isObject(capture.shopify.product) ? capture.shopify.product : capture.shopify;
  if (isObject(shop) && typeof shop.type === 'string') words.push(shop.type);
  if (isObject(shop) && typeof shop.product_type === 'string') words.push(shop.product_type);
  const walk = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!isObject(n)) return;
    if ([n['@type']].flat().includes('BreadcrumbList')) {
      for (const el of [n.itemListElement].flat()) {
        const name = isObject(el) ? (el.name ?? (isObject(el.item) ? el.item.name : undefined)) : undefined;
        if (typeof name === 'string') words.push(name);
      }
    }
    if (n['@graph']) walk(n['@graph']);
  };
  walk(capture.jsonLd);
  return words.join(' / ');
}

/**
 * One size's garment measurements: off the page text (each snippet checked against
 * it), else off the description, where they're data sourced to its lines.
 */
function garmentSampleOf(pageText: string, description: string): GarmentSample<Sourced> | null {
  const onPage = singleSizeMeasures(pageText);
  if (onPage) return onPage;
  const inDescription = singleSizeMeasures(description);
  if (!inDescription) return null;
  const values = Object.fromEntries(
    Object.entries(inDescription.values).map(([key, v]) => [key, { raw: v.raw, source: `description › "${v.source.replace(/\s+/g, ' ')}"`, from: 'data' as const }]),
  );
  return { ...inDescription, values };
}

export function planRead(
  capture: CodeCapture,
  link: ProductLink | null,
): { parts: { by: ReadBy; part: ReadPart }[]; needsModel: boolean; skipped: TableSkip[] } {
  const parts: { by: ReadBy; part: ReadPart }[] = [];
  const pageUrl = link && 'url' in link ? link.url : link && 'host' in link ? `https://${link.host}/` : '';
  if (capture.shopify) parts.push({ by: 'code', part: fromShopify(capture.shopify, pageUrl) });
  parts.push({ by: 'code', part: fromJsonLd(capture.jsonLd) });
  const { chart, skipped } = bestChart(capture.tables);
  if (chart) parts.push({ by: 'code', part: { chart } });
  const name = mergeRead(parts).name;
  // A fit word in the name ("Baby T Shirt", "Boxy Tee") is the brand's word too, sourced to the name.
  if (name && FIT_WORDS.some((re) => re.test(name))) parts.push({ by: 'code', part: { fitWords: [{ raw: name, source: `product name › "${name}"`, from: 'data' }] } });
  const description = parts.map((p) => p.part.description).find((d) => d) ?? '';
  const sample = garmentSampleOf(capture.text, description);
  if (sample) parts.push({ by: 'code', part: { garmentSample: sample } });
  const facts = textFacts(name, filedUnder(capture), description);
  // Only what the text says: an undecided name leaves top-or-not to the local model.
  if (facts.garmentType !== null) parts.push({ by: 'code', part: facts });
  else if (facts.sleeve) parts.push({ by: 'code', part: { sleeve: facts.sleeve } });
  const kept = parts.filter((p) => Object.keys(p.part).length > 0);
  const merged = mergeRead(kept);
  return { parts: kept, needsModel: !merged.chart || !merged.name, skipped };
}
