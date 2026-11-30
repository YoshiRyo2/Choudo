/**
 * The local model's pure parts (Ollama runs on this laptop; dev/linkFit/localModel.ts
 * talks to it): whether the model is installed, what it's asked about a photo, and
 * how its answers are read. A wrong or garbled answer is never trusted.
 */

import type { ReadPart } from './mergeRead';
import { normaliseRead } from './readerPrompt';

export type PhotoShows = 'shirt-alone' | 'worn' | 'other';
const SHOWS: readonly PhotoShows[] = ['shirt-alone', 'worn', 'other'];

export const PHOTO_TAG_SCHEMA = {
  type: 'object',
  properties: { shows: { type: 'string', enum: [...SHOWS] } },
  required: ['shows'],
  additionalProperties: false,
} as const;

export function photoTagPrompt(): string {
  return `You look at one product photo from a clothing shop. Say what it shows, as JSON {"shows": ...}:
- "shirt-alone": the garment by itself, nobody wearing it: a flat lay, a ghost mannequin (invisible mannequin), or the garment on a hanger or a plain form, front or back.
- "worn": a person (a model) is wearing it, even if the face is cropped out.
- "other": anything else: a close-up of fabric or a detail, a label, several products, a lifestyle scene, a size chart.`;
}

/** The model's answer as a tag; anything that isn't exactly one of the three is "other". */
export function parsePhotoTag(answer: string): PhotoShows {
  try {
    const shows = (JSON.parse(answer.trim()) as { shows?: unknown }).shows;
    return SHOWS.includes(shows as PhotoShows) ? (shows as PhotoShows) : 'other';
  } catch {
    return 'other';
  }
}

/** Ollama's /api/tags lists the model ("llava" matches "llava:latest"). */
export function modelListed(tags: unknown, model: string): boolean {
  const models = (tags as { models?: unknown } | null)?.models;
  if (!Array.isArray(models)) return false;
  const want = model.includes(':') ? model : `${model}:latest`;
  return models.some((m) => {
    const name = (m as { name?: unknown; model?: unknown })?.name ?? (m as { model?: unknown })?.model;
    return name === model || name === want;
  });
}

/**
 * The model's page read (READER_SCHEMA JSON) as a read part: only what it found,
 * so it fills empty fields and never blanks one. Its values stay "text" or "image",
 * so checkSources still finds every text snippet in the page. {} when it isn't JSON.
 */
export function toReadPart(answer: string): ReadPart {
  let json: unknown;
  try {
    json = JSON.parse(answer);
  } catch {
    return {};
  }
  const { found: _found, ...read } = normaliseRead(json);
  void _found;
  const part: ReadPart = {};
  for (const [key, value] of Object.entries(read) as [keyof typeof read, unknown][]) {
    if (value === null || value === '' || (Array.isArray(value) && value.length === 0)) continue;
    (part as Record<string, unknown>)[key] = value;
  }
  return part;
}
