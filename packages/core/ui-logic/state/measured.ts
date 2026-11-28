/**
 * Test mode: a garment measured flat by hand in a fit-test session (a tester's own top),
 * turned into a seed row the catalogue's checks accept. Pure; the web app stores the list
 * (STORAGE_KEYS.measured) in this browser only. Never written to seed.json.
 *
 * Every number is entered in cm, measured flat (the form converts inches). The row is
 * tier E with `handMeasured: true`, so it grades "charted" (domain/garments/grade.ts).
 */

import { TEMPLATE_ZONES } from '../../domain/fit';
import {
  CATEGORY_SPECS,
  checkGarment,
  isGirthKey,
  normalizeGarment,
  TYPE_TEMPLATE,
  validateSeed,
  type Definitions,
  type Garment,
  type GarmentCategory,
  type GarmentSizing,
  type GarmentType,
  type MeasurementKey,
  type SeedGarment,
} from '../../domain/garments';
import type { StoredMeasured } from './stored';

/** How much a measured garment's fabric gives, as the form asks it. */
export type MeasuredStretch = 'none' | 'some' | 'high';
export const MEASURED_STRETCHES: readonly MeasuredStretch[] = ['none', 'some', 'high'];

/** What the form collects. Measurements are cm, flat for girths. */
export interface MeasuredInput {
  /** Tester code, e.g. "T01". */
  tester: string;
  /** The tester's piece number, 1, 2, … */
  piece: number;
  type: GarmentType;
  sizing: GarmentSizing;
  /** As on the tag: "M", "8", "XS". */
  size: string;
  stretch: MeasuredStretch;
  /** #rrggbb; a neutral grey when left out. */
  color?: string;
  /** Left out: "Tester's closet". */
  brand?: string;
  measurements: Partial<Record<MeasurementKey, number>>;
}

export type MeasuredField = MeasurementKey | 'size' | 'type';

export interface MeasuredProblem {
  /** The form field it's about; none for a problem with the whole garment. */
  field?: MeasuredField;
  text: string;
}

export type MeasuredResult = { ok: true; garment: SeedGarment } | { ok: false; problems: MeasuredProblem[] };

export const MEASURED_DEFAULT_COLOR = '#9a9a9a';
export const MEASURED_BRAND = 'Tester’s closet';
/** A top's sleeve this long or longer is a long sleeve. */
export const LONG_SLEEVE_MIN_CM = 45;

/** What the form calls each garment type. */
export const MEASURED_TYPE_LABEL: Record<GarmentType, string> = {
  tee: 'Tee',
  'long-sleeve-tee': 'Long-sleeve tee',
  polo: 'Polo',
  'button-up': 'Button-up shirt',
  hoodie: 'Hoodie',
  sweatshirt: 'Sweatshirt',
  sweater: 'Sweater',
  cardigan: 'Cardigan',
  jacket: 'Jacket',
  coat: 'Coat',
  dress: 'Dress',
  jeans: 'Jeans',
  chinos: 'Chinos',
  joggers: 'Joggers',
  trousers: 'Trousers',
  shorts: 'Shorts',
  skirt: 'Skirt',
  leggings: 'Leggings',
};

/** The Type select's groups, in order (a function, so the production build can drop it). */
export function measuredTypeGroups(): { label: string; category: GarmentCategory; types: GarmentType[] }[] {
  const groups = [
    ['Tops', 'top'],
    ['Outerwear', 'outer'],
    ['Dresses', 'onepiece'],
    ['Bottoms', 'bottom'],
  ] as const;
  return groups.map(([label, category]) => ({
    label,
    category,
    types: (Object.keys(MEASURED_TYPE_LABEL) as GarmentType[]).filter((t) => CATEGORY_SPECS[TYPE_TEMPLATE[t]].category === category),
  }));
}

export interface MeasuredFieldSpec {
  key: MeasurementKey;
  label: string;
  required: boolean;
  /** How to measure it, flat, in one line. */
  hint: string;
}

const LABEL: Record<MeasurementKey, string> = {
  chest: 'Chest',
  waist: 'Waist',
  hips: 'Hips',
  length: 'Length',
  sleeve: 'Sleeve',
  shoulder: 'Shoulder',
  inseam: 'Inseam',
  rise: 'Front rise',
  thigh: 'Thigh',
  knee: 'Knee',
  legOpening: 'Leg opening',
  hemBand: 'Hem band',
  hemSweep: 'Hem',
  calf: 'Calf',
};

