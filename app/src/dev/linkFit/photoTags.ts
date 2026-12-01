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

/** A photo's short side under this is an icon or a swatch, never a product photo worth asking about. */
export const MIN_TAG_SIDE_PX = 400;

/** Whether a picture is worth asking the model about: never an SVG (icons, stars, flags) or anything small. */
export function worthTagging(meta: { format?: string; width?: number; height?: number }): boolean {
  if (meta.format === 'svg' || !meta.width || !meta.height) return false;
  return Math.min(meta.width, meta.height) >= MIN_TAG_SIDE_PX;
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

/**
 * Ollama's context: its default (4,096 tokens) refuses a page read, four screenshots
 * and up to 20,000 characters of text (about 14,000 tokens). 32,768 leaves room for
 * the answer and costs a 7B model about 2 GB more memory.
 */
export const LOCAL_CONTEXT_TOKENS = 32_768;

/**
 * One /api/chat request: a fixed answer shape (format), no randomness, the context
 * above, at most maxTokens of answer. Streamed: Node's fetch gives up on a server
 * that sends no headers for 5 minutes, and an unstreamed answer sends none until it's done.
 */
export function chatRequest(model: string, system: string, text: string, imagesBase64: string[], format: object, maxTokens: number) {
  return {
    model,
    stream: true,
    format,
    options: { temperature: 0, num_ctx: LOCAL_CONTEXT_TOKENS, num_predict: maxTokens },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: text, images: imagesBase64 },
    ],
  };
}

/** A streamed /api/chat reply (one JSON object a line) as its answer; cutOff when it stopped at the length cap. */
export function collectChat(ndjson: string): { content: string; cutOff: boolean } {
  let content = '';
  let cutOff = false;
  for (const line of ndjson.split('\n')) {
    if (!line.trim()) continue;
    const chunk = JSON.parse(line) as { message?: { content?: unknown }; error?: unknown; done?: boolean; done_reason?: unknown };
    if (typeof chunk.error === 'string') throw new Error(`The local model: ${chunk.error}`);
    if (typeof chunk.message?.content === 'string') content += chunk.message.content;
    if (chunk.done && chunk.done_reason === 'length') cutOff = true;
  }
  return { content, cutOff };
}

/**
 * A streamed reply's answer, or an error when it was cut off at the length cap: an
 * unfinished answer is unfinished JSON, which would read as an empty (yet "used")
 * read and be saved, so it fails instead and the read is marked 'failed'.
 */
export function finishedAnswer(ndjson: string): string {
  const { content, cutOff } = collectChat(ndjson);
  if (cutOff) throw new Error('The local model ran out of room: its answer was cut off');
  return content;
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
