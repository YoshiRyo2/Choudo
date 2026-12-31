/**
 * The Check tab's wording: paste a product link, get a size.
 * Errors say what happened and the next step, never whose fault it was.
 */

import type { BodyType } from '../domain/body';
import {
  BRAND_KEYS,
  mainChart,
  titleCase,
  type BodyChart,
  type BodyChartAnswer,
  type BodyMeasure,
  type BrandKey,
  type ChartPlace,
  type LinkBrand,
  type MeasurePlace,
  type PieceKind,
  type ProductLink,
} from '../domain/links';
import type { Need, ShopBody } from '../domain/sizes';
import { BODY_WORD } from './catalogueText';
import { ownSizeTrust, roughTrust, sizeTrust, type Trust } from './sizeTrust';

export type { LinkBrand } from '../domain/links';

export const CHECK_TEXT = {
  /** The tab's heading, for screen readers only: the link field is what shows. */
  title: 'Check a link',
  /** The visible label over the link field, on the website and the phone. */
  fieldLabel: 'Product link',
  field: 'Paste a Uniqlo or Zara link',
  paste: 'Paste',
  submit: 'Check size',
  scope: 'Works with Uniqlo US and Zara US tops for now.',
  retry: 'Retry',
  tryOn: 'Try it on',
  recent: 'Recent checks',
  fromLink: 'From your link',
  unsupportedHosts: 'Unsupported hosts',
  /** Over the mannequin preview drawn by Choudo. */
  onYou: 'On you',
  colour: 'Colour',
  /** Under the result when the product's sleeve is neither short nor long (drawn short). */
  otherSleeve: 'Choudo draws short and long sleeves only for now.',
  /** The tag at the top of the Check tab and beside the wordmark. */
  beta: 'Beta',
  /** The About sheet's line about the beta. */
  betaLine: 'Choudo is in beta. Sizes are still being tested against real purchases.',
  /** Opens the waitlist form (the website: under the field, and in the About sheet). */
  waitlist: 'Get the iPhone app when it’s out',
  /** Under the answer: opens the fit follow-up form with the product's link and the suggested size. */
  followUp: 'Buying this? We’ll ask how it fits',
} as const;

/** "OFF WHITE" → "Off White": a colour name as the brand gives it, for reading. */
export const colourLabel = (name: string): string => titleCase(name);

const BRAND_NAME: Record<LinkBrand, string> = { uniqlo: 'Uniqlo', zara: 'Zara' };
const BRAND_SITE: Record<LinkBrand, string> = { uniqlo: 'uniqlo.com', zara: 'zara.com' };

/** The lines that name the brand being checked: "Reading Zara’s size chart…", "Open at Zara", "Photo: Zara". */
export function brandText(brand: LinkBrand): { loading: string; openAt: string; photoCredit: string } {
  const name = BRAND_NAME[brand];
  return {
    loading: `Reading ${name}’s size chart…`,
    openAt: `Open at ${name}`,
    /** Under the brand's photo, which is shown as it is. */
    photoCredit: `Photo: ${name}`,
  };
}

/** A checked garment's link to its page: "Shop the M at Uniqlo", or "Open at Uniqlo" without a size to buy. */
export const garmentShopText = (brand: string, size?: string): string => (size ? `Shop the ${size} at ${brand}` : `Open at ${brand}`);

/** The brand a checked product came from (its garment's `brand`, "Uniqlo" or "Zara"). */
export const productBrand = (garment: { brand: string }): LinkBrand => (garment.brand === BRAND_NAME.zara ? 'zara' : 'uniqlo');

/** Why a check didn't give a size. */
export type CheckError =
  | 'no-link'
  | 'unknown-brand'
  | 'other-region'
  /** No answer: she's offline, or the request timed out. */
  | 'network'
  /** The brand (or the website's fetch service) answered with an error status: not her connection. */
  | 'blocked'
  | 'not-found'
  | 'unsupported-parts'
  | 'no-sizes'
  | 'unreadable-chart'
  | 'bad-response'
  /** A link the brand reads only from the phone (the website's fetch service is turned away). */
  | 'app-only';

