/**
 * Which files GET /__dev/link-fit/files/* may serve: only `<key>/<file>` inside
 * the link-fit cache, where <key> is a link folder's hex name. Never a way out
 * (.., %2e, backslashes, absolute paths) and never the browser profile.
 */

const KEY = /^[0-9a-f]{16}$/;
const FILE = /^[\w-]+(\.[\w-]+)*\.(png|jpe?g|webp|json|txt)$/i;

export function safeFilePath(cacheRoot: string, requested: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(requested);
  } catch {
    return null;
  }
  const parts = path.split('/');
  if (parts.length !== 2) return null;
  const [key, file] = parts as [string, string];
  if (!KEY.test(key) || !FILE.test(file)) return null;
  return `${cacheRoot.replace(/\/+$/, '')}/${key}/${file}`;
}
