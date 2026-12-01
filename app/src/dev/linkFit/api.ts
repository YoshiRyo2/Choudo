/**
 * The page's only way to its dev server. Each call sends exactly its route's
 * allowed keys (requests.ts): a link, a photo URL or a run-log entry. The body's
 * measurements never leave the page.
 */

import type { AnswerKeyReply, PhotoReply, ReadReply, RunEntry, RunLogReply, TagsReply } from './replies';

async function post<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return (await res.json()) as T;
}

export const readLink = (url: string, fresh = false) => post<ReadReply>(`/__dev/link-fit/read${fresh ? '?fresh=1' : ''}`, { url });
export const cutOut = (url: string, photoUrl: string) => post<PhotoReply>('/__dev/link-fit/photo', { url, photoUrl });
export const logRun = (entry: RunEntry) => post<{ ok: boolean }>('/__dev/link-fit/log', { entry });
export const tags = (url: string) => post<TagsReply>('/__dev/link-fit/tags', { url });
export const answerKey = (url: string) => post<AnswerKeyReply>('/__dev/link-fit/answer-key', { url });
export const runLog = async (): Promise<RunLogReply> => (await (await fetch('/__dev/link-fit/log')).json()) as RunLogReply;