const errorText = (brand: LinkBrand): Record<CheckError, string> => {
  const name = BRAND_NAME[brand];
  return {
    'no-link': `Paste a product link from ${BRAND_SITE[brand]}.`,
    'unknown-brand': 'Choudo can read Uniqlo and Zara links for now. More brands soon.',
    'other-region': `Only ${name} US links for now.`,
    network: `Couldn’t reach ${name}. Check your connection and try again.`,
    blocked: `${name} isn’t answering Choudo right now. Try again in a moment.`,
    'not-found': `${name} has no product at this link. Paste another product link.`,
    'unsupported-parts': `Choudo can only check tops from ${name} for now.`,
    'no-sizes': `${name} doesn’t list garment measurements for this product. Try another one.`,
    'unreadable-chart': 'Choudo can’t read this product’s size chart yet. Try another product.',
    'bad-response': `Couldn’t read ${name}’s size chart. Try again in a moment.`,
    'app-only': `${name} links work in Choudo’s iPhone app for now, not on the website. Paste a Uniqlo link here.`,
  };
};

const ERROR_TEXT: Record<LinkBrand, Record<CheckError, string>> = { uniqlo: errorText('uniqlo'), zara: errorText('zara') };

/**
 * Which brands this Check tab reads. The phone reads Uniqlo and Zara; the website reads Uniqlo only
 * while Zara turns its fetch service away (`zara: false`, app/src/links/service.ts ZARA_ON_WEB), and
 * the body-chart brands (`bodyCharts: true`, BODY_CHARTS: a size from the brand's body chart).
 */
export interface CheckReads {
  zara?: boolean;
  bodyCharts?: boolean;
}

