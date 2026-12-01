/**
 * A product page's own data, read by plain code: Shopify's product JSON, JSON-LD
 * (schema.org Product / ProductGroup), the description's lines, and what the name
 * says about the garment. Each returns only what it found.
 */

import type { GarmentType, SleevelessNeckline } from '@choudo/core/domain/garments/types';
import type { ReadPart } from './mergeRead';
import { INTENT_WORDS } from './proportions';
import { keyOf } from './tableChart';
import type { ChartKey, GarmentSample, ReaderOutput, Sourced } from './types';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const unique = <T>(xs: T[]) => [...new Set(xs)];

/** An image link as https ("//cdn…" made https), or null. */
function https(u: unknown): string | null {
  const s = text(u) ?? (isObject(u) ? (text(u.src) ?? text(u.url) ?? text(u.contentUrl)) : null);
  if (!s) return null;
  const abs = s.startsWith('//') ? `https:${s}` : s;
  return abs.startsWith('https://') ? abs : null;
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", '#39': "'", nbsp: ' ', lt: '<', gt: '>', '#34': '"', rdquo: '”', ldquo: '“' };

/** A description's HTML as plain lines. */
function htmlText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#?\w+);/g, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m);
}

/** Words that say how a garment fits, in a description line or a product name. */
export const FIT_WORDS = [...INTENT_WORDS.map(([, re]) => re), /\b(cropped|longline)\b/i];

const NUM = String.raw`\d+(?:[.,]\d+)?(?:\s+\d\/\d|[½¼¾])?`;
const UNIT = String.raw`cm|centimet\w*|inches|inch|in\.?|"|″`;
/** A number with its unit: "20.5"", "52cm", "22 in", "46,5 cm". */
const PAIR = new RegExp(String.raw`(${NUM})\s*(${UNIT})(?![A-Za-z])`, 'gi');
const unitOf = (u: string): 'cm' | 'in' => (/^c/i.test(u) ? 'cm' : 'in');

const MODEL_LINE = /\bmodels?\b|\bwearing\b|\bwears\b|\bheight\b/i;

/** The chart key a measurement's words name: keyOf's, plus "long" for a length ("22" long"). */
const keyOfWords = (words: string): ChartKey | null => (/^\s*long\s*$/i.test(words) ? 'length' : keyOf(words));

/**
 * One measurement, label first ("Length: 22"", "Bust 16 in") or number first
 * ("20.5" (52cm) length", "22" long", "52 cm / 20.5 in length"). Printed in both
 * units, the cm is taken, whichever comes first. Null when it isn't one.
 */
function measurement(segment: string): { key: ChartKey; raw: string; unit: 'cm' | 'in' } | null {
  const pairs = [...segment.matchAll(PAIR)];
  if (!pairs.length) return null;
  const start = pairs[0]!.index!;
  const end = pairs.at(-1)!.index! + pairs.at(-1)![0].length;
  // Between the numbers only brackets and slashes: "20.5" (52cm)", "52 cm / 20.5 in".
  if (!/^[\s()/]*$/.test(segment.slice(start, end).replace(PAIR, ''))) return null;
  const before = segment.slice(0, start).replace(/[\s:\-–]+$/, '');
  const after = segment.slice(end).replace(/^[\s)]+/, '');
  // A number before this one ("Chest 26 – 28 in") is a range or another measurement: never half of it.
  if (/\d/.test(before) || /[-–—]\s*$/.test(segment.slice(0, start))) return null;
  // The label before the number wins ("Length 25 in from shoulder" is a length); else the words after it.
  const key = (/[A-Za-z]/.test(before) ? keyOfWords(before) : null) ?? (/[A-Za-z]/.test(after) ? keyOfWords(after) : null);
  if (!key) return null;
  const pick = pairs.find((p) => unitOf(p[2]!) === 'cm') ?? pairs[0]!;
  return { key, raw: pick[1]!, unit: unitOf(pick[2]!) };
}

/**
 * Measurement lines ("Length: 22"", "20.5" (52cm) length, 15.5" (39cm) bust") and fit
 * words in a description, each sourced to its line. A line may hold several
 * measurements, split on "," ";" "·" (never a decimal comma).
 */
