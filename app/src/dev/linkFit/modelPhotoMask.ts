/**
 * Pure mask rules for cutting a top out of a worn (model) photo. Input is a
 * clothes label per pixel (SegFormer-B2 clothes, scripts/clothes-model.mjs);
 * masks are Uint8Array w×h, 1 = in, row by row.
 *
 * The top is what's labelled upper-clothes. Where hair, a hand, a bag or a scarf
 * lies over it, the top is assumed to continue underneath ("hidden") and is
 * filled in by the inpainting model, if that's a small share of the top.
 * "Underneath" is decided by closing the top's outline with a square — a small
 * one for everything, a wider one for what lies over a top — never a convex hull,
 * so the gap between a hanging arm and the body, a bare midriff below a crop top
 * and the neck opening are never taken for hidden fabric.
 */

/** SegFormer clothes labels the cut-out looks at. */
export const CLOTHES = { upper: 4, dress: 7, skirt: 5, pants: 6 } as const;

/** Labels that can cover part of a top: hair, face, arms, bag, scarf, hat, sunglasses. */
export const HIDERS = [2, 11, 14, 15, 16, 17, 1, 3] as const;

/**
 * Of HIDERS, what lies over a top rather than above it may bridge a wider notch in
 * the outline, and joins pieces of the top it splits apart. Arms bridge a little
 * (an arm across the body), so one hanging beside it is never taken in; hair, a bag
 * or a scarf bridge a lot (a lock over a shoulder). Face, hat and sunglasses only
 * count inside the small close, so a neck opening is never filled.
 */
const ARMS = [14, 15] as const;
const HAIR_LIKE = [2, 16, 17] as const;
const OVER_TOP = [...ARMS, ...HAIR_LIKE] as const;

/** At most this share of the top may be filled in; more and the photo is refused. */
export const FILL_MAX = 0.15;

/** The small close's radius and the bridges', as shares of the top's height. */
const OUTLINE_SHARE = 0.02;
const ARM_BRIDGE_SHARE = 0.06;
const HAIR_BRIDGE_SHARE = 0.2;

/** A piece of the top the cut-out can't keep (cut off by something too wide to fill): over this share, refused. */
export const LOST_MAX = 0.02;
/** Dress next to the top, over this share of the top: it's a dress's bodice, not a top. */
const DRESS_SHARE = 0.5;
const DRESS = 7;

const NEIGHBOURS_4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const isIn = (list: readonly number[]) => {
  const set = new Uint8Array(256);
  for (const v of list) set[v] = 1;
  return (v: number) => set[v] === 1;
};

/** Keep only the biggest 4-connected piece. */
function largestRegion(mask: Uint8Array, w: number, h: number): Uint8Array {
  const label = new Int32Array(w * h);
  let best = 0;
  let bestCount = 0;
  let next = 0;
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || label[i]) continue;
    const id = ++next;
    let n = 0;
    label[i] = id;
    stack.push(i);
    while (stack.length) {
      const k = stack.pop()!;
      n++;
      const x = k % w;
      const y = (k - x) / w;
      for (const [dx, dy] of NEIGHBOURS_4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (mask[j] && !label[j]) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
    if (n > bestCount) {
      best = id;
      bestCount = n;
    }
  }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = best && label[i] === best ? 1 : 0;
  return out;
}

/** Background not connected to the image border becomes mask (scripts/photo-mask.mjs's fillHoles). */
function fillHoles(mask: Uint8Array, w: number, h: number): Uint8Array {
  const outside = new Uint8Array(w * h);
  const stack: number[] = [];
  const start = (i: number) => {
    if (!mask[i] && !outside[i]) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    start(x);
    start((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    start(y * w);
    start(y * w + w - 1);
  }
  while (stack.length) {
    const k = stack.pop()!;
    const x = k % w;
    const y = (k - x) / w;
    for (const [dx, dy] of NEIGHBOURS_4) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      start(ny * w + nx);
    }
  }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = outside[i] ? 0 : 1;
  return out;
}

/**
 * Chessboard distance from each cell to the nearest cell of `from` (0 on those).
 * Cells off the image count as `from` when `edgeIsFrom`.
 */
function chessDistance(from: Uint8Array, w: number, h: number, edgeIsFrom: boolean): Int32Array {
  const FAR = w + h;
  const d = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = from[i] ? 0 : FAR;
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? (edgeIsFrom ? 0 : FAR) : d[y * w + x]!);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i]!, get(x - 1, y) + 1, get(x - 1, y - 1) + 1, get(x, y - 1) + 1, get(x + 1, y - 1) + 1);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i]!, get(x + 1, y) + 1, get(x + 1, y + 1) + 1, get(x, y + 1) + 1, get(x - 1, y + 1) + 1);
    }
  }
  return d;
}

/** Morphological close with a (2r+1)-square, plus the mask itself. Off the image never erodes it. */
function close(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const grown = chessDistance(mask, w, h, false);
  const outsideGrown = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) outsideGrown[i] = grown[i]! > r ? 1 : 0;
  const back = chessDistance(outsideGrown, w, h, false);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = mask[i] || back[i]! > r ? 1 : 0;
  return out;
}

function boxHeight(mask: Uint8Array, w: number, h: number): number {
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (top < 0) top = y;
      bottom = y;
      break;
    }
  }
  return top < 0 ? 0 : bottom - top + 1;
}

const radius = (garment: Uint8Array, w: number, h: number, share: number) => Math.max(3, Math.round(share * boxHeight(garment, w, h)));

