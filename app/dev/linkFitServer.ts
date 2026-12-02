/**
 * Dev-server only (`npm run dev`): the link-fit test page at /dev/link-fit and its
 * endpoints. `apply: 'serve'` keeps all of this out of `npm run build`; the page
 * (dev/link-fit.html) isn't a build input. Playwright, onnx and sharp are loaded
 * inside the handlers only, so vite.config.ts stays plain Node. Pages are read by
 * plain code (Choudo's brand readers, Shopify's JSON, JSON-LD, tables); no paid AI.
 * The optional local model only tags photos, a few per tags call, after the read.
 *
 * Every request body goes through checkRequest (src/dev/linkFit/requests.ts): links,
 * photo URLs and a run-log entry only, never the body's measurements.
 */

import { createReadStream, existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, extname, join } from 'node:path';
import { loadEnv, type Plugin, type ViteDevServer } from 'vite';
import type { Route } from '../src/dev/linkFit/requests';
import type { AnswerKeyReply, ModelPhotoReply, PhotoReply, ReadReply, RunEntry, RunLogReply, TagsReply } from '../src/dev/linkFit/replies';
import type { PhotoShows } from '../src/dev/linkFit/photoTags';
import type { RawRead } from '../src/dev/linkFit/recheck';
import type { CodeCapture } from '../src/dev/linkFit/readLinkOrder';
import type { TableSkip } from '../src/dev/linkFit/tableChart';
import type { CheckedRead } from '../src/dev/linkFit/types';
import { cutCacheExtra, isLoopback } from '../src/dev/linkFit/requests';
import { cacheDir, LINK_FIT_DIR } from './linkFit/cache';

// Adapters and app modules are loaded through Vite at request time (ssrLoadModule),
// not imported here, so the config stays plain Node and Playwright loads only when used.
type Requests = typeof import('../src/dev/linkFit/requests');
type ReaderPrompt = typeof import('../src/dev/linkFit/readerPrompt');
type Recheck = typeof import('../src/dev/linkFit/recheck');
type OpenPage = typeof import('./linkFit/openPage');
type BrandReads = typeof import('../src/dev/linkFit/brandReads');
type MergeRead = typeof import('../src/dev/linkFit/mergeRead');
type ReadLinkOrder = typeof import('../src/dev/linkFit/readLinkOrder');
type Links = typeof import('@choudo/core/domain/links');
type CutOutModule = typeof import('./linkFit/cutOut');
type ModelPhotoModule = typeof import('./linkFit/modelPhoto');
type Labels = typeof import('../src/dev/linkFit/labels');
type FilePath = typeof import('../src/dev/linkFit/filePath');
type AnswerKey = typeof import('./linkFit/answerKey');
type LocalModel = typeof import('./linkFit/localModel');
type TagQueue = typeof import('../src/dev/linkFit/tagQueue');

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
    readBy: null,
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

/** The raw read saved in this link's folder: raw.json, else an old Claude read (reader-output.json); null when there's none. */
async function loadRaw(server: ViteDevServer, dir: string): Promise<RawRead | null> {
  const { rawFromOldCache } = (await server.ssrLoadModule('/src/dev/linkFit/recheck.ts')) as Recheck;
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
  return saved;
}

/** A read saved in this link's folder, checked again now. */
async function savedRead(server: ViteDevServer, dir: string): Promise<ReadReply | null> {
  const { recheck } = (await server.ssrLoadModule('/src/dev/linkFit/recheck.ts')) as Recheck;
  const saved = await loadRaw(server, dir);
  if (!saved) return null;
  return replyOf(recheck(saved), saved);
}

/** A saved read's reply, its read checked again now. */
const replyOf = (read: CheckedRead, saved: RawRead): ReadReply => ({
  ok: true,
  read,
  photos: saved.photos,
  skipped: saved.skipped ?? [],
  ...(saved.sizeGuideTried ? { sizeGuideTried: saved.sizeGuideTried } : {}),
  localModel: saved.localModel,
  localModelError: saved.localModelError,
});

const httpsOnly = (urls: string[]) => [...new Set(urls)].filter((u) => u.startsWith('https://'));

/** Save the raw read in the link's folder and answer with it checked. */
async function saveAndCheck(server: ViteDevServer, dir: string, saved: RawRead): Promise<ReadReply> {
  const { recheck } = (await server.ssrLoadModule('/src/dev/linkFit/recheck.ts')) as Recheck;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'raw.json'), JSON.stringify(saved, null, 2));
  return replyOf(recheck(saved), saved);
}

