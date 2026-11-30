/**
 * A read is saved raw (raw.json: what the readers returned, the text it's checked
 * against, who read it), and checked again every time it's opened, so a fix to the
 * checks applies to every saved read for free. Reads saved by the old Claude reader
 * (reader-output.json + page.txt, no raw.json) still open.
 */

import { normaliseRead } from './readerPrompt';
import { checkSources } from './sources';
import type { TableSkip } from './tableChart';
import type { CheckedRead, ReadBy, ReaderOutput } from './types';

export interface RawRead {
  raw: ReaderOutput;
  /** The page's text, the size guide's and every table's cells: what text snippets must be found in. */
  checkText: string;
  photos: string[];
  readBy: ReadBy;
  localModel: 'used' | 'off' | 'not-needed';
  /** Tables on the page that weren't read as a size chart, and why. */
  skipped?: TableSkip[];
}

export function recheck(saved: RawRead): CheckedRead {
  return { ...checkSources(saved.raw, saved.checkText), readBy: saved.readBy };
}

/** page.txt starts with the link, its status, the title and a blank line. */
const PAGE_HEADER_LINES = 4;

export function rawFromOldCache(readerOutput: unknown, pageTxt: string, sizeGuideTxt: string | null, photos: string[]): RawRead {
  const text = pageTxt.split('\n').slice(PAGE_HEADER_LINES).join('\n');
  return {
    raw: normaliseRead(readerOutput),
    checkText: `${text}\n${sizeGuideTxt ?? ''}`,
    photos,
    readBy: 'claude-saved',
    localModel: 'not-needed',
  };
}