/** How to measure each key, flat. The length and waist depend on the garment. */
function hintFor(key: MeasurementKey, category: GarmentCategory, skirt: boolean): string {
  const bottom = category === 'bottom';
  switch (key) {
    case 'chest':
      return 'Lay it flat. Armpit seam to armpit seam, straight across.';
    case 'length':
      return skirt
        ? 'From the top of the waistband straight down to the hem.'
        : 'From the highest point of the shoulder, next to the collar, straight down to the hem.';
    case 'sleeve':
      return 'From the shoulder seam to the end of the cuff, along the top of the sleeve.';
    case 'shoulder':
      return 'Shoulder seam to shoulder seam, across the back.';
    case 'waist':
      return bottom
        ? 'Lay it flat, done up. Straight across the top of the waistband, edge to edge.'
        : 'Lay it flat. Straight across at the narrowest point of the waist, side seam to side seam.';
    case 'hips':
      return 'Lay it flat. Straight across at the widest point below the waist, edge to edge.';
    case 'inseam':
      return 'From the crotch seam down the inside of the leg to the hem.';
    case 'rise':
      return 'From the crotch seam up to the top of the waistband, at the front.';
    case 'thigh':
      return 'Lay it flat. Across one leg, straight out from the crotch seam.';
    case 'knee':
      return 'Lay it flat. Across one leg, halfway between the crotch seam and the hem.';
    case 'legOpening':
      return 'Lay it flat. Straight across the hem of one leg, edge to edge.';
    case 'hemBand':
      return 'Lay it flat, not stretched. Straight across the ribbed hem band, edge to edge.';
    case 'hemSweep':
      return 'Lay it flat. Straight across the bottom hem, edge to edge.';
    case 'calf':
      return 'Lay it flat. Across one leg at the widest part of the calf.';
  }
}

/**
 * The measurements to ask for a type, in order: the template's required keys, then the
 * other keys its fit zones compare, then (tops, jackets, dresses) the shoulder, which the
 * mannequin draws.
 */
export function measuredFields(type: GarmentType): MeasuredFieldSpec[] {
  const template = TYPE_TEMPLATE[type];
  const spec = CATEGORY_SPECS[template];
  const required = spec.checks.required;
  const keys: MeasurementKey[] = [...required];
  for (const z of TEMPLATE_ZONES[template].zones) if (!keys.includes(z.garmentKey)) keys.push(z.garmentKey);
  if (spec.category !== 'bottom' && !keys.includes('shoulder')) keys.push('shoulder');
  return keys.map((key) => ({
    key,
    label: LABEL[key],
    required: required.includes(key),
    hint: hintFor(key, spec.category, template === 'skirt'),
  }));
}

/** The piece number to offer next for a tester: one more than their highest so far. */
export function nextPiece(list: readonly Pick<StoredMeasured, 'garment'>[], tester: string): number {
  const prefix = `measured-${tester.trim().toLowerCase()}-`;
  const pieces = list
    .map(idOf)
    .filter((id): id is string => id !== undefined && id.startsWith(prefix))
    .map((id) => Number(id.slice(prefix.length)))
    .filter((n) => Number.isInteger(n));
  return Math.max(0, ...pieces) + 1;
}

/** The id a tester's piece gets: "measured-t01-2". */
export const measuredId = (tester: string, piece: number) => `measured-${tester.trim()}-${piece}`.toLowerCase();

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const TESTER = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const HEX = /^#[0-9a-f]{6}$/i;
const round1 = (v: number) => Math.round(v * 10) / 10;
const num = (v: number) => String(round1(v));

/**
 * A seed row for one hand-measured size, or every problem with the input in plain
 * words (attached to its field where there is one). Checked like any catalogue row:
 * nothing with a problem is ever returned as a garment.
 */