/** Choudo's own Uniqlo / Zara reader for the link, or null (another shop, or the reader couldn't read it). */
async function brandRead(server: ViteDevServer, url: string): Promise<RawRead | null> {
  const { parseProductLink } = (await server.ssrLoadModule('@choudo/core/domain/links')) as Links;
  const link = parseProductLink(url);
  if (!link || link.brand === 'unknown') return null;
  const { uniqloJson, zaraJson } = (await server.ssrLoadModule('/dev/linkFit/answerKey.ts')) as AnswerKey;
  const { fromUniqlo, fromZara } = (await server.ssrLoadModule('/src/dev/linkFit/brandReads.ts')) as BrandReads;
  const { capPhotos, mergeRead } = (await server.ssrLoadModule('/src/dev/linkFit/mergeRead.ts')) as MergeRead;
  try {
    let part;
    if (link.brand === 'uniqlo') {
      const { chart, details } = await uniqloJson(link);
      part = fromUniqlo(details, chart, url);
    } else {
      const json = await zaraJson(link);
      part = json ? fromZara(json.search, json.guide, url) : {};
    }
    if (!part.chart || !part.name) return null;
    const raw = capPhotos(mergeRead([{ by: link.brand, part }]));
    const photos = httpsOnly([...raw.photos.map((p) => p.url), ...raw.colours.flatMap((c) => c.photoUrls)]);
    return { raw, checkText: '', photos, readBy: link.brand, localModel: 'not-needed', skipped: [] };
  } catch {
    // The brand didn't answer: read its page like any other shop's.
    return null;
  }
}

/** Every table's cells, one row a line: data values name their cell, so the text is kept for the record. */
const tableText = (tables: { cells: string[][] }[]) => tables.map((t) => t.cells.map((row) => row.join('\t')).join('\n')).join('\n\n');

/**
 * Tag a few more of a read's photos with the local model, when it's up: the page
 * calls this again until none are left. Tags are kept in the link's folder
 * (photo-tags.json) and every one kept so far is sent back; the page puts them on the
 * read (withTags), never over a reader's own tag.
 */
async function tagMore(server: ViteDevServer, root: string, url: string, model: string): Promise<TagsReply> {
  const dir = cacheDir(root, url);
  const { tagSome } = (await server.ssrLoadModule('/src/dev/linkFit/tagQueue.ts')) as TagQueue;
  const { ollamaUp, tagPhotos } = (await server.ssrLoadModule('/dev/linkFit/localModel.ts')) as LocalModel;
  const file = join(dir, 'photo-tags.json');
  const kept: Record<string, PhotoShows> = existsSync(file) ? (JSON.parse(await readFile(file, 'utf8')) as Record<string, PhotoShows>) : {};
  return tagSome(await loadRaw(server, dir), kept, {
    modelUp: () => ollamaUp(model),
    tag: (urls) => tagPhotos(urls, model),
    save: (tags) => writeFile(file, JSON.stringify(tags, null, 2)),
  });
}

/**
 * Read a link for free: Choudo's own Uniqlo / Zara reader when it's theirs; else
 * open the page, check it isn't a bot wall, and read its data by code. The raw read
 * is saved and checked again every time it's opened.
 */