export function descriptionLines(description: string): {
  fitWords: Sourced[];
  oneSizeValues: Partial<Record<ChartKey, Sourced>>;
  unit: 'cm' | 'in' | null;
} {
  const lines = unique(
    description
      .split(/\n|•/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean),
  );
  const source = (line: string) => `description › "${line}"`;
  const fitWords: Sourced[] = lines.filter((l) => FIT_WORDS.some((re) => re.test(l))).map((l) => ({ raw: l, source: source(l), from: 'data' }));
  // A line about the model ("Model's height 178 cm, bust 82 cm", "wears size S") is a body, never the garment.
  const measured = lines.filter((line) => !MODEL_LINE.test(line)).flatMap((line) =>
    line.split(/,\s+|;|·/).flatMap((segment) => {
      const m = measurement(segment.trim());
      return m ? [{ ...m, line }] : [];
    }),
  );
  // One unit, never mixed: cm when both are printed; a line with no unit is never read.
  const unit = measured.some((m) => m.unit === 'cm') ? 'cm' : measured.length ? 'in' : null;
  const oneSizeValues: Partial<Record<ChartKey, Sourced>> = {};
  for (const m of measured) if (m.unit === unit && !oneSizeValues[m.key]) oneSizeValues[m.key] = { raw: m.raw, source: source(m.line), from: 'data' };
  return { fitWords, oneSizeValues, unit };
}

const SIZE_WORDS: [RegExp, string][] = [
  [/^(x-small|extra small|xsmall)$/i, 'XS'],
  [/^(x-large|extra large|xlarge)$/i, 'XL'],
  [/^small$/i, 'S'],
  [/^medium$/i, 'M'],
  [/^large$/i, 'L'],
];
const sizeWord = (w: string) => SIZE_WORDS.find(([re]) => re.test(w.trim()))?.[1] ?? w.trim().toUpperCase();

const TAKEN_FROM = /(?:garment )?measurements[^.]{0,40}?taken from size:?\s*(x-small|x-large|xsmall|xlarge|extra small|extra large|small|medium|large|[A-Za-z0-9]{1,4})\b/i;
/** How far past "taken from size" the measurements may be printed. */
const SAMPLE_WINDOW = 300;
const SAME_LINE = new RegExp(String.raw`^[-•*]?\s*([A-Za-z][A-Za-z ()/-]*?)\s*:\s*(${NUM})\s*(${UNIT})\s*$`, 'i');
const LABEL_LINE = /^[-•*]?\s*([A-Za-z][A-Za-z ()/-]*?)\s*:\s*$/;
const VALUE_LINE = new RegExp(String.raw`^(${NUM})\s*(${UNIT})\s*$`, 'i');

/**
 * One size's garment measurements: "Measurements taken from size Small" and the
 * measurement lines printed within the next few hundred characters, a value on its
 * label's line ("- Chest: 26"") or lines below it (Abercrombie prints how to measure
 * in between). Each value's source is its snippet of the page, so the text check
 * finds it. Null when there's no such sentence or no measurement after it.
 */
export function singleSizeMeasures(text: string): GarmentSample<Sourced> | null {
  const taken = TAKEN_FROM.exec(text);
  if (!taken) return null;
  const windowText = text.slice(taken.index + taken[0].length, taken.index + taken[0].length + SAMPLE_WINDOW);
  const lines = windowText.split('\n');
  const values: Partial<Record<ChartKey, Sourced>> = {};
  let unit: 'cm' | 'in' | null = null;
  let pending: { key: ChartKey; at: number } | null = null;
  const take = (key: ChartKey, raw: string, u: string, snippet: string) => {
    const vu = unitOf(u);
    if (values[key] || (unit && unit !== vu)) return;
    unit = vu;
    values[key] = { raw, source: snippet.trim(), from: 'text' };
  };
  for (const [i, line] of lines.entries()) {
    const same = SAME_LINE.exec(line);
    const sameKey = same ? keyOf(same[1]!) : null;
    if (same && sameKey) {
      take(sameKey, same[2]!, same[3]!, line);
      pending = null;
      continue;
    }
    const label = LABEL_LINE.exec(line);
    const labelKey = label ? keyOf(label[1]!) : null;
    if (label && labelKey) {
      pending = { key: labelKey, at: i };
      continue;
    }
    const value = VALUE_LINE.exec(line.trim());
    if (value && pending) {
      const { key, at } = pending;
      take(key, value[1]!, value[2]!, lines.slice(at, i + 1).join('\n'));
      pending = null;
      continue;
    }
    // Past the sample: once a value is read, the first other line ("Model info") ends it.
    // A label's how-to lines (Abercrombie) come while it waits for its value.
    if (line.trim() && !pending && Object.keys(values).length) break;
  }
  if (!unit || !Object.keys(values).length) return null;
  const sample: GarmentSample<Sourced> = { size: sizeWord(taken[1]!), unit, values };
  if (/highest point of (your|the) shoulder/i.test(windowText)) sample.lengthFrom = 'hps';
  return sample;
}

