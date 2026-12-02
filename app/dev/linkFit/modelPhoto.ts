/**
 * The top alone, cut out of a worn (model) photo: BiRefNet's outline (as for a flat
 * photo) sharpens the edge of SegFormer's upper-clothes label, and the parts of the
 * top hidden by hair, hands, a bag or a scarf are filled in by LaMa — refused when
 * that's over FILL_MAX of the top. The mask rules are pure, in
 * src/dev/linkFit/modelPhotoMask.ts. Writes source.jpg, cutout.png and points.json
 * (the same files as cutOut.ts, plus source and filledPct) in `dir`, or refused.json;
 * a second call reuses them. Everything runs on the laptop.
 */

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Landmarks } from '../../src/dev/landmarks/suggest';
import { cutOutTools, download, finishCutOut, workingRgb, type CutOutTools, type Load } from './cutOut';

export type ModelPhotoCut =
  | { ok: true; file: string; w: number; h: number; landmarks: Landmarks | null; filledPct: number }
  | { ok: false; reason: 'refused' | 'no-top'; pct?: number };

interface ClothesModel {
  segmentClothes(modelFile: string, rgb: Buffer, w: number, h: number): Promise<Uint8Array>;
}
interface InpaintModel {
  inpaint512(modelFile: string, rgb512: Buffer, mask512: Uint8Array): Promise<Buffer>;
}
type Mask = typeof import('../../src/dev/linkFit/modelPhotoMask');
type Crops = typeof import('../../src/dev/linkFit/inpaintCrops');

/** Border of the top, at the working size, where BiRefNet's finer edge wins. */
const EDGE_BAND_PX = 6;
/**
 * The fill reaches this far past the hidden pixels (a share of the top's height, at
 * least 3 px), over the hair's soft fringe on the fabric: wisps the segmenter
 * called fabric. Only what was hidden counts toward filledPct.
 */
const FRINGE_SHARE = 0.03;
const LAMA = 512;

function fringePx(top: Uint8Array, w: number, h: number): number {
  let first = -1;
  let last = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!top[y * w + x]) continue;
      if (first < 0) first = y;
      last = y;
      break;
    }
  }
  return Math.max(3, Math.round(FRINGE_SHARE * (last - first + 1)));
}

/** `mask` grown by r px (square), kept within `within`. */
function grow(mask: Uint8Array, within: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const out = Uint8Array.from(mask);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (within[ny * w + nx]) out[ny * w + nx] = 1;
        }
      }
    }
  }
  return out;
}

/**
 * Fill `fill`'s pixels of the w×h RGB photo in place, one LaMa crop at a time.
 * LaMa reads `context` (the top, and its median colour elsewhere), never the hair beside it.
 */
async function inpaint(tools: CutOutTools, lama: InpaintModel, lamaFile: string, rgb: Buffer, context: Uint8Array, fill: Uint8Array, w: number, h: number, crops: Crops) {
  const done = new Uint8Array(w * h);
  for (const c of crops.inpaintCrops(fill, w, h, LAMA)) {
    const cropRgb = await tools.sharp(context, { raw: { width: w, height: h, channels: 3 } }).extract(c).resize(LAMA, LAMA, { fit: 'fill' }).raw().toBuffer();
    const cropMask = Buffer.alloc(c.width * c.height);
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) cropMask[y * c.width + x] = fill[(c.top + y) * w + c.left + x] ? 255 : 0;
    const mask512 = await tools.sharp(cropMask, { raw: { width: c.width, height: c.height, channels: 1 } })
      .resize(LAMA, LAMA, { fit: 'fill', kernel: 'nearest' })
      .extractChannel(0)
      .raw()
      .toBuffer();
    const filled = await lama.inpaint512(lamaFile, cropRgb, mask512);
    const back = await tools.sharp(filled, { raw: { width: LAMA, height: LAMA, channels: 3 } }).resize(c.width, c.height, { fit: 'fill' }).raw().toBuffer();
    // Paste only the pixels to fill; where crops overlap, the first one to reach a pixel with room around it wins.
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (c.top + y) * w + c.left + x;
        if (!fill[i] || done[i]) continue;
        const roomy =
          (x >= crops.CONTEXT_PX || c.left === 0) &&
          (c.width - 1 - x >= crops.CONTEXT_PX || c.left + c.width === w) &&
          (y >= crops.CONTEXT_PX || c.top === 0) &&
          (c.height - 1 - y >= crops.CONTEXT_PX || c.top + c.height === h);
        if (!roomy) continue;
        done[i] = 1;
        for (let k = 0; k < 3; k++) rgb[i * 3 + k] = back[(y * c.width + x) * 3 + k]!;
      }
    }
  }
}