async function readLink(server: ViteDevServer, root: string, url: string, fresh: boolean): Promise<ReadReply> {
  const { blockedError, hasProductData, looksBlocked, siteName } = (await server.ssrLoadModule('/src/dev/linkFit/readerPrompt.ts')) as ReaderPrompt;
  const dir = cacheDir(root, url);
  if (!fresh) {
    const saved = await savedRead(server, dir);
    if (saved) return saved;
  } else {
    // "Read again" tags the photos again too (the tags route, after): old tags may predate a fix to tagging.
    await rm(join(dir, 'photo-tags.json'), { force: true });
  }
  const brand = await brandRead(server, url);
  if (brand) return saveAndCheck(server, dir, brand);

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
  await writeFile(join(dir, 'page-data.json'), JSON.stringify({ tables: capture.tables, jsonLd: capture.jsonLd, shopify: capture.shopify, sizeGuideTried: capture.sizeGuideTried ?? [] }, null, 2));
  await Promise.all(capture.screenshots.map((png, i) => writeFile(join(dir, `page-${i + 1}.png`), png)));
  if (looksBlocked({ ...capture, hasProductData: hasProductData(capture) })) return { ok: false, reason: 'blocked', message: `Blocked by ${siteName(url)}` };

  const { parseProductLink } = (await server.ssrLoadModule('@choudo/core/domain/links')) as Links;
  const { planRead } = (await server.ssrLoadModule('/src/dev/linkFit/readLinkOrder.ts')) as ReadLinkOrder;
  const { capPhotos, MAX_READ_PHOTOS, mergeRead } = (await server.ssrLoadModule('/src/dev/linkFit/mergeRead.ts')) as MergeRead;
  // Every number comes from code: the local model never reads a chart (it only tags photos, in the tags route).
  // planRead's needsModel says code found no chart; the read is still code's alone.
  const plan = planRead(capture, parseProductLink(url));
  const localModel: RawRead['localModel'] = 'not-needed';
  const { brandFromHost } = (await server.ssrLoadModule('/src/dev/linkFit/productData.ts')) as typeof import('../src/dev/linkFit/productData');
  const merged = mergeRead(plan.parts);
  // At most MAX_READ_PHOTOS photos, the reader's tagged ones first; the page's own photo list is cut to the same.
  const raw = capPhotos(merged.brand ? merged : { ...merged, brand: brandFromHost(capture.finalUrl || url) });
  if (raw.found === 'not-a-product') return { ok: false, reason: 'not-a-product', message: "Couldn't find a product on this page" };
  const photos = httpsOnly([...raw.photos.map((p) => p.url), ...raw.colours.flatMap((c) => c.photoUrls), ...capture.imageUrls]).slice(0, MAX_READ_PHOTOS);
  const checkText = `${capture.text}\n${capture.sizeGuide?.text ?? ''}\n${tableText(capture.tables)}`;
  return saveAndCheck(server, dir, { raw, checkText, photos, readBy: raw.readBy, localModel, skipped: plan.skipped, sizeGuideTried: capture.sizeGuideTried ?? [] });
}

/** What code reads off the page alone (no brand reader): the saved capture in the link's folder, else the page opened now. */
async function codeRead(server: ViteDevServer, root: string, url: string): Promise<{ read: CheckedRead | null; skipped: TableSkip[] }> {
  const { hasProductData, looksBlocked, siteName } = (await server.ssrLoadModule('/src/dev/linkFit/readerPrompt.ts')) as ReaderPrompt;
  const { planRead } = (await server.ssrLoadModule('/src/dev/linkFit/readLinkOrder.ts')) as ReadLinkOrder;
  const { mergeRead } = (await server.ssrLoadModule('/src/dev/linkFit/mergeRead.ts')) as MergeRead;
  const { recheck } = (await server.ssrLoadModule('/src/dev/linkFit/recheck.ts')) as Recheck;
  const dir = cacheDir(root, url);
  const at = (f: string) => join(dir, f);
  let data: CodeCapture;
  if (existsSync(at('page-data.json')) && existsSync(at('page.txt'))) {
    const saved = JSON.parse(await readFile(at('page-data.json'), 'utf8')) as Omit<CodeCapture, 'text'>;
    const page = (await readFile(at('page.txt'), 'utf8')).split('\n').slice(4).join('\n');
    const guide = existsSync(at('size-guide.txt')) ? await readFile(at('size-guide.txt'), 'utf8') : '';
    data = { ...saved, text: `${page}\n${guide}` };
  } else {
    const { openProductPage } = (await server.ssrLoadModule('/dev/linkFit/openPage.ts')) as OpenPage;
    const capture = await oneAtATime(() => openProductPage(url, join(root, LINK_FIT_DIR, '.profile')));
    await mkdir(dir, { recursive: true });
    await writeFile(at('page.txt'), `${capture.finalUrl}\nstatus ${capture.status}\n${capture.title}\n\n${capture.text}`);
    if (capture.sizeGuide) await writeFile(at('size-guide.txt'), capture.sizeGuide.text);
    await writeFile(at('page-data.json'), JSON.stringify({ tables: capture.tables, jsonLd: capture.jsonLd, shopify: capture.shopify, sizeGuideTried: capture.sizeGuideTried ?? [] }, null, 2));
    if (looksBlocked({ ...capture, hasProductData: hasProductData(capture) })) throw new Error(`Blocked by ${siteName(url)}`);
    data = { tables: capture.tables, jsonLd: capture.jsonLd, shopify: capture.shopify, text: `${capture.text}\n${capture.sizeGuide?.text ?? ''}` };
  }
  const plan = planRead(data, null);
  const raw = mergeRead(plan.parts);
  if (!raw.name && !raw.chart) return { read: null, skipped: plan.skipped };
  const read = recheck({ raw, checkText: `${data.text}\n${tableText(data.tables)}`, photos: [], readBy: 'code', localModel: 'not-needed' });
  return { read, skipped: plan.skipped };
}