/** A description's fit words and one-size numbers as a part. */
function describe(html: unknown): ReadPart {
  const d = text(html);
  if (!d) return {};
  const description = htmlText(d);
  const { fitWords, oneSizeValues, unit } = descriptionLines(description);
  return { description, ...(fitWords.length ? { fitWords } : {}), ...(unit ? { oneSize: { unit, values: oneSizeValues } } : {}) };
}

type Photo = ReaderOutput['photos'][number];

/** Shopify's /products/<handle>.js (or .json) product. */
/** A vendor field holding a product code ("S19096_WHITE"), not a brand: no spaces, a digit, and a _ or -. */
export const looksLikeCode = (vendor: string) => !/\s/.test(vendor) && /\d/.test(vendor) && /[_-]/.test(vendor);

/** A brand from the shop's host ("edikted.com" → "Edikted"): only when no reader found one. */
export function brandFromHost(url: string): string {
  try {
    const label = new URL(url).hostname.replace(/^(www|us|shop|store|en)\./, '').split('.')[0] ?? '';
    return label ? label[0]!.toUpperCase() + label.slice(1) : '';
  } catch {
    return '';
  }
}

/**
 * A Shopify vendor that is a line of the shop's own brand ("Princess Polly Lower
 * Impact" on princesspolly.com) is named by the brand: the vendor's first words that
 * spell the shop's host ("princesspolly"). Any other vendor is kept.
 */
function shopBrand(vendor: string, pageUrl: string): string {
  const host = brandFromHost(pageUrl).toLowerCase();
  if (!host) return vendor;
  const words = vendor.split(/\s+/);
  for (let n = 1; n <= words.length; n++) {
    const lead = words.slice(0, n).join(' ');
    if (lead.replace(/[^a-z0-9]/gi, '').toLowerCase() === host) return lead;
  }
  return vendor;
}

export function fromShopify(product: unknown, pageUrl: string): ReadPart {
  const p = isObject(product) && isObject(product.product) ? product.product : product;
  if (!isObject(p)) return {};
  const options = list(p.options).map((o, i) => ({ name: (typeof o === 'string' ? o : isObject(o) ? text(o.name) : null) ?? '', position: isObject(o) && typeof o.position === 'number' ? o.position : i + 1, values: isObject(o) ? list(o.values).map(text).filter((v) => v !== null) : [] }));
  const variants = list(p.variants).filter(isObject);
  const valueOf = (v: Json, position: number) => text(v[`option${position}`]);
  const sizeOption = options.find((o) => /^size$/i.test(o.name));
  const colourOption = options.find((o) => /^colou?r$/i.test(o.name));

  const part: ReadPart = { ...describe(p.description ?? p.body_html) };
  const name = text(p.title);
  const brand = text(p.vendor);
  if (name) part.name = name;
  if (brand && !looksLikeCode(brand)) part.brand = shopBrand(brand, pageUrl);
  if (sizeOption) {
    const values = sizeOption.values.length ? sizeOption.values : unique(variants.map((v) => valueOf(v, sizeOption.position)).filter((v) => v !== null));
    const sold = values.filter((s) => variants.some((v) => valueOf(v, sizeOption.position) === s && v.available !== false));
    // A one-size product is still that size when it's sold out (its measurements still read).
    if (sold.length) part.sizesSold = sold;
    else if (values.length === 1) part.sizesSold = values;
  }

  const colourOfImage = new Map<string, string>();
  const colours: ReaderOutput['colours'] = [];
  if (colourOption) {
    for (const c of colourOption.values) {
      const photoUrls = unique(variants.filter((v) => valueOf(v, colourOption.position) === c).map((v) => https(v.featured_image)).filter((u) => u !== null));
      photoUrls.forEach((u) => colourOfImage.set(u, c));
      colours.push({ name: c, photoUrls });
    }
  }
  const urls = unique([...list(p.images).map(https), ...variants.map((v) => https(v.featured_image))].filter((u) => u !== null));
  // A product sold in one colour: every product photo is of it.
  if (colours.length === 1) {
    colours[0]!.photoUrls = unique([...colours[0]!.photoUrls, ...urls]);
    urls.forEach((u) => colourOfImage.set(u, colours[0]!.name));
  }
  if (colours.length) part.colours = colours;
  const photos: Photo[] = urls.map((url) => ({ url, shows: 'other', view: 'other', colour: colourOfImage.get(url) ?? null }));
  if (photos.length) part.photos = photos;
  return part;
}

