/**
 * What the link-fit page may send its dev server (dev/linkFitServer.ts): links,
 * photo URLs and a run-log entry, nothing else. The body (height, weight, chest…)
 * never leaves the laptop, so any other key is refused, by name.
 */

import { RUN_ENTRY_KEYS, RUN_RESULTS, type RunEntry } from './replies';
import { READ_BY } from './types';

/**
 * Only this laptop may use the link-fit routes: the dev server listens on the LAN
 * (server.host, for phones), and these routes drive Chromium and the local model.
 */
export function isLoopback(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

export type Route = 'read' | 'photo' | 'model-photo' | 'log' | 'answer-key' | 'tags';

export const ALLOWED_KEYS: Record<Route, readonly string[]> = {
  read: ['url'],
  photo: ['url', 'photoUrl'],
  'model-photo': ['url', 'photoUrl'],
  log: ['entry'],
  'answer-key': ['url'],
  tags: ['url'],
};

/**
 * What's added to the link to name a cut-out's folder (cache.ts's cacheDir): the
 * photo itself for a whole-photo cut-out (as before), and a key of its own for the
 * top cut out of a model photo (versioned), so the two are never mixed up.
 */
export function cutCacheExtra(route: 'photo' | 'model-photo', photoUrl: string): string {
  return route === 'photo' ? photoUrl : `model-v${MODEL_CUT_VERSION}:${photoUrl}`;
}

/** Bump when modelPhotoMask.ts's rules change, so no photo keeps an old verdict or cut-out. */
const MODEL_CUT_VERSION = 2;

/** Keys whose value must be an https link. */
const LINK_KEYS = new Set(['url', 'photoUrl']);

function isHttps(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const isString = (v: unknown) => typeof v === 'string';
const oneOf = (choices: readonly unknown[]) => (v: unknown) => choices.includes(v);

/** What each run-log field must hold, so runs.jsonl only ever has whole rows the run log can draw. */
const RUN_ENTRY_CHECKS: Record<keyof RunEntry, (v: unknown) => boolean> = {
  at: isString,
  url: isString,
  brand: isString,
  found: oneOf(['product', 'not-a-product', 'blocked', 'error']),
  shape: oneOf(['real', 'estimated', 'none']),
  photo: oneOf(['shirt-alone', 'colour-unconfirmed', 'forced', 'from-model', 'none']),
  blocked: (v) => typeof v === 'boolean',
  result: oneOf([...RUN_RESULTS, 'auto']),
  note: isString,
  answerKeyMismatches: (v) => v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0),
  readBy: (v) => v === null || oneOf(READ_BY)(v),
  filledPct: (v) => v === undefined || v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100),
};

export function checkRequest(
  route: Route,
  body: unknown,
): { ok: true; body: Record<string, unknown> } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false, error: 'Expected a JSON object' };
  const record = body as Record<string, unknown>;
  const allowed = ALLOWED_KEYS[route];
  const extra = Object.keys(record).filter((k) => !allowed.includes(k));
  if (extra.length) return { ok: false, error: `Not sent to the server: ${extra.join(', ')}` };
  for (const key of allowed) {
    if (!(key in record)) return { ok: false, error: `Missing ${key}` };
    if (LINK_KEYS.has(key) && !isHttps(record[key])) return { ok: false, error: `${key} must be an https link` };
  }
  if (route === 'log' && (typeof record.entry !== 'object' || record.entry === null || Array.isArray(record.entry))) {
    return { ok: false, error: 'entry must be an object' };
  }
  if (route === 'log') {
    const extraInEntry = Object.keys(record.entry as object).filter((k) => !(RUN_ENTRY_KEYS as readonly string[]).includes(k));
    if (extraInEntry.length) return { ok: false, error: `Not a run-log field: ${extraInEntry.join(', ')}` };
    const wrong = RUN_ENTRY_KEYS.filter((k) => !RUN_ENTRY_CHECKS[k]((record.entry as Record<string, unknown>)[k]));
    if (wrong.length) return { ok: false, error: `Missing or wrong run-log field: ${wrong.join(', ')}` };
  }
  return { ok: true, body: record };
}
