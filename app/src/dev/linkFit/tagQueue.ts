/**
 * Photo tags arrive after the read: the page asks the dev server's tags route again
 * and again, and each call tags a few photos with the local model (if it's up). What
 * to tag, how a tag lands on the read, and when to stop asking are decided here.
 */

import type { PhotoShows } from './photoTags';
import type { RawRead } from './recheck';
import type { TagsReply } from './replies';
import type { CheckedRead } from './types';

/** Photos tagged per call: each takes the model a few seconds, so a call answers quickly. */
export const TAGS_PER_CALL = 3;
/** Photos of one read tagged in all. */
export const MAX_TAGGED = 12;

/**
 * The photos still to tag: the reader's photos left "other", then the page's photos
 * the reader didn't list. Never one a reader already classified (Uniqlo's flat and
 * worn photos). The first MAX_TAGGED are the read's whole share; those already in
 * `kept` are done.
 */
export function toTag(saved: RawRead, kept: Record<string, PhotoShows> = {}): string[] {
  const classified = new Set(saved.raw.photos.filter((p) => p.shows !== 'other').map((p) => p.url));
  const candidates = [...saved.raw.photos.filter((p) => p.shows === 'other').map((p) => p.url), ...saved.photos];
  const wanted = [...new Set(candidates)].filter((u) => !classified.has(u)).slice(0, MAX_TAGGED);
  return wanted.filter((u) => !(u in kept));
}

/**
 * The read with the model's tags on it: a photo still "other" takes its tag, and a
 * page photo the reader didn't list is added (unless it's "other"). A reader's own
 * tag is never overridden.
 */
export function withTags(read: CheckedRead, tags: Record<string, PhotoShows>): CheckedRead {
  const photos = read.photos.map((p) => (p.shows === 'other' && tags[p.url] ? { ...p, shows: tags[p.url]! } : p));
  const listed = new Set(photos.map((p) => p.url));
  for (const [url, shows] of Object.entries(tags)) {
    if (!listed.has(url) && shows !== 'other') photos.push({ url, shows, view: 'other', colour: null });
  }
  return { ...read, photos };
}

type TagsOk = Extract<TagsReply, { ok: true }>;

/**
 * Whether to ask again: photos are left, the model is up, and the last call made
 * progress (fewer left or more tagged than the call before). A model that went down
 * or stalls stops the asking, so the page never loops.
 */
export function keepTagging(prev: TagsOk | null, next: TagsOk): boolean {
  if (next.pending <= 0 || next.localModel !== 'used') return false;
  if (!prev) return true;
  return next.pending < prev.pending || Object.keys(next.tags).length > Object.keys(prev.tags).length;
}

export const READ_FIRST = 'Read this link first.';

/**
 * The tags route: tag the next TAGS_PER_CALL photos of a saved read when the local
 * model is up, save the tags, and answer with every tag kept so far and how many are
 * left. No saved read: Ryo has to read the link first. The model calls come in
 * `deps` (dev/linkFit/localModel.ts on the dev server).
 */
export async function tagSome(
  saved: RawRead | null,
  kept: Record<string, PhotoShows>,
  deps: { modelUp: () => Promise<boolean>; tag: (urls: string[]) => Promise<Record<string, PhotoShows>>; save: (tags: Record<string, PhotoShows>) => Promise<void> },
): Promise<TagsReply> {
  if (!saved) return { ok: false, reason: 'error', message: READ_FIRST };
  const pending = toTag(saved, kept);
  if (!pending.length) return { ok: true, tags: kept, pending: 0, localModel: 'used' };
  if (!(await deps.modelUp())) return { ok: true, tags: kept, pending: pending.length, localModel: 'off' };
  const tags = { ...kept, ...(await deps.tag(pending.slice(0, TAGS_PER_CALL))) };
  await deps.save(tags);
  return { ok: true, tags, pending: toTag(saved, tags).length, localModel: 'used' };
}