export async function cutTopFromModelPhoto(photoUrl: string, dir: string, root: string, load: Load): Promise<ModelPhotoCut> {
  const cutout = join(dir, 'cutout.png');
  const points = join(dir, 'points.json');
  const refused = join(dir, 'refused.json');
  if (existsSync(cutout) && existsSync(points)) {
    const saved = JSON.parse(await readFile(points, 'utf8')) as { file: string; w: number; h: number; landmarks: Landmarks | null; filledPct: number };
    return { ok: true, file: saved.file, w: saved.w, h: saved.h, landmarks: saved.landmarks, filledPct: saved.filledPct };
  }
  if (existsSync(refused)) return JSON.parse(await readFile(refused, 'utf8')) as ModelPhotoCut;

  const tools = await cutOutTools(root);
  const [clothes, lama, rules, crops] = await Promise.all([
    import(/* @vite-ignore */ join(root, 'scripts/clothes-model.mjs')) as Promise<ClothesModel>,
    import(/* @vite-ignore */ join(root, 'scripts/inpaint-model.mjs')) as Promise<InpaintModel>,
    load('/src/dev/linkFit/modelPhotoMask.ts') as Promise<Mask>,
    load('/src/dev/linkFit/inpaintCrops.ts') as Promise<Crops>,
  ]);
  const { model } = tools;
  const models = join(root, '.models');
  // Both new models are fetched before any work, so the first press downloads them together.
  const [birefnetFile, segformerFile, lamaFile] = await Promise.all([
    model.ensureModel(model.MODELS.birefnet, join(models, 'birefnet-lite.onnx')),
    model.ensureModel(model.MODELS.segformerClothes, join(models, 'segformer-b2-clothes.onnx')),
    model.ensureModel(model.MODELS.lama, join(models, 'lama-fp32.onnx')),
  ]);

  await mkdir(dir, { recursive: true });
  const bytes = await download(photoUrl);
  await writeFile(join(dir, 'source.jpg'), bytes);
  const { rgb, w, h } = await workingRgb(tools, bytes);

  const labels = await clothes.segmentClothes(segformerFile, rgb, w, h);
  const alpha = await model.segment(birefnetFile, rgb, w, h);
  const fine = tools.mask.threshold(alpha);
  const top = rules.sharpenEdge(rules.garmentMask(labels, w, h, [rules.CLOTHES.upper]), fine, w, h, EDGE_BAND_PX);
  const hidden = rules.hiddenMask(labels, top, w, h);
  const verdict = rules.decide(top, hidden, labels, w, h);
  if (verdict.kind !== 'ok') {
    const answer: ModelPhotoCut = verdict.kind === 'none' ? { ok: false, reason: 'no-top' } : { ok: false, reason: 'refused', pct: verdict.pct };
    await writeFile(refused, JSON.stringify(answer));
    return answer;
  }

  const whole = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) whole[i] = top[i] || hidden[i] ? 1 : 0;
  if (hidden.some(Boolean)) {
    await inpaint(tools, lama, lamaFile, rgb, crops.fabricContext(rgb, top, w, h), grow(hidden, whole, w, h, fringePx(top, w, h)), w, h, crops);
  }

  const wholeAlpha = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) wholeAlpha[i] = whole[i] ? 255 : 0;
  const cut = await finishCutOut(tools, rgb, wholeAlpha, w, h, dir, load);
  await writeFile(points, JSON.stringify({ ...cut, source: 'model-photo', filledPct: verdict.pct }));
  return { ok: true, ...cut, filledPct: verdict.pct };
}
