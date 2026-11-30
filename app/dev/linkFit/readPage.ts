/**
 * One Claude call that reads a captured product page into a ReaderOutput:
 * claude-sonnet-5-5, the page's text (and the size guide's), its screenshots, and
 * a JSON schema the answer must match (structured outputs; Sonnet 5.5 doesn't take
 * a forced tool_choice). Server-side fallbacks are on, so a refused read is retried
 * on the fallback model. The SDK is imported inside the function.
 */

import { normaliseRead, READER_SCHEMA, readerInstructions } from '../../src/dev/linkFit/readerPrompt';
import type { ReaderOutput } from '../../src/dev/linkFit/types';
import type { PageCapture } from './openPage';

export const READER_MODEL = 'claude-sonnet-5-5';
const MAX_TEXT = 60_000;
const MAX_IMAGES = 8;

const cut = (text: string) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n[page text cut at ${MAX_TEXT} characters]` : text);

export async function readProduct(capture: PageCapture, apiKey: string): Promise<ReaderOutput> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey });
  const images = [...capture.screenshots.slice(0, 4), ...(capture.sizeGuide?.screenshots ?? [])].slice(0, MAX_IMAGES);
  const text = [
    `Page URL: ${capture.finalUrl}`,
    `Title: ${capture.title}`,
    `Image URLs on the page:\n${capture.imageUrls.join('\n') || '(none found)'}`,
    `Page text:\n${cut(capture.text)}`,
    capture.sizeGuide ? `Size guide text:\n${cut(capture.sizeGuide.text)}` : 'No size guide opened.',
    `The screenshots are the page top to bottom${capture.sizeGuide ? ', then the size guide' : ''}.`,
  ].join('\n\n');

  const message = await client.beta.messages.create({
    model: READER_MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: readerInstructions(),
    output_config: { format: { type: 'json_schema', schema: READER_SCHEMA } },
    messages: [
      {
        role: 'user',
        content: [
          ...images.map((png) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png' as const, data: png.toString('base64') } })),
          { type: 'text' as const, text },
        ],
      },
    ],
  });
  if (message.stop_reason === 'refusal') throw new Error('Claude declined to read this page.');
  if (message.stop_reason === 'max_tokens') throw new Error('The read was cut off (max_tokens).');
  const block = message.content.find((b) => b.type === 'text');
  if (!block || block.type !== 'text') throw new Error('Claude sent no read.');
  return normaliseRead(JSON.parse(block.text));
}
