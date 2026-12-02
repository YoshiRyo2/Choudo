/**
 * Clothes segmentation for a worn (model) photo: SegFormer-B2 trained on ATR
 * (mattmdjaga/segformer_b2_clothes, MIT), run locally with ONNX Runtime. Gives one
 * label per pixel:
 *   0 Background, 1 Hat, 2 Hair, 3 Sunglasses, 4 Upper-clothes, 5 Skirt, 6 Pants,
 *   7 Dress, 8 Belt, 9 Left-shoe, 10 Right-shoe, 11 Face, 12 Left-leg, 13 Right-leg,
 *   14 Left-arm, 15 Right-arm, 16 Bag, 17 Scarf.
 * The weights are pinned in photo-model.mjs (MODELS.segformerClothes).
 */

import sharp from 'sharp';
import { MODELS } from './photo-model.mjs';

/**
 * Per output pixel, the label whose logit is highest after bilinear upsampling of
 * the logits (pixel centres aligned, edges clamped) from lw×lh to w×h.
 * `logits` is channel-first: classes × lh × lw.
 */
export function labelsFromLogits(logits, classes, lh, lw, w, h) {
  const plane = lh * lw;
  // Per output column: the two source columns and the right one's weight.
  const x0 = new Int32Array(w), x1 = new Int32Array(w), fx = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const s = Math.min(lw - 1, Math.max(0, ((x + 0.5) * lw) / w - 0.5));
    x0[x] = Math.floor(s);
    x1[x] = Math.min(lw - 1, x0[x] + 1);
    fx[x] = s - x0[x];
  }
  const labels = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const s = Math.min(lh - 1, Math.max(0, ((y + 0.5) * lh) / h - 0.5));
    const y0 = Math.floor(s);
    const y1 = Math.min(lh - 1, y0 + 1);
    const fy = s - y0;
    for (let x = 0; x < w; x++) {
      const a = y0 * lw + x0[x], b = y0 * lw + x1[x], c = y1 * lw + x0[x], d = y1 * lw + x1[x];
      const wa = (1 - fx[x]) * (1 - fy), wb = fx[x] * (1 - fy), wc = (1 - fx[x]) * fy, wd = fx[x] * fy;
      let best = 0, bestValue = -Infinity;
      for (let k = 0; k < classes; k++) {
        const o = k * plane;
        const v = logits[o + a] * wa + logits[o + b] * wb + logits[o + c] * wc + logits[o + d] * wd;
        if (v > bestValue) { bestValue = v; best = k; }
      }
      labels[y * w + x] = best;
    }
  }
  return labels;
}

let session = null;

/** A label (0–17) per pixel for a raw RGB image, w×h. */
export async function segmentClothes(modelFile, rgb, w, h) {
  // Imported here so nothing loads the native runtime until a model photo is cut.
  const ort = (await import('onnxruntime-node')).default;
  session ??= await ort.InferenceSession.create(modelFile);
  const spec = MODELS.segformerClothes;
  const N = spec.size;
  const small = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
    .resize(N, N, { fit: 'fill' })
    .raw()
    .toBuffer();
  const input = new Float32Array(3 * N * N);
  for (let i = 0; i < N * N; i++) {
    for (let c = 0; c < 3; c++) input[c * N * N + i] = (small[i * 3 + c] / 255 - spec.mean[c]) / spec.std[c];
  }
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, N, N]) });
  const logits = out[session.outputNames[0]];
  const [, classes, lh, lw] = logits.dims;
  return labelsFromLogits(logits.data, classes, lh, lw, w, h);
}