export function measuredGarment(input: MeasuredInput, capturedOn: string): MeasuredResult {
  const problems: MeasuredProblem[] = [];
  const tester = input.tester.trim();
  const size = input.size.trim();
  if (!(input.type in TYPE_TEMPLATE)) return { ok: false, problems: [{ field: 'type', text: 'Choose a type.' }] };
  const template = TYPE_TEMPLATE[input.type];
  const spec = CATEGORY_SPECS[template];
  const fields = measuredFields(input.type);

  if (!TESTER.test(tester)) problems.push({ text: 'Enter the tester as letters and numbers, like T01.' });
  if (!Number.isInteger(input.piece) || input.piece < 1) problems.push({ text: 'Enter the piece as a whole number, 1 or more.' });
  if (size === '') problems.push({ field: 'size', text: 'Enter the size on the tag, like M or 8.' });
  const color = input.color?.trim() || MEASURED_DEFAULT_COLOR;
  if (!HEX.test(color)) problems.push({ text: 'Enter the colour as a hex code, like #1f3a5f.' });

  const measurements: Partial<Record<MeasurementKey, number>> = {};
  for (const f of fields) {
    const v = input.measurements[f.key];
    if (v === undefined) {
      if (f.required) problems.push({ field: f.key, text: `Enter the ${f.label.toLowerCase()}.` });
    } else if (!Number.isFinite(v) || v <= 0) {
      problems.push({ field: f.key, text: `Enter the ${f.label.toLowerCase()} as a number above 0.` });
    } else {
      measurements[f.key] = round1(v);
    }
  }

  const hasSleeves = spec.sleeve === 'required';
  const sleeveCm = measurements.sleeve;
  if (input.type === 'long-sleeve-tee' && sleeveCm !== undefined && sleeveCm < LONG_SLEEVE_MIN_CM) {
    problems.push({ field: 'sleeve', text: `A long-sleeve tee’s sleeve is usually ${LONG_SLEEVE_MIN_CM} cm or more. Check the sleeve.` });
  }
  if (problems.length > 0) return { ok: false, problems };

  const definitions: Definitions = {};
  if (spec.lengthDefinition === 'required') definitions.length = template === 'skirt' ? 'waist' : 'hps';
  if (hasSleeves) definitions.sleeve = 'shoulder_to_cuff';
  // The hints measure the thigh at the crotch and the rise at the front.
  if (measurements.thigh !== undefined) definitions.thigh = 'at_crotch';
  if (measurements.rise !== undefined) definitions.rise = 'front';

  const typeLabel = MEASURED_TYPE_LABEL[input.type];
  const garment: SeedGarment = {
    id: measuredId(tester, input.piece),
    brand: input.brand?.trim() || MEASURED_BRAND,
    name: `${tester} · piece ${input.piece} · ${typeLabel}`,
    category: spec.category,
    type: input.type,
    sizing: input.sizing,
    color: color.toLowerCase(),
    ...(hasSleeves
      ? { sleeve: input.type === 'long-sleeve-tee' || (sleeveCm !== undefined && sleeveCm >= LONG_SLEEVE_MIN_CM) ? 'long' : 'short' }
      : {}),
    stretch: input.stretch,
    fitIntent: 'regular',
    source: { placeholder: false, tier: 'E', handMeasured: true, capturedOn, notes: 'Measured flat by hand in a fit-test session.' },
    chart: { unit: 'cm', girth: 'flat', ...(Object.keys(definitions).length > 0 ? { definitions } : {}) },
    sizes: [{ label: size, measurements }],
  };

  const checked = checkProblems(garment, typeLabel.toLowerCase(), fields);
  return checked.length > 0 ? { ok: false, problems: checked } : { ok: true, garment };
}

/**
 * The catalogue's checks on the row, as form problems. Errors always count. So do the
 * warnings a hand-entered number most likely means a slip (a value outside what this kind
 * of garment measures, two measurements that can't both be right, a flat width that looks
 * like the whole way round). Warnings that compare with a typical size label (a tester's
 * tee can be cut big) don't.
 */
