/** Where one link's page, read, photos and cut-outs are kept: app/photo-sources/link-fit/<key>/ (git-ignored). */

import { createHash } from 'node:crypto';
import { join } from 'node:path';

export const LINK_FIT_DIR = 'photo-sources/link-fit';

/** sha1 of the link (and the photo, for a cut-out), shortened: the folder's name. */
export function cacheKey(url: string, extra?: string): string {
  return createHash('sha1').update(extra ? `${url}\n${extra}` : url).digest('hex').slice(0, 16);
}

/** `root` is the app folder (Vite's root). */
export function cacheDir(root: string, url: string, extra?: string): string {
  return join(root, LINK_FIT_DIR, cacheKey(url, extra));
}
