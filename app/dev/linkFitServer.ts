/**
 * Dev-server only (`npm run dev`): the link-fit test page at /dev/link-fit and its
 * endpoints. `apply: 'serve'` keeps all of this out of `npm run build`; the page
 * (dev/link-fit.html) isn't a build input. Playwright, the Anthropic SDK, onnx and
 * sharp are loaded inside the handlers only, so vite.config.ts stays plain Node.
 *
 * Every request body goes through checkRequest (src/dev/linkFit/requests.ts): links,
 * photo URLs and a run-log entry only, never the body's measurements.
 */

import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, extname, join } from 'node:path';
import { loadEnv, type Plugin, type ViteDevServer } from 'vite';
import type { Route } from '../src/dev/linkFit/requests';
import type { CheckedRead } from '../src/dev/linkFit/types';
import { cacheDir, LINK_FIT_DIR } from './linkFit/cache';

// Adapters and app modules are loaded through Vite at request time (ssrLoadModule),
// not imported here, so the config stays plain Node and Playwright / the SDK load only when used.
type Requests = typeof import('../src/dev/linkFit/requests');
type ReaderPrompt = typeof import('../src/dev/linkFit/readerPrompt');
type Sources = typeof import('../src/dev/linkFit/sources');
type OpenPage = typeof import('./linkFit/openPage');
type ReadPage = typeof import('./linkFit/readPage');
type CutOutModule = typeof import('./linkFit/cutOut');
type FilePath = typeof import('../src/dev/linkFit/filePath');

export type PhotoReply =
  | { ok: true; src: string; w: number; h: number; landmarks: import('../src/dev/landmarks/suggest').Landmarks | null }
  | { ok: false; reason: 'error'; message: string };

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

export type ReadReply =
  | { ok: true; read: CheckedRead; photos: string[] }
  | { ok: false; reason: 'blocked' | 'not-a-product' | 'no-key' | 'error'; message: string };

export const NO_KEY = 'Add ANTHROPIC_API_KEY to app/.env.local';

export function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

const MAX_BODY = 1_000_000;

async function readBody(req: IncomingMessage): Promise<unknown> {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > MAX_BODY) throw new Error('Request too large');
  }
  return JSON.parse(text);
}

/** The request's JSON body, checked for its route; replies 400 itself and returns null when it fails. */
export async function checkedBody(
  server: ViteDevServer,
  route: Route,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<Record<string, unknown> | null> {
  const { checkRequest } = (await server.ssrLoadModule('/src/dev/linkFit/requests.ts')) as Requests;
  let raw: unknown;
  try {
    raw = await readBody(req);
  } catch (e) {
    send(res, 400, { ok: false, reason: 'error', message: String(e) });
    return null;
  }
  const checked = checkRequest(route, raw);
  if (!checked.ok) {
    send(res, 400, { ok: false, reason: 'error', message: checked.error });
    return null;
  }
  return checked.body;
}

/** One Chromium at a time: the persistent profile can't be opened twice. */
let browserQueue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(job: () => Promise<T>): Promise<T> {
  const run = browserQueue.then(job, job);
  browserQueue = run.catch(() => {});
  return run;
}

/** Open the link, check it isn't a bot wall, have Claude read it, check every number's source. */
async function readLink(server: ViteDevServer, root: string, url: string, fresh: boolean, apiKey: string | undefined): Promise<ReadReply> {
  const { looksBlocked, siteName } = (await server.ssrLoadModule('/src/dev/linkFit/readerPrompt.ts')) as ReaderPrompt;
  const dir = cacheDir(root, url);
  const saved = join(dir, 'read.json');
  if (!fresh && existsSync(saved)) return { ok: true, ...(JSON.parse(await readFile(saved, 'utf8')) as { read: CheckedRead; photos: string[] }) };
  if (!apiKey) return { ok: false, reason: 'no-key', message: NO_KEY };

  const { openProductPage } = (await server.ssrLoadModule('/dev/linkFit/openPage.ts')) as OpenPage;
  const capture = await oneAtATime(() => openProductPage(url, join(root, LINK_FIT_DIR, '.profile')));
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'page.txt'), `${capture.finalUrl}\nstatus ${capture.status}\n${capture.title}\n\n${capture.text}`);
  if (capture.sizeGuide) await writeFile(join(dir, 'size-guide.txt'), capture.sizeGuide.text);
  await Promise.all(capture.screenshots.map((png, i) => writeFile(join(dir, `page-${i + 1}.png`), png)));
  // Don't pay to read a captcha.
  if (looksBlocked(capture)) return { ok: false, reason: 'blocked', message: `Blocked by ${siteName(url)}` };

  const { readProduct } = (await server.ssrLoadModule('/dev/linkFit/readPage.ts')) as ReadPage;
  const { checkSources } = (await server.ssrLoadModule('/src/dev/linkFit/sources.ts')) as Sources;
  const raw = await readProduct(capture, apiKey);
  await writeFile(join(dir, 'reader-output.json'), JSON.stringify(raw, null, 2));
  if (raw.found === 'blocked') return { ok: false, reason: 'blocked', message: `Blocked by ${raw.brand || siteName(url)}` };
  if (raw.found === 'not-a-product') return { ok: false, reason: 'not-a-product', message: "Couldn't find a product on this page" };
  const read = checkSources(raw, `${capture.text}\n${capture.sizeGuide?.text ?? ''}`);
  const photos = [...new Set([...read.photos.map((p) => p.url), ...read.colours.flatMap((c) => c.photoUrls), ...capture.imageUrls])].filter((u) =>
    u.startsWith('https://'),
  );
  await writeFile(saved, JSON.stringify({ read, photos }, null, 2));
  return { ok: true, read, photos };
}