const typesOf = (n: Json) => list(n['@type']).map(String);

/** Every node in the page's JSON-LD, @graph and arrays flattened. */
function nodesOf(nodes: unknown[]): Json[] {
  const out: Json[] = [];
  const walk = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!isObject(n)) return;
    out.push(n);
    list(n['@graph']).forEach(walk);
  };
  nodes.forEach(walk);
  return out;
}

const OUT_OF_STOCK = /OutOfStock|SoldOut|Discontinued/i;
const inStock = (offerish: unknown) => list(offerish).every((o) => !isObject(o) || !OUT_OF_STOCK.test(String(o.availability ?? '')));

/** The first schema.org Product (or ProductGroup) in the page's JSON-LD. */
export function fromJsonLd(nodes: unknown[]): ReadPart {
  const products = nodesOf(nodes).filter((n) => typesOf(n).some((t) => t === 'Product' || t === 'ProductGroup'));
  // A ProductGroup is the whole product (its variants, its gallery); a lone Product beside it is often one look (Edikted).
  const product = products.find((n) => typesOf(n).includes('ProductGroup')) ?? products[0];
  if (!product) return {};
  const part: ReadPart = { ...describe(product.description) };
  const name = text(product.name);
  const brand = text(product.brand) ?? (isObject(product.brand) ? text(product.brand.name) : null);
  if (name) part.name = name;
  if (brand) part.brand = brand;

  // Sizes and colours from the variants, else from the offers.
  const variants = list(product.hasVariant).filter(isObject);
  const items = variants.length
    ? variants.map((v) => ({ size: text(v.size), colour: text(v.color), image: list(v.image).map(https).filter((u) => u !== null), available: inStock(v.offers) }))
    : list(product.offers)
        .filter(isObject)
        .map((o) => ({ size: text(o.size), colour: text(o.color), image: [] as string[], available: inStock(o) }));
  const sizes = unique(items.filter((i) => i.available && i.size).map((i) => i.size!));
  const allSizes = unique(items.filter((i) => i.size).map((i) => i.size!));
  // A one-size product is still that size when it's sold out; several all sold out say nothing.
  if (sizes.length) part.sizesSold = sizes;
  else if (allSizes.length === 1) part.sizesSold = allSizes;
  const colours = unique(items.map((i) => i.colour).filter((c) => c !== null)).map((c) => ({
    name: c,
    photoUrls: unique(items.filter((i) => i.colour === c).flatMap((i) => i.image)),
  }));
  if (colours.length) part.colours = colours;
  const colourOf = new Map(colours.flatMap((c) => c.photoUrls.map((u) => [u, c.name] as const)));
  // Another entry for the same product (Edikted's one-look Product beside its ProductGroup) adds its images;
  // a related or recommended product on the page never does.
  const sameName = (n: Json) => (text(n.name) ?? '').toLowerCase() === (text(product.name) ?? '').toLowerCase() && text(n.name) !== null;
  const others = products.filter((n) => n !== product && sameName(n)).flatMap((n) => list(n.image).map(https));
  const urls = unique([...list(product.image).map(https), ...items.flatMap((i) => i.image), ...others].filter((u) => u !== null));
  if (urls.length) part.photos = urls.map((url) => ({ url, shows: 'other', view: 'other', colour: colourOf.get(url) ?? null }));
  return part;
}

