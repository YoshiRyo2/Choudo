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
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, extname, join } from 'node:path';
import { loadEnv, type Plugin, type ViteDevServer } from 'vite';
import type { Route } from '../src/dev/linkFit/requests';
import type { AnswerKeyReply, PhotoReply, ReadReply, RunEntry, RunLogReply } from '../src/dev/linkFit/replies';
import type { RawRead } from '../src/dev/linkFit/recheck';
import { isLoopback } from '../src/dev/linkFit/requests';
import { cacheDir, LINK_FIT_DIR } from './linkFit/cache';

// Adapters and app modules are loaded through Vite at request time (ssrLoadModule),
// not imported here, so the config stays plain Node and Playwright / the SDK load only when used.
type Requests = typeof import('../src/dev/linkFit/requests');
type ReaderPrompt = typeof import('../src/dev/linkFit/readerPrompt');
type Recheck = typeof import('../src/dev/linkFit/recheck');
type OpenPage = typeof import('./linkFit/openPage');
type ReadPage = typeof import('./linkFit/readPage');
type CutOutModule = typeof import('./linkFit/cutOut');
type FilePath = typeof import('../src/dev/linkFit/filePath');
type AnswerKey = typeof import('./linkFit/answerKey');

const RUNS = 'runs.jsonl';

/** One line per run in app/photo-sources/link-fit/runs.jsonl (entries were checked: run-log fields only, no body). */
async function appendRun(root: string, entry: RunEntry) {
  await mkdir(join(root, LINK_FIT_DIR), { recursive: true });
  await appendFile(join(root, LINK_FIT_DIR, RUNS), `${JSON.stringify(entry)}\n`);
}

function failedRun(link: string, reply: Extract<ReadReply, { ok: false }>): RunEntry {
  let site = link;
  try {
    site = new URL(link).hostname.replace(/^www\./, '');
  } catch {
    /* keep the link */
  }
  return {
    at: new Date().toISOString(),
    url: link,
    brand: site,
    found: reply.reason === 'blocked' ? 'blocked' : reply.reason === 'not-a-product' ? 'not-a-product' : 'error',
    shape: 'none',
    photo: 'none',
    blocked: reply.reason === 'blocked',
    result: 'auto',
    note: reply.message,
    answerKeyMismatches: null,
  };
}

async function readRuns(root: string): Promise<RunEntry[]> {
  const file = join(root, LINK_FIT_DIR, RUNS);
  if (!existsSync(file)) return [];
  return (await readFile(file, 'utf8'))
    .split('\n')
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as RunEntry];
      } catch {
        return [];
      }
    });
}

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};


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

/** A read saved in this link's folder, checked again now: raw.json, else an old Claude read (reader-output.json). */
async function savedRead(server: ViteDevServer, dir: string): Promise<ReadReply | null> {
  const { recheck, rawFromOldCache } = (await server.ssrLoadModule('/src/dev/linkFit/recheck.ts')) as Recheck;
  const at = (f: string) => join(dir, f);
  let saved: RawRead | null = null;
  if (existsSync(at('raw.json'))) saved = JSON.parse(await readFile(at('raw.json'), 'utf8')) as RawRead;
  else if (existsSync(at('reader-output.json')) && existsSync(at('page.txt'))) {
    const old = existsSync(at('read.json')) ? (JSON.parse(await readFile(at('read.json'), 'utf8')) as { photos?: string[] }) : {};
    saved = rawFromOldCache(
      JSON.parse(await readFile(at('reader-output.json'), 'utf8')),
      await readFile(at('page.txt'), 'utf8'),
      existsSync(at('size-guide.txt')) ? await readFile(at('size-guide.txt'), 'utf8') : null,
      old.photos ?? [],
    );
  }
  if (!saved) return null;
  return { ok: true, read: recheck(saved), photos: saved.photos };
}