function checkProblems(g: SeedGarment, noun: string, fields: readonly MeasuredFieldSpec[]): MeasuredProblem[] {
  const check = checkGarment(g);
  const messages = [
    ...validateSeed([g]).map((m) => m.replace(/^garment "[^"]*": /, '')),
    ...check.warnings.filter((w) => w.check === 'range' || w.check === 'relation' || w.check === 'girth-method').map((w) => w.message),
  ];
  const label = (k: string) => fields.find((f) => f.key === k)?.label.toLowerCase() ?? k;
  const known = (k: string): k is MeasurementKey => fields.some((f) => f.key === k);
  const out: MeasuredProblem[] = [];
  for (const m of new Set(messages)) {
    const range = /^(\w+) in .+ is ([\d.]+) cm, outside ([\d.]+)–([\d.]+) cm$/.exec(m);
    const method = /^(\w+) is marked (flat|circumference), but/.exec(m);
    const relation = /^(\w+) in .+? \(.+?\) is (wider than|more than [\d.]+ ×) its (\w+) \(.+?\)$/.exec(m);
    const missing = /^size .+: missing (\w+)$/.exec(m);
    if (range && known(range[1]!)) {
      const key = range[1]!;
      const flat = isGirthKey(key) ? 2 : 1;
      const [v, lo, hi] = [Number(range[2]) / flat, Number(range[3]) / flat, Number(range[4]) / flat];
      const how = flat === 2 ? ' flat' : '';
      out.push({ field: key, text: `A ${num(v)} cm ${label(key)} is outside what a ${noun} usually measures (${num(lo)}–${num(hi)} cm${how}). Check the ${label(key)}.` });
    } else if (method && known(method[1]!)) {
      out.push({ field: method[1]!, text: `That looks like the whole way round. Lay it flat and measure straight across, edge to edge.` });
    } else if (relation && known(relation[1]!) && known(relation[3]!)) {
      out.push({ field: relation[1]!, text: `The ${label(relation[1]!)} can’t be ${relation[2] === 'wider than' ? 'wider than' : 'that much bigger than'} the ${label(relation[3]!)}. Check both.` });
    } else if (missing && known(missing[1]!)) {
      out.push({ field: missing[1]!, text: `Enter the ${label(missing[1]!)}.` });
    } else {
      out.push({ text: `Choudo can’t use this garment yet: ${m}.` });
    }
  }
  return out;
}

/** A stored entry's garment id, or undefined for a damaged entry (the stored list is checked per entry). */
const idOf = (e: unknown): string | undefined => {
  const g = isRecord(e) ? e.garment : undefined;
  return isRecord(g) && typeof g.id === 'string' ? g.id : undefined;
};

/** The new entry first, replacing an older copy of the same garment (by id); damaged entries are dropped. */
export function addMeasured(list: readonly StoredMeasured[], entry: StoredMeasured): StoredMeasured[] {
  return [entry, ...list.filter((e) => idOf(e) !== undefined && idOf(e) !== entry.garment.id)];
}

export const removeMeasured = (list: readonly StoredMeasured[], garmentId: string): StoredMeasured[] =>
  list.filter((e) => idOf(e) !== undefined && idOf(e) !== garmentId);

/** A stored measured garment, checked and ready for the fit engine. */
export interface ReadyMeasured {
  garment: Garment;
  seed: SeedGarment;
  tester: string;
  savedAt: string;
}

/**
 * The stored list, each garment through validateSeed + normalizeGarment like a seed row.
 * A bad entry (damaged, an older shape, or failing the checks) is skipped, never a crash;
 * so is a second copy of the same id.
 */
export function readyMeasured(list: readonly unknown[]): ReadyMeasured[] {
  const out: ReadyMeasured[] = [];
  const seen = new Set<string>();
  for (const e of list) {
    if (!isRecord(e) || typeof e.tester !== 'string' || typeof e.savedAt !== 'string' || !isRecord(e.garment)) continue;
    const seed = e.garment as unknown as SeedGarment;
    if (typeof seed.id !== 'string' || seen.has(seed.id) || seed.source?.handMeasured !== true) continue;
    try {
      if (validateSeed([seed]).length > 0) continue;
      out.push({ garment: normalizeGarment(seed), seed, tester: e.tester, savedAt: e.savedAt });
      seen.add(seed.id);
    } catch {
      // A row from a damaged shape: skip it.
    }
  }
  return out;
}

/** The download: the seed rows exactly as seed.json would hold them, oldest first. */
export function measuredJson(list: readonly ReadyMeasured[]): string {
  const rows = [...list].sort((a, b) => a.savedAt.localeCompare(b.savedAt)).map((m) => m.seed);
  return `${JSON.stringify(rows, null, 2)}\n`;
}

/** "choudo-measured-garments-2026-12-01.json", dated like the fit-test CSV. */
export function measuredFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `choudo-measured-garments-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

/** "Delete T01 · piece 2?" */
export const deleteMeasuredText = (g: Pick<Garment, 'name'>) => `Delete ${g.name.split(' · ').slice(0, 2).join(' · ')}?`;
