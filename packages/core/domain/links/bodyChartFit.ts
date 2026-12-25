/**
 * Body-chart mode: a size from a brand's body chart (bodyCharts.ts) and the body's own bust / waist /
 * hips, for a pasted link (parse.ts parseBodyChartLink). No garment measurements, so no fit engine:
 * each measurement finds its size on the chart and the largest one wins, except an estimated waist
 * (see bodyChartAnswer). Pure.
 */

import type { BodyType } from '../body';
import type { WornFit } from '../sizes';
import { chartSizesCm, soldSizes, type BodyChart, type BodyMeasure } from './bodyCharts';
import { titleCase } from './names';
import type { BodyChartLink } from './parse';

export type PieceKind = 'top' | 'dress' | 'bottoms';
export const PIECE_KINDS: readonly PieceKind[] = ['top', 'dress', 'bottoms'];

/** Which body measurements decide each kind of piece. */
export const MEASURES_FOR: Record<PieceKind, readonly BodyMeasure[]> = {
  top: ['bust'],
  dress: ['bust', 'waist', 'hips'],
  bottoms: ['waist', 'hips'],
};

/** Words that name a piece, by kind; a word also counts with -s / -es ("dresses", "jeans"). */
const KIND_WORDS: Record<PieceKind, readonly string[]> = {
  dress: ['dress', 'romper', 'playsuit'],
  bottoms: ['skirt', 'short', 'pant', 'jean', 'trouser', 'legging', 'skort', 'jort', 'sweatpant'],
  top: ['top', 'tee', 'tank', 'cami', 'shirt', 'blouse', 'bodysuit', 'sweater', 'knit', 'cardigan', 'hoodie', 'jacket', 'corset', 'sweatshirt'],
};
/** Lengths that mean a dress when no other word names the piece ("lucia-mini-black"). */
const DRESS_LENGTHS = ['mini', 'midi', 'maxi'];

const singular = (word: string) => word.replace(/(?:es|s)$/, '');
const isWord = (word: string, w: string) => word === w || singular(word) === w || word === `${w}s` || word === `${w}es`;
const kindOfWord = (word: string): PieceKind | undefined => PIECE_KINDS.find((k) => KIND_WORDS[k].some((w) => isWord(word, w)));

/** The kind a run of words names: the last word that names one ("shirt-dress" is a dress, "short-sleeve-top" a top). */
function kindOfWords(text: string): PieceKind | null {
  const words = text.split(/[-_:\s]+/);
  for (let i = words.length - 1; i >= 0; i--) {
    const kind = kindOfWord(words[i]!);
    if (kind) return kind;
  }
  return words.some((w) => DRESS_LENGTHS.includes(w)) ? 'dress' : null;
}

/** What kind of piece a link is, from its handle's words, else its collection's; null when neither says (ask). */
export function pieceKindOf(link: Pick<BodyChartLink, 'handle' | 'collection'>): PieceKind | null {
  return kindOfWords(link.handle) ?? (link.collection ? kindOfWords(link.collection) : null);
}

/** "mens" or "womens" as a word of its own; null for neither, or both. */
function sizingOfWords(text: string): BodyType | null {
  const words = text.split(/[-_:\s]+/);
  const mens = words.some((w) => isWord(w, 'men'));
  const womens = words.some((w) => isWord(w, 'women'));
  return mens === womens ? null : mens ? 'mens' : 'womens';
}

/**
 * Whose sizes a link's piece comes in; null when the link doesn't say (ask). Alo sells both: its handles start with a
 * style code, m1204r- for men's, w2791r- for women's, u4061p- for unisex. An m- handle ending "-womens" is the men's
 * piece listed again for women, still in men's sizes. The other brands sell women's pieces (White Fox tags a few men's,
 * but nothing in their links says so).
 */
export function pieceSizingOf({ chart, handle, collection = '' }: Pick<BodyChartLink, 'chart' | 'handle' | 'collection'>): BodyType | null {
  const word = sizingOfWords(handle);
  if (chart !== 'alo') return word ?? sizingOfWords(collection) ?? 'womens';
  if (/^m\d/.test(handle)) return 'mens';
  return word ?? (/^w\d/.test(handle) ? 'womens' : sizingOfWords(collection));
}

