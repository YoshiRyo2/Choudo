/** What the link-fit dev server answers, and what a run-log line holds (never body numbers). */

import type { SeedGarment } from '@choudo/core/domain/garments/types';
import type { Landmarks } from '../landmarks/suggest';
import type { PhotoShows } from './photoTags';
import type { SizeGuideTry } from './readLinkOrder';
import type { RawRead } from './recheck';
import type { TableSkip } from './tableChart';
import type { CheckedRead, ReadBy } from './types';

export type ReadReply =
  | {
      ok: true;
      read: CheckedRead;
      photos: string[];
      skipped: TableSkip[];
      /** The controls clicked looking for the size guide (absent on reads saved before 1 Dec). */
      sizeGuideTried?: SizeGuideTry[];
      localModel: RawRead['localModel'];
      localModelError?: string;
    }
  | { ok: false; reason: 'blocked' | 'not-a-product' | 'error'; message: string };

/**
 * Photo tags, after the read: every tag kept for the link so far, how many photos are
 * still to tag, and whether the local model was up for this call.
 */
export type TagsReply =
  | { ok: true; tags: Record<string, PhotoShows>; pending: number; localModel: 'used' | 'off' }
  | { ok: false; reason: 'error'; message: string };

export type PhotoReply =
  | { ok: true; src: string; w: number; h: number; landmarks: Landmarks | null }
  | { ok: false; reason: 'error'; message: string };

/**
 * The top cut out of a model (worn) photo, with how much of it was filled in (%),
 * or why not: too much of it hidden (pct), no top in the photo, or an error.
 */
export type ModelPhotoReply =
  | { ok: true; src: string; w: number; h: number; landmarks: Landmarks | null; filledPct: number }
  | { ok: false; reason: 'refused' | 'no-top' | 'error'; message: string; pct?: number };

/**
 * The answer key: Choudo's own Uniqlo / Zara reader (garment, null for other shops)
 * and what the generic code reader (tables, JSON-LD; no brand reader) made of the same
 * page (codeRead, null when it found no product), with the tables it skipped.
 */
export type AnswerKeyReply =
  | { ok: true; garment: SeedGarment | null; codeRead: CheckedRead | null; skipped: TableSkip[] }
  | { ok: false; reason: 'error'; message: string };

export const RUN_RESULTS = ['looked right', 'points off', 'cut-out off', 'shape off', 'other'] as const;
export type RunResult = (typeof RUN_RESULTS)[number];

/** One line of runs.jsonl. */
export interface RunEntry {
  at: string;
  url: string;
  brand: string;
  found: 'product' | 'not-a-product' | 'blocked' | 'error';
  shape: 'real' | 'estimated' | 'none';
  /**
   * forced: a photo that isn't the shirt by itself, warped because Ryo said "Warp it anyway".
   * colour-unconfirmed: a shirt-alone photo that names no colour, chosen by Ryo.
   * from-model: the top cut out of a worn photo ("Cut the top out of this photo").
   */
  photo: 'shirt-alone' | 'colour-unconfirmed' | 'forced' | 'from-model' | 'none';
  blocked: boolean;
  result: RunResult | 'auto';
  note: string;
  /** Rows where Choudo's own reader disagreed (Uniqlo / Zara), or null when there was no answer key. */
  answerKeyMismatches: number | null;
  /** Who read the page; null when nothing was read. Lines from before the free reader have none. */
  readBy: ReadBy | null;
  /** How much of a model photo's top was filled in (%); null otherwise. Lines from before 1 Dec have none. */
  filledPct?: number | null;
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
  'readBy',
  'filledPct',
];

export type RunLogReply = { ok: true; runs: RunEntry[] } | { ok: false; reason: 'error'; message: string };