export function linkFitDevServer(): Plugin {
  return {
    name: 'choudo-link-fit-dev',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      // Read from app/.env.local by the server only; never a VITE_ name, so no page ever sees it.
      const env = loadEnv(server.config.mode, root, 'ANTHROPIC_');
      const apiKey = env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY;

      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (req.method === 'GET' && /^\/dev\/link-fit\/?(\?|$)/.test(url)) {
          req.url = url.replace(/^\/dev\/link-fit\/?/, '/dev/link-fit.html');
          return next();
        }
        if (req.method === 'POST' && /^\/__dev\/link-fit\/read(\?|$)/.test(url)) {
          const fresh = new URL(url, 'http://localhost').searchParams.get('fresh') === '1';
          checkedBody(server, 'read', req, res)
            .then((body) => body && readLink(server, root, body.url as string, fresh, apiKey).then((reply) => send(res, 200, reply)))
            .catch((e: unknown) => send(res, 200, { ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) }));
          return;
        }
        if (req.method === 'POST' && url === '/__dev/link-fit/photo') {
          checkedBody(server, 'photo', req, res)
            .then(async (body) => {
              if (!body) return;
              const { cutOutPhoto } = (await server.ssrLoadModule('/dev/linkFit/cutOut.ts')) as CutOutModule;
              const dir = cacheDir(root, body.url as string, body.photoUrl as string);
              const cut = await oneAtATime(() => cutOutPhoto(body.photoUrl as string, dir, root, (p) => server.ssrLoadModule(p)));
              const reply: PhotoReply = { ok: true, src: `/__dev/link-fit/files/${basename(dir)}/${cut.file}`, w: cut.w, h: cut.h, landmarks: cut.landmarks };
              send(res, 200, reply);
            })
            .catch((e: unknown) => send(res, 200, { ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) }));
          return;
        }
        if (req.method === 'GET' && url.startsWith('/__dev/link-fit/files/')) {
          server
            .ssrLoadModule('/src/dev/linkFit/filePath.ts')
            .then((mod) => {
              const { safeFilePath } = mod as FilePath;
              const file = safeFilePath(join(root, LINK_FIT_DIR), url.slice('/__dev/link-fit/files/'.length).split('?')[0]!);
              if (!file || !existsSync(file)) return send(res, 404, { ok: false, reason: 'error', message: 'Not found' });
              res.statusCode = 200;
              res.setHeader('Content-Type', CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream');
              createReadStream(file).pipe(res);
            })
            .catch((e: unknown) => send(res, 500, { ok: false, reason: 'error', message: String(e) }));
          return;
        }
        next();
      });
    },
  };
}
