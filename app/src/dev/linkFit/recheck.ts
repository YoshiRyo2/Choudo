/**
 * A read is saved raw (raw.json: what the readers returned, the text it's checked
 * against, who read it), and checked again every time it's opened, so a fix to the
 * checks applies to every saved read for free. Reads saved by the old Claude reader
 * (reader-output.json + page.txt, no raw.json) still open.
 */

import { normaliseRead } from './readerPrompt';
import { checkSources } from './sources';
import type { SizeGuideTry } from './readLinkOrder';
import type { TableSkip } from './tableChart';
import type { CheckedRead, ReadBy, ReaderOutput } from './types';

export interface RawRead {
  raw: ReaderOutput;
  /** The page's text, the size guide's and every table's cells: what text snippets must be found in. */
  checkText: string;
  photos: string[];
  readBy: ReadBy;
  /** 'failed': Ollama was up but its read threw; the read is code's alone (localModelError says why). */
  localModel: 'used' | 'off' | 'failed' | 'not-needed';
  localModelError?: string;
  /** Tables on the page that weren't read as a size chart, and why. */
  skipped?: TableSkip[];
  /** The controls clicked looking for the size guide. */
  sizeGuideTried?: SizeGuideTry[];
}

export function recheck(saved: RawRead): CheckedRead {
  return { ...checkSources(saved.raw, saved.checkText), readBy: saved.readBy };
}

/** page.txt starts with the link, its status, the title and a blank line. */
const PAGE_HEADER_LINES = 4;

/** The old reader saved its read already tidied (chart rows); a model's raw answer has chart cells. */
function oldRead(readerOutput: unknown): ReaderOutput {
  const chart = (readerOutput as { chart?: { rows?: unknown } } | null)?.chart;
  if (!Array.isArray(chart?.rows)) return normaliseRead(readerOutput);
  return { ...normaliseRead({ ...(readerOutput as object), chart: null }), chart: chart as ReaderOutput['chart'] };
}

export function rawFromOldCache(readerOutput: unknown, pageTxt: string, sizeGuideTxt: string | null, photos: string[]): RawRead {
  const text = pageTxt.split('\n').slice(PAGE_HEADER_LINES).join('\n');
  return {
    raw: oldRead(readerOutput),
    checkText: `${text}\n${sizeGuideTxt ?? ''}`,
    photos,
    readBy: 'claude-saved',
    localModel: 'not-needed',
  };
}