/** "a", "a or b", "a, b or c". */
export const listWords = (items: readonly string[], last: 'or' | 'and'): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]!}`;

/** A body-chart brand in the scope line: the region its store is. */
const CHART_SCOPE: Record<BrandKey, string> = {
  princesspolly: 'Princess Polly US',
  edikted: 'Edikted',
  alo: 'Alo Yoga',
  ohpolly: 'Oh Polly US',
  whitefox: 'White Fox',
  meshki: 'Meshki US',
};

const siteOf = (chart: Pick<BodyChart, 'store'>): string => chart.store.replace(/^https:\/\//, '');

/** The field, the scope line and the two error lines that name the brands this Check tab reads. */
function readsText({ zara = true, bodyCharts = false }: CheckReads) {
  // Brands, not charts: each once, by its main chart.
  const charts = bodyCharts ? BRAND_KEYS.map(mainChart) : [];
  const names = ['Uniqlo', ...(zara ? ['Zara'] : []), ...charts.map((c) => c.name)];
  const sites = ['uniqlo.com', ...(zara ? ['zara.com'] : []), ...charts.map(siteOf)];
  const byChart = charts.length > 0 ? `, and ${listWords(charts.map((c) => CHART_SCOPE[c.brand]), 'and')} by their women’s body charts` : '';
  return {
    // Seven brand names don't fit a phone's field: the scope line under it names them.
    field: charts.length > 0 ? 'Paste a product link' : `Paste a ${listWords(names, 'or')} link`,
    scope: `Works with ${zara ? 'Uniqlo US and Zara US' : 'Uniqlo US'} tops for now${byChart}.`,
    noLink: `Paste a product link from ${listWords(sites, 'or')}.`,
    unknownBrand: `Choudo can read ${listWords(names, 'and')} links${zara ? '' : ' here'} for now. More brands soon.`,
  };
}

/** The field's label and the scope line under it, for the brands this Check tab reads. */
export const checkFieldText = (reads: CheckReads = {}): { field: string; scope: string } => {
  const { field, scope } = readsText(reads);
  return { field, scope };
};

/**
 * An error in words, naming the brand of the link it's about. Without a brand (no link at
 * all), "no-link" names the sites this Check tab reads and the rest read as Uniqlo's.
 */
export function checkErrorText(error: CheckError, brand?: LinkBrand, reads: CheckReads = {}): string {
  if (error === 'unknown-brand') return readsText(reads).unknownBrand;
  if (brand === undefined && error === 'no-link') return readsText(reads).noLink;
  return ERROR_TEXT[brand ?? 'uniqlo'][error];
}

/** Errors a second try might fix: they get a Retry button. */
export const canRetry = (error: CheckError): boolean => error === 'network' || error === 'blocked' || error === 'bad-response';

/**
 * Why a pasted text isn't a link Choudo can read, or null when it is one (a Uniqlo US or
 * Zara US product page). A brand's page that isn't a product gets the "paste a product link" line.
 * With `zara: false`, every zara.com link is "app-only".
 */
export function linkError(link: ProductLink | null, { zara = true }: CheckReads = {}): CheckError | null {
  if (link === null) return 'no-link';
  // Any zara.com link, where Zara can't be read: the phone can.
  if (!zara && (link.brand === 'zara' || (link.brand === 'unknown' && link.zara))) return 'app-only';
  if (link.brand === 'uniqlo' || link.brand === 'zara') return null;
  const reason = link.uniqlo ?? link.zara;
  if (reason === 'other-region') return 'other-region';
  if (reason === 'not-a-product') return 'no-link';
  return 'unknown-brand';
}

// ---------- body-chart mode: a size from the brand's body chart ----------

export const PIECE_KIND_LABEL: Record<PieceKind, string> = { top: 'Top', dress: 'Dress', bottoms: 'Bottoms' };

export const BODY_CHART_TEXT = {
  /** Over the Women’s / Men’s chips when the link doesn’t say whose sizes the piece comes in. */
  askSizing: 'Is it a women’s or men’s piece?',
  /** Under that question: the clothes it's asked about are nearly all unisex. */
  askSizingHelp: 'The link doesn’t say. If it’s unisex, pick the sizes you wear.',
  /** Over the Top / Dress / Bottoms chips when the link doesn't say what the piece is. */
  askKind: 'What kind of piece is it?',
  /** Over the row of sizes. */
  sizes: 'Their sizes',
} as const;

const KIND_PLURAL: Record<PieceKind, string> = { top: 'tops', dress: 'dresses', bottoms: 'bottoms' };

/** Under a piece that's loose, too big or between sizes: others that fit in one size. */
export const BETTER_FITS_TEXT = {
  title: 'These fit you better',
  why: (kind: PieceKind): string => `Similar ${KIND_PLURAL[kind]} where your measurements land in one size`,
} as const;

/** The chip that lets you change a kind guessed from the link: "Not a dress?". */
export const notKindText = (kind: PieceKind): string => (kind === 'bottoms' ? 'Not bottoms?' : `Not a ${PIECE_KIND_LABEL[kind].toLowerCase()}?`);

/** The lines that name the brand of a body-chart result. */
export function bodyChartText(chart: Pick<BodyChart, 'name' | 'store'>) {
  return {
    openAt: `Open at ${chart.name}`,
    /** A page on the brand's store that isn't a product. */
    noLink: `Paste a product link from ${siteOf(chart)}.`,
    /** Why the confidence is at most fair. */
    basis: `Based on ${chart.name}’s body chart, not this piece’s own measurements.`,
    /** Why there's no "Try it on" or drawing. */
    noTryOn: `Choudo can’t draw this on you: ${chart.name}’s chart measures bodies, not this piece.`,
    /** The heading when the link has no name in it (a style code). */
    unnamed: `${chart.name} piece`,
  };
}

/** "an M", "an XS", "a US 4": the article a size label is read with. */
export const withArticle = (label: string): string => `${/^(?:[AEFHILMNORSX]|8|11|18)/i.test(label) ? 'an' : 'a'} ${label}`;

/** "women’s" / "men’s", inside a sentence. */
const whose = (sizing: BodyType): string => BODY_WORD[sizing].toLowerCase();

/**
 * What a Check card says in place of a size, when the piece comes in sizes the brand's chart doesn't have. Null when it has
 * them, or nobody has said yet. A men's piece Alo lists for women too has its own words, since its name ends in "Womens".
 */
export function bodyChartRefusal(chart: Pick<BodyChart, 'name' | 'sizing'>, sizing: BodyType | null, handle: string): { title: string; why: string } | null {
  if (sizing === null || sizing === chart.sizing) return null;
  const sizes = `${whose(sizing)} sizes`;
  const chartWords = `${whose(chart.sizing)} chart`;
  return {
    title: 'Choudo can’t size this one yet.',
    why: handle.endsWith('-womens')
      ? `${chart.name} sells it to women in ${sizes}, and Choudo only has their ${chartWords}.`
      : `It comes in ${sizes}, and Choudo only has ${chart.name}’s ${chartWords}.`,
  };
}

/**
 * "By Princess Polly’s chart, you’re a US 4"; "Bigger than their largest size (XL) by their chart."
 * For a men's body on a women's chart, "their women’s chart".
 */
export function bodyChartHeadline(chart: Pick<BodyChart, 'name' | 'sizes' | 'sizing'>, answer: BodyChartAnswer, bodyType: BodyType): string {
  const chartWords = bodyType === chart.sizing ? 'chart' : `${whose(chart.sizing)} chart`;
  if (answer.kind === 'size') return `By ${chart.name}’s ${chartWords}, you’re ${withArticle(answer.size)}`;
  const theirs = chart.sizes[chart.sizes.length - 1]?.label === answer.largest ? 'their largest size' : 'this piece’s largest size';
  return `Bigger than ${theirs} (${answer.largest}) by their ${chartWords}.`;
}

/**
 * For a shop that sells in letters and in numbers (Oh Polly), when a link doesn't say which: "You're an S, or a 4 if it's
 * sold in numbers." Without a `number` she's past the largest one.
 */
export const twoSystemsHeadline = (letters: string, number: string | null, largestNumber: string): string =>
  `You’re ${withArticle(letters)}${number === null ? `. Their number sizes stop at ${largestNumber}.` : `, or ${withArticle(number)} if it’s sold in numbers.`}`;

/** "bust" for a women's body ("chest" for a men's), "waist", "hips". */
export const measureName = (measure: BodyMeasure, bodyType: BodyType): string => (measure === 'bust' && bodyType === 'mens' ? 'chest' : measure);

const placeWords = (place: ChartPlace): string => {
  switch (place.at) {
    case 'in':
      return `in their ${place.size}`;
    case 'between':
      return `between their ${place.lower} and ${place.upper}`;
    case 'below':
      return 'below their smallest size';
    case 'above':
      return 'above their largest size';
  }
};

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Why this size, in the chart's own terms: "Your hips are in their M, your waist is in their S, so M."
 * The deciding measurement first; "both" / "all in their M" when they agree. A measurement left out
 * (an estimated waist) gets its own sentence after: "Your waist is estimated, so it isn’t used. …"
 */
export function bodyChartWhy(answer: BodyChartAnswer, bodyType: BodyType): string {
  const deciding = answer.kind === 'size' ? answer.deciding : undefined;
  const used = answer.places.filter((p) => !p.unused);
  const ordered = [...used].sort((a, b) => Number(b.measure === deciding) - Number(a.measure === deciding));
  const verb = (m: BodyMeasure) => (m === 'hips' ? 'are' : 'is');
  const groups = new Map<string, MeasurePlace[]>();
  for (const p of ordered) groups.set(placeWords(p.place), [...(groups.get(placeWords(p.place)) ?? []), p]);

  const parts = [...groups].map(([words, ps]) =>
    ps.length > 1
      ? `your ${listWords(ps.map((p) => measureName(p.measure, bodyType)), 'and')} are ${ps.length === 2 ? 'both' : 'all'} ${words}`
      : `your ${measureName(ps[0]!.measure, bodyType)} ${verb(ps[0]!.measure)} ${words}`,
  );
  const between = used.some((p) => p.place.at === 'between');
  const so = answer.kind === 'size' && !answer.loose && (groups.size > 1 || between) ? `, so ${answer.size}` : '';
  const leftOut = answer.places
    .filter((p) => p.unused)
    .map((p) => {
      const name = measureName(p.measure, bodyType);
      return ` Your ${name} is estimated, so it isn’t used. Add your ${name} to count it.`;
    });
  return `${capitalise(parts.join(', '))}${so}.${leftOut.join('')}`;
}

/** The size a measurement's place counts toward on the sizes row (none above the chart). */
export const countsToward = (place: ChartPlace): string | null =>
  place.at === 'in' ? place.size : place.at === 'between' ? place.upper : place.at === 'below' ? place.smallest : null;

/** The marks under one size on the sizes row: "bust", "hips"; "waist (not used)" for one left out. */
export function bodyChartMarks(answer: BodyChartAnswer, size: string, bodyType: BodyType): string[] {
  return answer.places
    .filter((p) => countsToward(p.place) === size)
    .map((p) => `${measureName(p.measure, bodyType)}${p.unused ? ' (not used)' : ''}`);
}

/** Under the answer when the size is the smallest the piece comes in but the body needs smaller. */
export function bodyChartLoose(chart: Pick<BodyChart, 'sizes'>, answer: BodyChartAnswer): string | null {
  if (answer.kind !== 'size' || !answer.loose) return null;
  const smallest = chart.sizes[0]?.label === answer.size ? 'their smallest size' : 'the smallest size this piece comes in';
  return `${answer.size} is ${smallest}, so it may be loose.`;
}

/** Under a too-big answer when another of the brand's ranges has the size: "Their Curve range goes up to US 20." */
export function bodyChartOtherRange(answer: BodyChartAnswer): string | null {
  return answer.kind === 'too-big' && answer.otherRange ? `Their ${answer.otherRange.name} range goes up to ${answer.otherRange.largest}.` : null;
}

/** In place of a size for a kind we can't size yet. */
export const needText = (need: Need): string => (need === 'bust' ? 'Add your bust' : 'Add your waist or hips');

/** Why a men's body gets only a rough guess on a women's chart. */
function otherChartTrust(chart: Pick<BodyChart, 'sizing'>, answer: BodyChartAnswer, { bodyType, parts }: ShopBody): Trust {
  const caveat = `: this is a ${whose(chart.sizing)} chart, and`;
  const estimated = answer.places.filter((p) => !p.unused && parts[p.measure]?.source === 'height').map((p) => p.measure);
  if (estimated.length === 0) return roughTrust(`${caveat} you’re sized in ${whose(bodyType)} clothes.`);
  const verb = estimated.length > 1 || estimated[0] === 'hips' ? 'are' : 'is';
  return roughTrust(`${caveat} your ${listWords(estimated.map((m) => measureName(m, bodyType)), 'and')} ${verb} estimated from height and weight.`);
}

/**
 * How far to trust a body-chart answer: what it rests on (sizeTrust.ts), at most fair, with `basis`
 * saying whose chart it is. "Add your measurement" shows when one would make it surer: when it's a
 * rough guess for want of one, or an estimated measurement was left out. Never on her own size there.
 */
export function bodyChartTrust(
  chart: Pick<BodyChart, 'name' | 'store' | 'sizing'>,
  kind: PieceKind,
  answer: BodyChartAnswer,
  body: ShopBody,
): Trust & { basis: string; action: string | null } {
  const { basis } = bodyChartText(chart);
  if (answer.kind === 'size' && answer.own) return { ...ownSizeTrust(answer.own), basis, action: null };
  const trust = sizeTrust(kind, body, 'elsewhere');
  const action = trust.level === 'rough' || answer.places.some((p) => p.unused) ? 'Add your measurement' : null;
  return { ...(body.bodyType === chart.sizing ? trust : otherChartTrust(chart, answer, body)), basis, action };
}