/** The words that name a type of piece within its kind ("Similar for less" compares only the same type). */
const TYPE_WORDS: Record<PieceKind, Readonly<Record<string, readonly string[]>>> = {
  dress: { mini: ['mini'], midi: ['midi'], maxi: ['maxi'], romper: ['romper', 'playsuit'] },
  top: {
    knit: ['sweater', 'knit', 'cardigan', 'pullover'],
    sweatshirt: ['sweatshirt', 'hoodie'],
    jacket: ['jacket', 'coat', 'blazer', 'bomber'],
    tank: ['tank', 'cami', 'halter', 'tube', 'bandeau'],
    shirt: ['shirt', 'blouse'],
    tee: ['tee'],
    corset: ['corset', 'bustier'],
    bodysuit: ['bodysuit'],
  },
  bottoms: {
    jeans: ['jean'],
    pants: ['pant', 'trouser', 'sweatpant', 'jogger'],
    leggings: ['legging'],
    skirt: ['skirt', 'skort'],
    shorts: ['short', 'jort'],
  },
};

/** What a piece is within its kind ("mini", "knit", "jeans"): the last such word of its name, else of its handle, else just its kind. */
export function pieceType(piece: { kind: PieceKind; title: string; handle: string }): string {
  const types = Object.entries(TYPE_WORDS[piece.kind]);
  for (const text of [piece.title, piece.handle]) {
    const words = text.toLowerCase().replace(/\bt[-\s]shirt/g, 'tee').split(/[^a-z]+/);
    for (const word of words.reverse()) {
      const type = types.find(([, names]) => names.some((w) => isWord(word, w)));
      if (type) return type[0];
    }
  }
  return piece.kind;
}

/** A style code, not words: Edikted's "s19743_burgundy". */
const STYLE_CODE = /^[a-z]{1,4}\d{3,}(?:_|$)/;
/** Alo's style code before the words: "w2791r-ribbed-delicate-lounge-tank-taupe". */
const LEADING_STYLE_CODE = /^[a-z]\d{3,}[a-z]?-/;

/** The product's name from its handle ("lucky-one-lace-mini-dress-black" → "Lucky One Lace Mini Dress Black"), or null for a style code. */
export function bodyChartName(handle: string): string | null {
  if (STYLE_CODE.test(handle)) return null;
  return titleCase(handle.replace(LEADING_STYLE_CODE, '').replace(/[-_]+/g, ' '));
}

/** Where one measurement falls on the chart. */
export type ChartPlace =
  | { at: 'in'; size: string }
  /** On a shared boundary or in a gap between two sizes: counts as the larger. */
  | { at: 'between'; lower: string; upper: string }
  | { at: 'below'; smallest: string }
  | { at: 'above'; largest: string };

export interface MeasurePlace {
  measure: BodyMeasure;
  cm: number;
  place: ChartPlace;
  /** Shown, but left out of the answer: a waist nobody measured. */
  unused?: true;
}

/** A measurement with the index of the size it counts toward: -1 below the chart, the size count above it. */
export type PlacedMeasure = MeasurePlace & { index: number };

export type BodyChartAnswer =
  | {
      kind: 'size';
      /** The size to buy: one this piece is sold in. */
      size: string;
      /** The measurement that needs the largest size (the first such one). */
      deciding: BodyMeasure;
      places: MeasurePlace[];
      /** Every measurement needs a smaller size than the piece comes in: the smallest one may be loose. */
      loose: boolean;
      /** The size she told us she wears there, when that decided (chartAnswer in domain/sizes). */
      own?: { size: string; fit: WornFit };
    }
  | {
      kind: 'too-big';
      /** The largest size this piece is sold in. */
      largest: string;
      places: MeasurePlace[];
      /** Another of the brand's ranges that has the size needed ("Curve"), and its largest size. */
      otherRange?: { name: string; largest: string };
    };

/** How close (cm) to a size's edge still counts as on it: typed inches convert to cm with more decimals than the chart. */
const EDGE_TOLERANCE_CM = 0.1;

/**
 * Each size's [min, max] for one measurement. A point (a chart printing one number per size) becomes a
 * range halfway to its neighbours; the smallest and largest reach as far out as they reach in.
 */
