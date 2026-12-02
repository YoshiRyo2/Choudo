/**
 * A gallery photo, cut out the way `npm run photos` cuts out an "ai" photo
 * (BiRefNet-lite run locally, the same clean-up and padding, scripts/garment-photos.json's
 * defaults, but up to 1200 px), and its 13 points guessed from the outline.
 * Writes source.jpg, cutout.png and points.json in `dir`; a second call reuses them.
 */

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Landmarks } from '../../src/dev/landmarks/suggest';

export interface CutOut {
  file: string;
  w: number;
  h: number;
  landmarks: Landmarks | null;
}

type Box = { left: number; top: number; width: number; height: number };
export interface ModelSpec {
  name: string;
  url: string;
  sha256: string;
  bytes: number;
  size: number;
}
export interface PhotoModel {
  MODELS: { birefnet: ModelSpec; segformerClothes: ModelSpec; lama: ModelSpec };
  ensureModel(spec: ModelSpec, file: string): Promise<string>;
  segment(modelFile: string, rgb: Buffer, w: number, h: number): Promise<Buffer>;
}
interface PhotoMask {
  threshold(alpha: ArrayLike<number>): Uint8Array;
  largestRegion(mask: Uint8Array, w: number, h: number): Uint8Array;
  boundingBox(mask: Uint8Array, w: number, h: number): Box | null;
  outputScale(box: Box, maxSide: number, margin: number): number;
  cleanCutOut(rgb: Buffer, channels: number, alpha: Buffer, w: number, h: number, opts: { erodePx: number; padPx: number }): { rgba: Uint8Array; mask: Uint8Array };
}
type Suggest = typeof import('../../src/dev/landmarks/suggest');
/** Loads an app module through Vite (the dev server's ssrLoadModule). */
export type Load = (path: string) => Promise<Record<string, unknown>>;

const MAX_SIDE = 1200;
const WORK_SIDE = 2400;
const MAX_BYTES = 15 * 1024 * 1024;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export async function download(url: string): Promise<Buffer> {
  // A stalled image host would hold the one-at-a-time queue, and every later read, forever.
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' }, redirect: 'follow', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`The photo answered ${res.status}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) throw new Error(`Not an image (${type || 'no content type'})`);
  // An SVG or GIF is an icon or an animation (a review star, a flag), never a garment photo.
  if (/svg|gif/i.test(type)) throw new Error(`Not a photo (${type})`);
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('The photo is over 15 MB');
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new Error('The photo is over 15 MB');
  return bytes;
}

/** sharp, the photo models, the mask clean-up and garment-photos.json's erode / pad, loaded at request time. */
export async function cutOutTools(root: string) {
  const [{ default: sharp }, model, mask, config] = await Promise.all([
    import('sharp'),
    import(/* @vite-ignore */ join(root, 'scripts/photo-model.mjs')) as Promise<PhotoModel>,
    import(/* @vite-ignore */ join(root, 'scripts/photo-mask.mjs')) as Promise<PhotoMask>,
    readFile(join(root, 'scripts/garment-photos.json'), 'utf8').then((t) => JSON.parse(t) as { defaults?: { erode?: number; pad?: number } }),
  ]);
  return { sharp, model, mask, erode: config.defaults?.erode ?? 3, pad: config.defaults?.pad ?? 24 };
}
export type CutOutTools = Awaited<ReturnType<typeof cutOutTools>>;

/** The photo, upright, at most WORK_SIDE px, as raw RGB. */
export async function workingRgb(tools: CutOutTools, bytes: Buffer) {
  const upright = await tools.sharp(bytes).autoOrient().toBuffer();
  const { data, info } = await tools.sharp(upright)
    .resize({ width: WORK_SIDE, height: WORK_SIDE, fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { rgb: data, w: info.width, h: info.height };
}

/**
 * From a w×h photo and its soft garment mask: crop to the garment, scale to at most
 * MAX_SIDE, clean up and pad (photo-mask.mjs's cleanCutOut), write cutout.png in
 * `dir` and guess the 13 points from the outline.
 */
export async function finishCutOut(tools: CutOutTools, rgb: Buffer, alpha: Buffer, w: number, h: number, dir: string, load: Load): Promise<CutOut> {
  const { sharp, mask, erode, pad } = tools;
  const box = mask.boundingBox(mask.largestRegion(mask.threshold(alpha), w, h), w, h);
  if (!box) throw new Error('No garment found in this photo');

  const margin = pad + 4;
  const scale = mask.outputScale(box, MAX_SIDE, margin);
  const gw = Math.max(1, Math.round(box.width * scale));
  const gh = Math.max(1, Math.round(box.height * scale));
  const shrink = (input: Buffer, channels: 1 | 3) => {
    const img = sharp(input, { raw: { width: w, height: h, channels } })
      .extract(box)
      .resize(gw, gh, { fit: 'fill' })
      .extend({ top: margin, bottom: margin, left: margin, right: margin, background: { r: 0, g: 0, b: 0 } });
    return (channels === 1 ? img.extractChannel(0) : img).raw().toBuffer();
  };
  const [smallRgb, smallAlpha] = await Promise.all([shrink(rgb, 3), shrink(alpha, 1)]);
  const ow = gw + 2 * margin;
  const oh = gh + 2 * margin;
  const { rgba, mask: garment } = mask.cleanCutOut(smallRgb, 3, smallAlpha, ow, oh, { erodePx: erode, padPx: pad });
  await sharp(Buffer.from(rgba), { raw: { width: ow, height: oh, channels: 4 } }).png().toFile(join(dir, 'cutout.png'));

  const { suggestLandmarks } = (await load('/src/dev/landmarks/suggest.ts')) as Suggest;
  return { file: 'cutout.png', w: ow, h: oh, landmarks: suggestLandmarks(garment, ow, oh) };
}

export async function cutOutPhoto(photoUrl: string, dir: string, root: string, load: Load): Promise<CutOut> {
  const cutout = join(dir, 'cutout.png');
  const points = join(dir, 'points.json');
  if (existsSync(cutout) && existsSync(points)) return JSON.parse(await readFile(points, 'utf8')) as CutOut;

  const tools = await cutOutTools(root);
  await mkdir(dir, { recursive: true });
  const bytes = await download(photoUrl);
  await writeFile(join(dir, 'source.jpg'), bytes);

  const { rgb, w, h } = await workingRgb(tools, bytes);
  const { model } = tools;
  const alpha = await model.segment(await model.ensureModel(model.MODELS.birefnet, join(root, '.models/birefnet-lite.onnx')), rgb, w, h);
  const result = await finishCutOut(tools, rgb, alpha, w, h, dir, load);
  await writeFile(points, JSON.stringify(result));
  return result;
}