export function linkFitDevServer(): Plugin {
  return {
    name: 'choudo-link-fit-dev',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      // The local model's name, from app/.env.local; read by the server only (never a VITE_ name).
      const env = loadEnv(server.config.mode, root, 'LINKFIT_');
      const model = env.LINKFIT_OLLAMA_MODEL || process.env.LINKFIT_OLLAMA_MODEL || 'qwen2.5vl:7b';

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
              const reply = await readLink(server, root, link, fresh).catch(
                (e: unknown): ReadReply => ({ ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) }),
              );
              send(res, 200, reply);
              // A read that never reached a product logs itself; Ryo logs the rest from the page.
              if (!reply.ok) await appendRun(root, failedRun(link, reply)).catch(() => {});
            })
            .catch((e: unknown) => send(res, 200, { ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) }));
          return;
        }
        if (req.method === 'POST' && url === '/__dev/link-fit/tags') {
          checkedBody(server, 'tags', req, res)
            .then(async (body) => {
              if (!body) return;
              send(res, 200, await tagMore(server, root, body.url as string, model));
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
              const link = body.url as string;
              const garment = await handReaderGarment(link);
              // Other shops have no answer key, so the page isn't opened for them.
              const code = garment ? await codeRead(server, root, link) : { read: null, skipped: [] };
              send(res, 200, { ok: true, garment, codeRead: code.read, skipped: code.skipped } satisfies AnswerKeyReply);
            })
            .catch((e: unknown) => send(res, 200, { ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) }));
          return;
        }
        if (req.method === 'POST' && url === '/__dev/link-fit/photo') {
          checkedBody(server, 'photo', req, res)
            .then(async (body) => {
              if (!body) return;
              const { cutOutPhoto } = (await server.ssrLoadModule('/dev/linkFit/cutOut.ts')) as CutOutModule;
              const dir = cacheDir(root, body.url as string, cutCacheExtra('photo', body.photoUrl as string));
              const cut = await oneAtATime(() => cutOutPhoto(body.photoUrl as string, dir, root, (p) => server.ssrLoadModule(p)));
              const reply: PhotoReply = { ok: true, src: `/__dev/link-fit/files/${basename(dir)}/${cut.file}`, w: cut.w, h: cut.h, landmarks: cut.landmarks };
              send(res, 200, reply);
            })
            .catch((e: unknown) => send(res, 200, { ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) }));
          return;
        }
        if (req.method === 'POST' && url === '/__dev/link-fit/model-photo') {
          checkedBody(server, 'model-photo', req, res)
            .then(async (body) => {
              if (!body) return;
              const { cutTopFromModelPhoto } = (await server.ssrLoadModule('/dev/linkFit/modelPhoto.ts')) as ModelPhotoModule;
              const { NO_TOP, tooHidden } = (await server.ssrLoadModule('/src/dev/linkFit/labels.ts')) as Labels;
              // Its own folder: never the same photo's whole-photo cut-out ("Warp it anyway").
              const dir = cacheDir(root, body.url as string, cutCacheExtra('model-photo', body.photoUrl as string));
              const cut = await oneAtATime(() => cutTopFromModelPhoto(body.photoUrl as string, dir, root, (p) => server.ssrLoadModule(p)));
              const reply: ModelPhotoReply = cut.ok
                ? { ok: true, src: `/__dev/link-fit/files/${basename(dir)}/${cut.file}`, w: cut.w, h: cut.h, landmarks: cut.landmarks, filledPct: cut.filledPct }
                : cut.reason === 'refused'
                  ? { ok: false, reason: 'refused', message: tooHidden(cut.pct ?? 0), pct: cut.pct }
                  : { ok: false, reason: 'no-top', message: NO_TOP };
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