export function measureRanges(chart: Pick<BodyChart, 'sizes' | 'unit'>, measure: BodyMeasure): (readonly [number, number])[] {
  const raw = chartSizesCm(chart).map((s) => s.cm[measure]);
  return raw.map(([lo, hi], i) => {
    if (lo !== hi || raw.length < 2) return [lo, hi];
    const prev = raw[i - 1];
    const next = raw[i + 1];
    const down = prev ? (prev[1] + lo) / 2 : lo - (next![0] - lo) / 2;
    const up = next ? (hi + next[0]) / 2 : hi + (hi - prev![1]) / 2;
    return [down, up];
  });
}

/** Where a measurement falls on the chart. */
export function placeByCm(chart: Pick<BodyChart, 'sizes' | 'unit'>, measure: BodyMeasure, cm: number): Pick<PlacedMeasure, 'place' | 'index'> {
  const ranges = measureRanges(chart, measure);
  const labels = chart.sizes.map((s) => s.label);
  const n = ranges.length;
  if (cm < ranges[0]![0] - EDGE_TOLERANCE_CM) return { place: { at: 'below', smallest: labels[0]! }, index: -1 };
  if (cm > ranges[n - 1]![1] + EDGE_TOLERANCE_CM) return { place: { at: 'above', largest: labels[n - 1]! }, index: n };
  const inside = ranges.flatMap(([lo, hi], i) => (cm >= lo - EDGE_TOLERANCE_CM && cm <= hi + EDGE_TOLERANCE_CM ? [i] : []));
  if (inside.length === 1) return { place: { at: 'in', size: labels[inside[0]!]! }, index: inside[0]! };
  const upper = inside.length > 1 ? inside[inside.length - 1]! : ranges.findIndex(([lo]) => lo > cm);
  const lower = inside.length > 1 ? inside[0]! : upper - 1;
  return { place: { at: 'between', lower: labels[lower]!, upper: labels[upper]! }, index: upper };
}

/**
 * The size to buy by the chart: each measurement the kind needs finds its size, and the largest wins
 * (only sizes this piece is sold in; the handle picks the range). Null without a measurement to use.
 *
 * An estimated waist (in `estimated`) never decides: estimateBody's waist is at the navel, lower and
 * larger than the natural waist brand charts list, so it would push dresses and bottoms a size or two
 * up. It stays in `places`, marked `unused`. Only when nothing else is left does it still count.
 */
export function bodyChartAnswer(
  chart: Pick<BodyChart, 'sizes' | 'ranges' | 'unit'>,
  handle: string,
  kind: PieceKind,
  body: Partial<Record<BodyMeasure, number>>,
  estimated: readonly BodyMeasure[] = [],
): BodyChartAnswer | null {
  const found = MEASURES_FOR[kind].flatMap((measure) => {
    const cm = body[measure];
    return cm === undefined ? [] : [{ measure, cm, ...placeByCm(chart, measure, cm) }];
  });
  if (found.length === 0) return null;
  const leaveOut = (m: BodyMeasure) => m === 'waist' && estimated.includes('waist');
  const othersDecide = found.some((f) => !leaveOut(f.measure));
  return answerFromPlaces(chart, handle, found.map((f) => (othersDecide && leaveOut(f.measure) ? { ...f, unused: true } : f)));
}

/** The answer from where each measurement falls (at least one of them used): the largest size wins. */
export function answerFromPlaces(chart: Pick<BodyChart, 'sizes' | 'ranges'>, handle: string, placed: readonly PlacedMeasure[]): BodyChartAnswer {
  const labels = chart.sizes.map((s) => s.label);
  const places: MeasurePlace[] = placed.map(({ index: _, ...place }) => place);
  const decider = placed.filter((p) => !p.unused).reduce((best, p) => (p.index > best.index ? p : best));
  const range = soldSizes(chart, handle);
  const sold = range.sizes.map((s) => labels.indexOf(s)).filter((i) => i >= 0);
  const [first, last] = [Math.min(...sold), Math.max(...sold)];

  if (decider.index > last) {
    const needed = labels[decider.index];
    const other = needed === undefined ? undefined : chart.ranges.find((r) => r !== range && r.name && r.sizes.includes(needed));
    return {
      kind: 'too-big',
      largest: labels[last]!,
      places,
      ...(other ? { otherRange: { name: other.name!, largest: other.sizes[other.sizes.length - 1]! } } : {}),
    };
  }
  const loose = decider.index < first;
  return { kind: 'size', size: labels[loose ? first : decider.index]!, deciding: decider.measure, places, loose };
}