/** Open the link, check it isn't a bot wall, have Claude read it, save it raw, check every number's source. */
async function readLink(server: ViteDevServer, root: string, url: string, fresh: boolean, apiKey: string | undefined): Promise<ReadReply> {
  const { blockedError, looksBlocked, siteName } = (await server.ssrLoadModule('/src/dev/linkFit/readerPrompt.ts')) as ReaderPrompt;
  const dir = cacheDir(root, url);
  if (!fresh) {
    const saved = await savedRead(server, dir);
    if (saved) return saved;
  }
  if (!apiKey) return { ok: false, reason: 'no-key', message: NO_KEY };

  const { openProductPage } = (await server.ssrLoadModule('/dev/linkFit/openPage.ts')) as OpenPage;
  let capture: Awaited<ReturnType<OpenPage['openProductPage']>>;
  try {
    capture = await oneAtATime(() => openProductPage(url, join(root, LINK_FIT_DIR, '.profile')));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (blockedError(message)) return { ok: false, reason: 'blocked', message: `Blocked by ${siteName(url)}` };
    throw e;
  }
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'page.txt'), `${capture.finalUrl}\nstatus ${capture.status}\n${capture.title}\n\n${capture.text}`);
  if (capture.sizeGuide) await writeFile(join(dir, 'size-guide.txt'), capture.sizeGuide.text);
  await Promise.all(capture.screenshots.map((png, i) => writeFile(join(dir, `page-${i + 1}.png`), png)));
  // Don't pay to read a captcha.
  if (looksBlocked(capture)) return { ok: false, reason: 'blocked', message: `Blocked by ${siteName(url)}` };

  const { readProduct } = (await server.ssrLoadModule('/dev/linkFit/readPage.ts')) as ReadPage;
  const { recheck } = (await server.ssrLoadModule('/src/dev/linkFit/recheck.ts')) as Recheck;
  const raw = await readProduct(capture, apiKey);
  await writeFile(join(dir, 'reader-output.json'), JSON.stringify(raw, null, 2));
  if (raw.found === 'blocked') return { ok: false, reason: 'blocked', message: `Blocked by ${raw.brand || siteName(url)}` };
  if (raw.found === 'not-a-product') return { ok: false, reason: 'not-a-product', message: "Couldn't find a product on this page" };
  const photos = [...new Set([...raw.photos.map((p) => p.url), ...raw.colours.flatMap((c) => c.photoUrls), ...capture.imageUrls])].filter((u) =>
    u.startsWith('https://'),
  );
  const saved: RawRead = { raw, checkText: `${capture.text}\n${capture.sizeGuide?.text ?? ''}`, photos, readBy: 'claude-saved', localModel: 'not-needed' };
  await writeFile(join(dir, 'raw.json'), JSON.stringify(saved, null, 2));
  return { ok: true, read: recheck(saved), photos };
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
        if (/^\/(__)?dev\/link-fit(\/|\?|$)/.test(url) && !isLoopback(req.socket.remoteAddress)) {
          return send(res, 403, { ok: false, reason: 'error', message: 'The link-fit test page is for this laptop only.' });
        }
        if (req.method === 'GET' && /^\/dev\/link-fit\/?(\?|$)/.test(url)) {
          req.url = url.replace(/^\/dev\/link-fit\/?/, '/dev/link-fit.html');
          return next();
        }
        if (req.method === 'POST' && /^\/__dev\/link-fit\/read(\?|$)/.test(url)) {
          const fresh = new URL(url, 'http://localhost').searchParams.get('fresh') === '1';
          checkedBody(server, 'read', req, res)
            .then(async (body) => {
              if (!body) return;
              const link = body.url as string;
              const reply = await readLink(server, root, link, fresh, apiKey).catch(
                (e: unknown): ReadReply => ({ ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) }),
              );
              send(res, 200, reply);
              // A read that never reached a product logs itself; Ryo logs the rest from the page.
              if (!reply.ok && reply.reason !== 'no-key') await appendRun(root, failedRun(link, reply)).catch(() => {});
            })
            .catch((e: unknown) => send(res, 200, { ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) }));
          return;
        }
        if (req.method === 'POST' && url === '/__dev/link-fit/log') {
          checkedBody(server, 'log', req, res)
            .then(async (body) => {
              if (!body) return;
              await appendRun(root, body.entry as RunEntry);
              send(res, 200, { ok: true });
            })
            .catch((e: unknown) => send(res, 500, { ok: false, reason: 'error', message: String(e) }));
          return;
        }
        if (req.method === 'GET' && url === '/__dev/link-fit/log') {
          readRuns(root)
            .then((runs) => send(res, 200, { ok: true, runs } satisfies RunLogReply))
            .catch((e: unknown) => send(res, 500, { ok: false, reason: 'error', message: String(e) }));
          return;
        }
        if (req.method === 'POST' && url === '/__dev/link-fit/answer-key') {
          checkedBody(server, 'answer-key', req, res)
            .then(async (body) => {
              if (!body) return;
              const { handReaderGarment } = (await server.ssrLoadModule('/dev/linkFit/answerKey.ts')) as AnswerKey;
              send(res, 200, { ok: true, garment: await handReaderGarment(body.url as string) } satisfies AnswerKeyReply);
            })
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
