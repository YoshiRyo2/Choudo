/**
 * The optional local model: Ollama on this laptop (127.0.0.1:11434), free, nothing
 * leaves the laptop. It gets only page screenshots, page text and product photos,
 * never the body. Used only when code can't read a page (no chart or no name), and
 * to tag product photos code left untagged. Loaded by the dev server's handlers.
 */

import { chatRequest, collectChat, modelListed, parsePhotoTag, PHOTO_TAG_SCHEMA, photoTagPrompt, toReadPart, worthTagging, type PhotoShows } from '../../src/dev/linkFit/photoTags';
import type { ReadPart } from '../../src/dev/linkFit/mergeRead';
import { LOCAL_READER_SCHEMA, localReaderInstructions } from '../../src/dev/linkFit/readerPrompt';
import type { PageCapture } from './openPage';

export const OLLAMA = 'http://127.0.0.1:11434';
const MAX_TEXT = 20_000;
const MAX_IMAGES = 4;
export const MAX_TAGGED_PHOTOS = 12;
/** A page read's answer: a 20-size chart of three measurements is about 3,000 tokens. */
const READ_MAX_TOKENS = 4096;
/** A 7B model on an M2 writes about 15 tokens a second: 4,096 is under 5 minutes, plus reading the screenshots. */
const READ_TIMEOUT_MS = 8 * 60_000;
const TAG_MAX_TOKENS = 32;
const TAG_TIMEOUT_MS = 90_000;

/** True only when Ollama answers within a second and has the model. */
export async function ollamaUp(model: string): Promise<boolean> {
  try {
    const res = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(1000) });
    return res.ok && modelListed(await res.json(), model);
  } catch {
    return false;
  }
}

async function chat(model: string, system: string, text: string, images: Buffer[], format: object, maxTokens: number, timeout: number): Promise<string> {
  const res = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify(chatRequest(model, system, text, images.map((b) => b.toString('base64')), format, maxTokens)),
  });
  if (!res.ok) throw new Error(`The local model answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  // A cut-off answer is unfinished JSON, which reads as nothing.
  return collectChat(await res.text()).content;
}

const cut = (text: string) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n[page text cut at ${MAX_TEXT} characters]` : text);

/** The local model's read of a page code couldn't read: the size guide's screenshots first (charts drawn as images), then the page's. */
export async function localRead(capture: PageCapture, model: string): Promise<ReadPart> {
  const images = [...(capture.sizeGuide?.screenshots ?? []), ...capture.screenshots].slice(0, MAX_IMAGES);
  const text = [
    `Page URL: ${capture.finalUrl}`,
    `Title: ${capture.title}`,
    `Image URLs on the page:\n${capture.imageUrls.join('\n') || '(none found)'}`,
    `Page text:\n${cut(capture.text)}`,
    capture.sizeGuide ? `Size guide text:\n${cut(capture.sizeGuide.text)}` : 'No size guide opened.',
    'The screenshots are the size guide (if one opened), then the page top to bottom.',
  ].join('\n\n');
  return toReadPart(await chat(model, localReaderInstructions(), text, images, LOCAL_READER_SCHEMA, READ_MAX_TOKENS, READ_TIMEOUT_MS));
}

/** One photo, shrunk to at most 768 px and made a PNG (any format the shop serves); null for an icon (worthTagging). */
async function photoPng(url: string): Promise<Buffer | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  const { default: sharp } = await import('sharp');
  const image = sharp(Buffer.from(await res.arrayBuffer()));
  if (!worthTagging(await image.metadata())) return null;
  return image.resize(768, 768, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
}

/** Up to MAX_TAGGED_PHOTOS photos tagged, one chat each; a photo that fails to load or read is "other". */
export async function tagPhotos(urls: string[], model: string): Promise<Record<string, PhotoShows>> {
  const tags: Record<string, PhotoShows> = {};
  for (const url of urls.slice(0, MAX_TAGGED_PHOTOS)) {
    try {
      const png = await photoPng(url);
      tags[url] = png ? parsePhotoTag(await chat(model, photoTagPrompt(), 'What does this photo show?', [png], PHOTO_TAG_SCHEMA, TAG_MAX_TOKENS, TAG_TIMEOUT_MS)) : 'other';
    } catch {
      tags[url] = 'other';
    }
  }
  return tags;
}
