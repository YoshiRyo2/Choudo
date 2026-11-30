/**
 * The optional local model: Ollama on this laptop (127.0.0.1:11434), free, nothing
 * leaves the laptop. It gets only page screenshots, page text and product photos,
 * never the body. Used only when code can't read a page (no chart or no name), and
 * to tag product photos code left untagged. Loaded by the dev server's handlers.
 */

import { modelListed, parsePhotoTag, PHOTO_TAG_SCHEMA, photoTagPrompt, toReadPart, type PhotoShows } from '../../src/dev/linkFit/photoTags';
import type { ReadPart } from '../../src/dev/linkFit/mergeRead';
import { READER_SCHEMA, readerInstructions } from '../../src/dev/linkFit/readerPrompt';
import type { PageCapture } from './openPage';

export const OLLAMA = 'http://127.0.0.1:11434';
const MAX_TEXT = 20_000;
const MAX_IMAGES = 4;
export const MAX_TAGGED_PHOTOS = 12;
/** A 7B vision model on a laptop can take minutes over four screenshots. */
const READ_TIMEOUT_MS = 5 * 60_000;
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

async function chat(model: string, system: string, text: string, images: Buffer[], format: object, timeout: number): Promise<string> {
  const res = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({
      model,
      stream: false,
      format,
      options: { temperature: 0 },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: text, images: images.map((b) => b.toString('base64')) },
      ],
    }),
  });
  if (!res.ok) throw new Error(`The local model answered ${res.status}`);
  const body = (await res.json()) as { message?: { content?: unknown } };
  return typeof body.message?.content === 'string' ? body.message.content : '';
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
  return toReadPart(await chat(model, readerInstructions(), text, images, READER_SCHEMA, READ_TIMEOUT_MS));
}

/** One photo, shrunk to at most 768 px and made a PNG (any format the shop serves). */
async function photoPng(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  const { default: sharp } = await import('sharp');
  return sharp(Buffer.from(await res.arrayBuffer())).resize(768, 768, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
}

/** Up to MAX_TAGGED_PHOTOS photos tagged, one chat each; a photo that fails to load or read is "other". */
export async function tagPhotos(urls: string[], model: string): Promise<Record<string, PhotoShows>> {
  const tags: Record<string, PhotoShows> = {};
  for (const url of urls.slice(0, MAX_TAGGED_PHOTOS)) {
    try {
      tags[url] = parsePhotoTag(await chat(model, photoTagPrompt(), 'What does this photo show?', [await photoPng(url)], PHOTO_TAG_SCHEMA, TAG_TIMEOUT_MS));
    } catch {
      tags[url] = 'other';
    }
  }
  return tags;
}
