/**
 * Where to run the inpainting model (LaMa, fixed 512×512) over a worn photo's
 * hidden pixels: boxes of `size` (or the whole image, when it's smaller) that
 * together hold every hidden pixel with CONTEXT_PX of photo around it. Nearby
 * hidden patches share a box; a patch too big for one is tiled.
 */

export type Crop = { left: number; top: number; width: number; height: number };

/** Photo kept around every hidden pixel, so the fill matches its surroundings. */
export const CONTEXT_PX = 24;

type Span = { x0: number; y0: number; x1: number; y1: number }; // inclusive

/** Bounding boxes of the 8-connected patches of `mask`. */
function patches(mask: Uint8Array, w: number, h: number): Span[] {
  const seen = new Uint8Array(w * h);
  const out: Span[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || seen[i]) continue;
    const s: Span = { x0: w, y0: h, x1: -1, y1: -1 };
    seen[i] = 1;
    stack.push(i);
    while (stack.length) {
      const k = stack.pop()!;
      const x = k % w;
      const y = (k - x) / w;
      if (x < s.x0) s.x0 = x;
      if (x > s.x1) s.x1 = x;
      if (y < s.y0) s.y0 = y;
      if (y > s.y1) s.y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (mask[j] && !seen[j]) {
            seen[j] = 1;
            stack.push(j);
          }
        }
      }
    }
    out.push(s);
  }
  return out;
}

const union = (a: Span, b: Span): Span => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

/** Starts of boxes of `side` along one axis covering lo..hi (with context already in it), within 0..n. */
function starts(lo: number, hi: number, side: number, n: number): number[] {
  const clamp = (s: number) => Math.max(0, Math.min(n - side, s));
  const span = hi - lo + 1;
  if (span <= side) return [clamp(Math.round((lo + hi + 1 - side) / 2))];
  const step = side - 2 * CONTEXT_PX;
  const out: number[] = [];
  for (let s = lo; s + side - 1 < hi; s += step) out.push(clamp(s));
  out.push(clamp(hi - side + 1));
  return [...new Set(out)];
}

export function inpaintCrops(hidden: Uint8Array, w: number, h: number, size = 512): Crop[] {
  const sw = Math.min(size, w);
  const sh = Math.min(size, h);
  const fits = (s: Span) => s.x1 - s.x0 + 1 <= sw && s.y1 - s.y0 + 1 <= sh;
  const withContext = (s: Span): Span => ({
    x0: Math.max(0, s.x0 - CONTEXT_PX),
    y0: Math.max(0, s.y0 - CONTEXT_PX),
    x1: Math.min(w - 1, s.x1 + CONTEXT_PX),
    y1: Math.min(h - 1, s.y1 + CONTEXT_PX),
  });

  const groups: Span[] = [];
  const big: Span[] = [];
  for (const p of patches(hidden, w, h).map(withContext)) {
    if (!fits(p)) {
      big.push(p);
      continue;
    }
    const i = groups.findIndex((g) => fits(union(g, p)));
    if (i >= 0) groups[i] = union(groups[i]!, p);
    else groups.push(p);
  }
  // Groups that grew may now fit together.
  for (let merged = true; merged; ) {
    merged = false;
    for (let i = 0; i < groups.length && !merged; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const u = union(groups[i]!, groups[j]!);
        if (fits(u)) {
          groups[i] = u;
          groups.splice(j, 1);
          merged = true;
          break;
        }
      }
    }
  }

  const crops: Crop[] = [];
  const add = (left: number, top: number) => {
    if (!crops.some((c) => c.left === left && c.top === top)) crops.push({ left, top, width: sw, height: sh });
  };
  for (const s of [...groups, ...big]) {
    for (const top of starts(s.y0, s.y1, sh, h)) for (const left of starts(s.x0, s.x1, sw, w)) add(left, top);
  }
  return crops;
}

/**
 * A copy of the w×h RGB photo for the inpainting model to read: the top as it is,
 * everything else (hair, skin, background) in the top's median colour, so the fill
 * continues the fabric and never the hair beside it. The photo is left untouched.
 */
export function fabricContext(rgb: Uint8Array, top: Uint8Array, w: number, h: number): Uint8Array {
  const values: number[][] = [[], [], []];
  for (let i = 0; i < w * h; i++) {
    if (!top[i]) continue;
    for (let c = 0; c < 3; c++) values[c]!.push(rgb[i * 3 + c]!);
  }
  const median = values.map((v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0);
  const out = Uint8Array.from(rgb);
  for (let i = 0; i < w * h; i++) {
    if (top[i]) continue;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = median[c]!;
  }
  return out;
}
