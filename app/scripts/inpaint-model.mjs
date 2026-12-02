/**
 * Inpainting for the small parts of a top hidden by hair or hands: LaMa
 * (Carve/LaMa-ONNX, Apache-2.0), run locally with ONNX Runtime, at its fixed
 * 512×512. The weights are pinned in photo-model.mjs (MODELS.lama).
 */

import { MODELS } from './photo-model.mjs';

let session = null;

/**
 * Fill the masked pixels of a 512×512 raw RGB image. `mask512` has one byte per
 * pixel, non-zero = fill. Returns 512×512 raw RGB.
 */
export async function inpaint512(modelFile, rgb512, mask512) {
  const ort = (await import('onnxruntime-node')).default;
  session ??= await ort.InferenceSession.create(modelFile);
  const N = MODELS.lama.size;
  if (rgb512.length !== N * N * 3 || mask512.length !== N * N) throw new Error(`LaMa takes ${N}×${N} only`);
  const image = new Float32Array(3 * N * N);
  const mask = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    for (let c = 0; c < 3; c++) image[c * N * N + i] = rgb512[i * 3 + c] / 255;
    mask[i] = mask512[i] ? 1 : 0;
  }
  const out = await session.run({
    image: new ort.Tensor('float32', image, [1, 3, N, N]),
    mask: new ort.Tensor('float32', mask, [1, 1, N, N]),
  });
  const filled = out[session.outputNames[0]].data;
  const rgb = Buffer.alloc(N * N * 3);
  for (let i = 0; i < N * N; i++) {
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.max(0, Math.min(255, Math.round(filled[c * N * N + i])));
  }
  return rgb;
}
