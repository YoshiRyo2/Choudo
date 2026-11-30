/** What the link-fit dev server answers, and what a run-log line holds (never body numbers). */

import type { SeedGarment } from '@choudo/core/domain/garments/types';
import type { Landmarks } from '../landmarks/suggest';
import type { RawRead } from './recheck';
import type { TableSkip } from './tableChart';
import type { CheckedRead } from './types';

export type ReadReply =
  | { ok: true; read: CheckedRead; photos: string[]; skipped: TableSkip[]; localModel: RawRead['localModel'] }
  | { ok: false; reason: 'blocked' | 'not-a-product' | 'error'; message: string };

export type PhotoReply =
  | { ok: true; src: string; w: number; h: number; landmarks: Landmarks | null }
  | { ok: false; reason: 'error'; message: string };

export type AnswerKeyReply = { ok: true; garment: SeedGarment | null } | { ok: false; reason: 'error'; message: string };

export const RUN_RESULTS = ['looked right', 'points off', 'cut-out off', 'shape off', 'other'] as const;
export type RunResult = (typeof RUN_RESULTS)[number];

/** One line of runs.jsonl. */
export interface RunEntry {
  at: string;
  url: string;
  brand: string;
  found: 'product' | 'not-a-product' | 'blocked' | 'error';
  shape: 'real' | 'estimated' | 'none';
  photo: 'shirt-alone' | 'none';
  blocked: boolean;
  result: RunResult | 'auto';
  note: string;
  /** Rows where Choudo's own reader disagreed (Uniqlo / Zara), or null when there was no answer key. */
  answerKeyMismatches: number | null;
}
export const RUN_ENTRY_KEYS: readonly (keyof RunEntry)[] = [
  'at',
  'url',
  'brand',
  'found',
  'shape',
  'photo',
  'blocked',
  'result',
  'note',
  'answerKeyMismatches',
];

export type RunLogReply = { ok: true; runs: RunEntry[] } | { ok: false; reason: 'error'; message: string };
