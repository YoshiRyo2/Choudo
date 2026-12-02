/**
 * The page's only way to its dev server. Each call sends exactly its route's
 * allowed keys (requests.ts): a link, a photo URL or a run-log entry. The body's
 * measurements never leave the page.
 */

import { NOT_RUNNING, noReply } from './labels';
import type { AnswerKeyReply, ModelPhotoReply, PhotoReply, ReadReply, RunEntry, RunLogReply, TagsReply } from './replies';

type NoReply = { ok: false; reason: 'error'; message: string };

/**
 * The reply's JSON; a reply that isn't JSON says why in plain words instead of
 * throwing: a 404 means this dev server has no link-fit reader (it was started
 * before the reader was added, or another one answered).
 */
async function replyOf<T>(res: Response): Promise<T | NoReply> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    return { ok: false, reason: 'error', message: res.status === 404 ? NOT_RUNNING : noReply(res.status) };
  }
}

async function post<T>(path: string, body: Record<string, unknown>): Promise<T | NoReply> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return replyOf<T>(res);
}

export const readLink = (url: string, fresh = false) => post<ReadReply>(`/__dev/link-fit/read${fresh ? '?fresh=1' : ''}`, { url });
export const cutOut = (url: string, photoUrl: string) => post<PhotoReply>('/__dev/link-fit/photo', { url, photoUrl });
export const cutModelPhoto = (url: string, photoUrl: string) => post<ModelPhotoReply>('/__dev/link-fit/model-photo', { url, photoUrl });
export const logRun = (entry: RunEntry) => post<{ ok: boolean }>('/__dev/link-fit/log', { entry });
export const tags = (url: string) => post<TagsReply>('/__dev/link-fit/tags', { url });
export const answerKey = (url: string) => post<AnswerKeyReply>('/__dev/link-fit/answer-key', { url });
export const runLog = async (): Promise<RunLogReply> => replyOf<RunLogReply>(await fetch('/__dev/link-fit/log'));
