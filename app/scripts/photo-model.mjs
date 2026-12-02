/**
 * The local ONNX models link-fit and `npm run photos` use, run with ONNX Runtime.
 * Nothing leaves the machine.
 *
 * Licences (checked 2026-11-19 and 2026-12-01; this is meant to become a commercial app):
 *  - BiRefNet code and weights: MIT (github.com/ZhengPeng7/BiRefNet; the
 *    onnx-community/BiRefNet_lite-ONNX model card says MIT).
 *  - SegFormer-B2 clothes (mattmdjaga/segformer_b2_clothes): MIT. Labels a worn
 *    photo per pixel (hair, face, arms, upper clothes, pants…); see clothes-model.mjs.
 *  - LaMa inpainting (Carve/LaMa-ONNX, an ONNX export of advimman/lama): Apache-2.0.
 *    Fills small parts of a top hidden by hair or hands; see inpaint-model.mjs.
 *  - onnxruntime-node: MIT.
 * Avoided: @imgly/background-removal (AGPL-3.0) and BRIA RMBG (non-commercial).
 *
 * Weights are downloaded on first use into app/.models/ (git-ignored), from a
 * pinned revision, and checked against a pinned SHA-256: BiRefNet 224 MB,
 * SegFormer 110 MB, LaMa 208 MB.
 */

import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import sharp from 'sharp';

const IMAGENET = { mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225] };

export const MODELS = {
  birefnet: {
    name: 'BiRefNet-lite (MIT)',
    url: 'https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx/model.onnx',
    sha256: '5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333',
    bytes: 224005088,
    /** The model sees the photo squashed to this square. */
    size: 1024,
    ...IMAGENET,
  },
  segformerClothes: {
    name: 'SegFormer-B2 clothes (MIT)',
    url: 'https://huggingface.co/mattmdjaga/segformer_b2_clothes/resolve/f6ac72992f938a1d0073fb5e5a06fd781f19f9a2/onnx/model.onnx',
    sha256: 'a93a8dac171b5c1fcc53632a8bfc180bfd9759ea69a3e207451bb07f76add54f',
    bytes: 110039290,
    size: 512,
    ...IMAGENET,
  },
  lama: {
    name: 'LaMa inpainting (Apache-2.0)',
    url: 'https://huggingface.co/Carve/LaMa-ONNX/resolve/c3c0c9e468934d62e79c329e35d82dd09ff8c444/lama_fp32.onnx',
    sha256: '1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6',
    bytes: 208044816,
    size: 512,
  },
};

/** BiRefNet, by its old name. */
export const MODEL = MODELS.birefnet;

async function sha256(file) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return hash.digest('hex');
}

/**
 * Download `spec`'s weights to `file` unless they're already there; a checksum
 * mismatch deletes the download and throws. `ensureModel(file)` alone means BiRefNet.
 */
export async function ensureModel(spec, file) {
  if (typeof spec === 'string') return ensureModel(MODELS.birefnet, spec);
  if (existsSync(file)) return file;
  await mkdir(dirname(file), { recursive: true });
  console.log(`Downloading ${spec.name}, ${Math.round(spec.bytes / 1e6)} MB, once, to ${file} …`);
  const res = await fetch(spec.url);
  if (!res.ok || !res.body) throw new Error(`Model download failed: HTTP ${res.status} from ${spec.url}`);
  const part = `${file}.part`;
  await pipeline(Readable.fromWeb(res.body), createWriteStream(part));
  const got = await sha256(part);
  if (got !== spec.sha256) {
    await rm(part);
    throw new Error(`Model checksum mismatch (got ${got}); not using it.`);
  }
  await rename(part, file);
  return file;
}

let session = null;

/**
 * Soft garment mask for an RGB image: one byte (0–255) per pixel, same size.
 * `rgb` is raw, 3 channels, w×h.
 */
export async function segment(modelFile, rgb, w, h) {
  // Imported here so the colour-only path never loads the native runtime.
  const ort = (await import('onnxruntime-node')).default;
  session ??= await ort.InferenceSession.create(modelFile);
  const N = MODEL.size;
  const small = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
    .resize(N, N, { fit: 'fill' })
    .raw()
    .toBuffer();
  const input = new Float32Array(3 * N * N);
  for (let i = 0; i < N * N; i++) {
    for (let c = 0; c < 3; c++) input[c * N * N + i] = (small[i * 3 + c] / 255 - MODEL.mean[c]) / MODEL.std[c];
  }
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, N, N]) });
  const logits = out[session.outputNames[0]].data;
  const mask = Buffer.alloc(N * N);
  for (let i = 0; i < N * N; i++) mask[i] = Math.round(255 / (1 + Math.exp(-logits[i])));
  // extractChannel: sharp widens a one-channel image to RGB unless told otherwise.
  return sharp(mask, { raw: { width: N, height: N, channels: 1 } })
    .resize(w, h, { fit: 'fill' })
    .extractChannel(0)
    .raw()
    .toBuffer();
}