/** Cells of `within` 4-connected to `from` (which it includes). */
function reach(from: Uint8Array, within: Uint8Array, w: number, h: number): Uint8Array {
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (from[i]) {
      seen[i] = 1;
      stack.push(i);
    }
  }
  while (stack.length) {
    const k = stack.pop()!;
    const x = k % w;
    const y = (k - x) / w;
    for (const [dx, dy] of NEIGHBOURS_4) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (within[j] && !seen[j]) {
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  return seen;
}

const count = (mask: Uint8Array) => {
  let n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) n++;
  return n;
};

/**
 * Pixels labelled in `keep`: the largest connected piece and every piece joined to
 * it through hair, arms, a bag or a scarf (an arm across the waist splits a top in
 * two), with holes filled (a print the model missed) — except a hole that's hair,
 * a hand or the like, which is hidden, not fabric.
 */
export function garmentMask(labels: Uint8Array, w: number, h: number, keep: readonly number[]): Uint8Array {
  const kept = isIn(keep);
  const hider = isIn(HIDERS);
  const overTop = isIn(OVER_TOP);
  const raw = new Uint8Array(w * h);
  const joins = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    raw[i] = kept(labels[i]!) ? 1 : 0;
    joins[i] = raw[i] || overTop(labels[i]!) ? 1 : 0;
  }
  const joined = reach(largestRegion(raw, w, h), joins, w, h);
  const piece = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) piece[i] = raw[i] && joined[i] ? 1 : 0;
  const filled = fillHoles(piece, w, h);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = filled[i] && (piece[i] || !hider(labels[i]!)) ? 1 : 0;
  return out;
}

/** The top's outline: a small close (radius 2% of its height, at least 3 px), holes filled. Never a convex hull. */
export function filledOutline(garment: Uint8Array, w: number, h: number): Uint8Array {
  return fillHoles(close(garment, w, h, radius(garment, w, h, OUTLINE_SHARE)), w, h);
}

/**
 * Where the top is hidden: not the top, labelled in HIDERS, and inside the top's
 * filled outline — or inside a wider bridge: arms within 6% of the top's height (an
 * arm across it), hair, a bag or a scarf within 20% (a lock over a shoulder).
 */
export function hiddenMask(labels: Uint8Array, garment: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  if (!garment.some(Boolean)) return out;
  const hider = isIn(HIDERS);
  const arm = isIn(ARMS);
  const hairLike = isIn(HAIR_LIKE);
  const outline = filledOutline(garment, w, h);
  const bridge = (share: number) => fillHoles(close(garment, w, h, radius(garment, w, h, share)), w, h);
  const armBridge = bridge(ARM_BRIDGE_SHARE);
  const hairBridge = bridge(HAIR_BRIDGE_SHARE);
  for (let i = 0; i < w * h; i++) {
    if (garment[i]) continue;
    const label = labels[i]!;
    out[i] = (hider(label) && outline[i]) || (arm(label) && armBridge[i]) || (hairLike(label) && hairBridge[i]) ? 1 : 0;
  }
  return out;
}

/** hidden / (garment + hidden); 0 when both are empty. */
export function filledShare(garment: Uint8Array, hidden: Uint8Array): number {
  let g = 0;
  let n = 0;
  for (let i = 0; i < garment.length; i++) {
    if (garment[i]) g++;
    if (hidden[i]) n++;
  }
  return g + n ? n / (g + n) : 0;
}

/**
 * Within `bandPx` of the top's border, keep a pixel only where `fine` (the
 * background remover's mask) has it too; further in, the top is unchanged.
 */
export function sharpenEdge(garment: Uint8Array, fine: Uint8Array, w: number, h: number, bandPx: number): Uint8Array {
  const outside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) outside[i] = garment[i] ? 0 : 1;
  const depth = chessDistance(outside, w, h, true);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = garment[i] && (depth[i]! > bandPx || fine[i]) ? 1 : 0;
  return out;
}

export type Verdict = { kind: 'none' } | { kind: 'refuse'; pct: number } | { kind: 'ok'; pct: number };

/**
 * No top (nothing labelled top, or a dress's bodice); too much of it hidden or cut
 * off (over FILL_MAX, or a piece over LOST_MAX the cut-out can't keep); or fine,
 * with the % to be filled in. The cut-out keeps the largest piece of top plus
 * hidden, so a piece of top cut off from it counts as lost, and hidden pixels
 * cut off from it don't count at all.
 */
export function decide(garment: Uint8Array, hidden: Uint8Array, labels: Uint8Array, w: number, h: number): Verdict {
  const g = count(garment);
  if (!g) return { kind: 'none' };
  const dress = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) dress[i] = labels[i] === DRESS ? 1 : 0;
  const nextToTop = grownBy1(garment, w, h);
  const dressSeed = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) dressSeed[i] = dress[i] && nextToTop[i] ? 1 : 0;
  if (count(reach(dressSeed, dress, w, h)) > DRESS_SHARE * g) return { kind: 'none' };

  const whole = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) whole[i] = garment[i] || hidden[i] ? 1 : 0;
  const kept = largestRegion(whole, w, h);
  let lost = 0;
  let filled = 0;
  for (let i = 0; i < w * h; i++) {
    if (garment[i] && !kept[i]) lost++;
    if (hidden[i] && kept[i]) filled++;
  }
  const total = g + filled;
  const share = (filled + lost) / total;
  const pct = share * 100;
  return share > FILL_MAX || lost / total > LOST_MAX ? { kind: 'refuse', pct } : { kind: 'ok', pct };
}

/** `mask` and its 4-neighbours. */
function grownBy1(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = Uint8Array.from(mask);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (x > 0) out[y * w + x - 1] = 1;
      if (x < w - 1) out[y * w + x + 1] = 1;
      if (y > 0) out[(y - 1) * w + x] = 1;
      if (y < h - 1) out[(y + 1) * w + x] = 1;
    }
  }
  return out;
}