const NOT_TOPS: [RegExp, GarmentType][] = [
  [/\bdress(es)?\b/i, 'dress'],
  [/\bskirts?\b/i, 'skirt'],
  [/\bjeans?\b/i, 'jeans'],
  [/\bleggings?\b/i, 'leggings'],
  [/\bshorts\b/i, 'shorts'],
  [/\b(pants?|trousers?)\b/i, 'trousers'],
];
/** Tops, most specific first: a "polo shirt" is a polo, a "t-shirt" a tee. */
const TOPS: [RegExp, GarmentType][] = [
  [/\bpolo\b/i, 'polo'],
  [/\b(hoodie|hooded)\b/i, 'hoodie'],
  [/\bsweatshirt\b/i, 'sweatshirt'],
  [/\bcardigan\b/i, 'cardigan'],
  [/\b(sweater|jumper|pullover|knit)\b/i, 'sweater'],
  [/\b(jacket|blazer|shacket)\b/i, 'jacket'],
  [/\bcoat\b/i, 'coat'],
  // A shirt is a button-up only when it says buttons or a collar; "T Shirt", "Short-Sleeve Shirt" and a plain shirt are tees.
  [/\b(blouse|button(ed)?([- ]?(up|down))?|oxford|poplin|collar(ed)?)\b/i, 'button-up'],
  [/\b(tee|t-shirt|t shirt|tshirt|shirt|tops?|tank|cami|camisole|halter(neck)?|bandeau|crop)\b/i, 'tee'],
];

/**
 * Sleeveless styles, first match wins: a "strapless bra" to wear under a cami
 * isn't a strapless top. A plain "tank" or "sleeveless" stays a tee for now.
 */
const SLEEVELESS: [RegExp, SleevelessNeckline][] = [
  [/\bstrapless\b(?!\s+bras?\b)|\btube\s+tops?\b|\bbandeau\b(?!\s+bras?\b)/i, 'strapless'],
  [/\bhalter/i, 'halter'],
  [/\b(cami|camisole|spaghetti[- ]straps?|strappy)\b/i, 'cami'],
];
const styleOf = (s: string): SleevelessNeckline | null => SLEEVELESS.find(([re]) => re.test(s))?.[1] ?? null;
/** A name that says its sleeve outright ("Halter Neck Long Sleeve Top") keeps it, whatever the style. */
const NAMED_SLEEVE = /(long|short)[- ]sleeve|\bls\b/i;

/** Where the last match of any of these is in the text, or -1. */
function lastAt(s: string, table: [RegExp, GarmentType][]): number {
  return Math.max(-1, ...table.flatMap(([re]) => [...s.matchAll(new RegExp(re.source, 'gi'))].map((m) => m.index)));
}

/** One text's answer, or null when it names no garment ("Shirt Dress" is a dress: the last word decides). */
function factsOf(s: string): { isTop: boolean; garmentType: GarmentType } | null {
  const top = lastAt(s, TOPS);
  const notTop = lastAt(s, NOT_TOPS);
  if (top < 0 && notTop < 0) return null;
  if (notTop > top) return { isTop: false, garmentType: NOT_TOPS.find(([re]) => re.test(s))![1] };
  return { isTop: true, garmentType: TOPS.find(([re]) => re.test(s))![1] };
}

function sleeveOf(s: string): 'short' | 'long' | null {
  if (/long[- ]sleeve|\bls\b/i.test(s)) return 'long';
  if (/short[- ]sleeve|\btee\b|\bt[- ]?shirt/i.test(s)) return 'short';
  return null;
}

/**
 * What the product's name (else other text: breadcrumbs, the shop's product type)
 * says: a top or not, which garment type, which sleeve. garmentType null = it doesn't say.
 * A tee is sleeveless (sleeve "none" and a halter, cami or strapless neckline) when its
 * name says so, or its other text or description does, and its name doesn't name a sleeve.
 */
export function textFacts(
  name: string,
  other: string,
  description = '',
): Pick<ReaderOutput, 'isTop' | 'garmentType' | 'sleeve'> & Partial<Pick<ReaderOutput, 'neckline'>> {
  const facts = factsOf(name) ?? factsOf(other);
  const sleeve = sleeveOf(name) ?? sleeveOf(other);
  const sleeveless = facts?.garmentType === 'tee' && !NAMED_SLEEVE.test(name);
  const style = sleeveless ? (styleOf(name) ?? (sleeveOf(name) ? null : (styleOf(other) ?? styleOf(description)))) : null;
  if (style) return { isTop: true, garmentType: 'tee', sleeve: 'none', neckline: style };
  const type = facts?.garmentType === 'tee' && sleeve === 'long' ? 'long-sleeve-tee' : (facts?.garmentType ?? null);
  return { isTop: facts?.isTop ?? false, garmentType: type, sleeve };
}
