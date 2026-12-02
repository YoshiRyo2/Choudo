import { describe, expect, it } from 'vitest';
import { CLOTHES, decide, FILL_MAX, filledOutline, filledShare, garmentMask, hiddenMask, sharpenEdge } from './modelPhotoMask';

const W = 100;
const H = 140;
const HAIR = 2;
const UPPER = 4;
const PANTS = 6;
const LEFT_ARM = 14;
const RIGHT_ARM = 15;

/** Paint label `v` on the box x0..x1, y0..y1 (inclusive). */
function paint(labels: Uint8Array, x0: number, y0: number, x1: number, y1: number, v: number) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) labels[y * W + x] = v;
}

/** A tee: torso x 30..69, y 20..99; sleeves x 18..29 and 70..81, y 20..44. 3,800 cells. */
function tee(): Uint8Array {
  const labels = new Uint8Array(W * H);
  paint(labels, 30, 20, 69, 99, UPPER);
  paint(labels, 18, 20, 29, 44, UPPER);
  paint(labels, 70, 20, 81, 44, UPPER);
  return labels;
}
const TEE_CELLS = 3800;

const count = (mask: Uint8Array) => mask.reduce((n, v) => n + (v ? 1 : 0), 0);
const at = (mask: Uint8Array, x: number, y: number) => mask[y * W + x];

function run(labels: Uint8Array) {
  const garment = garmentMask(labels, W, H, [CLOTHES.upper]);
  const hidden = hiddenMask(labels, garment, W, H);
  return { garment, hidden, verdict: decide(garment, hidden) };
}

describe('garmentMask', () => {
  it('keeps the top and only the top', () => {
    const { garment } = run(tee());
    expect(count(garment)).toBe(TEE_CELLS);
  });

  it('keeps only the largest piece', () => {
    const labels = tee();
    paint(labels, 0, 130, 3, 133, UPPER); // a stray patch
    expect(count(garmentMask(labels, W, H, [UPPER]))).toBe(TEE_CELLS);
  });

  it('fills a small hole the model missed, but never a hand', () => {
    const labels = tee();
    paint(labels, 45, 70, 47, 72, 0); // a print read as background
    paint(labels, 55, 80, 58, 83, LEFT_ARM); // a hand on the stomach
    const garment = garmentMask(labels, W, H, [UPPER]);
    expect(at(garment, 46, 71)).toBe(1);
    expect(at(garment, 56, 81)).toBe(0);
  });
});

describe('filledOutline', () => {
  it('is a small close, never a convex hull: the gap under a sleeve stays open', () => {
    const outline = filledOutline(garmentMask(tee(), W, H, [UPPER]), W, H);
    expect(at(outline, 24, 60)).toBe(0); // under the left sleeve, beside the torso
    expect(at(outline, 50, 60)).toBe(1);
  });
});

describe('hiddenMask and decide', () => {
  it('arms hanging beside the torso with a 6-px gap are not hidden', () => {
    const labels = tee();
    paint(labels, 18, 45, 23, 110, LEFT_ARM); // gap x 24..29
    paint(labels, 76, 45, 81, 110, RIGHT_ARM); // gap x 70..75
    const { hidden, verdict } = run(labels);
    expect(count(hidden)).toBe(0);
    expect(verdict).toEqual({ kind: 'ok', pct: 0 });
  });

  it('hair over one shoulder covering 8% is filled in, and allowed', () => {
    const labels = tee();
    paint(labels, 33, 0, 40, 57, HAIR); // 8 wide; 38 rows over the shirt = 304 cells
    const { hidden, verdict } = run(labels);
    expect(count(hidden)).toBe(304);
    expect(verdict.kind).toBe('ok');
    if (verdict.kind === 'none') throw new Error('expected a top');
    expect(verdict.pct).toBeGreaterThan(7.5);
    expect(verdict.pct).toBeLessThan(8.5);
  });

  it('hair over both shoulders covering 20% is refused with its %', () => {
    const labels = tee();
    paint(labels, 32, 0, 40, 61, HAIR); // 9 × 42 over the shirt
    paint(labels, 59, 0, 67, 61, HAIR);
    const { verdict } = run(labels);
    expect(verdict.kind).toBe('refuse');
    if (verdict.kind === 'none') throw new Error('expected a top');
    expect(verdict.pct).toBeGreaterThan(19.5);
    expect(verdict.pct).toBeLessThan(20.5);
    expect(verdict.pct / 100).toBeGreaterThan(FILL_MAX);
  });

  it('a crop top: the pants and bare midriff are neither top nor hidden', () => {
    const labels = new Uint8Array(W * H);
    paint(labels, 30, 20, 69, 59, UPPER);
    paint(labels, 18, 20, 29, 40, UPPER);
    paint(labels, 70, 20, 81, 40, UPPER);
    // Midriff y 60..74 stays background (0); jeans below.
    paint(labels, 30, 75, 69, 139, PANTS);
    const { garment, hidden, verdict } = run(labels);
    expect(at(garment, 50, 100)).toBe(0);
    expect(at(garment, 50, 65)).toBe(0);
    expect(count(hidden)).toBe(0);
    expect(verdict).toEqual({ kind: 'ok', pct: 0 });
  });

  it('an arm crossing in front of the torso is hidden inside the tee only', () => {
    const labels = tee();
    paint(labels, 10, 60, 55, 67, LEFT_ARM);
    const { hidden, verdict } = run(labels);
    expect(at(hidden, 40, 63)).toBe(1);
    expect(at(hidden, 20, 63)).toBe(0);
    expect(at(hidden, 29, 63)).toBe(0);
    expect(count(hidden)).toBe(26 * 8);
    expect(verdict.kind).toBe('ok');
  });

  it('a neck opening (face label) is never filled in', () => {
    const labels = tee();
    paint(labels, 46, 20, 53, 25, 11); // 8 wide, 6 deep: wider than the small close, narrower than the bridge
    const { hidden, verdict } = run(labels);
    expect(count(hidden)).toBe(0);
    expect(verdict).toEqual({ kind: 'ok', pct: 0 });
  });

  it('a photo with no top says so', () => {
    const labels = new Uint8Array(W * H);
    paint(labels, 30, 20, 69, 99, 7); // a dress
    const { verdict } = run(labels);
    expect(verdict).toEqual({ kind: 'none' });
  });
});

describe('filledShare', () => {
  it('is hidden over garment plus hidden, and 0 when both are empty', () => {
    const g = new Uint8Array([1, 1, 1, 0]);
    const h = new Uint8Array([0, 0, 0, 1]);
    expect(filledShare(g, h)).toBe(0.25);
    expect(filledShare(new Uint8Array(4), new Uint8Array(4))).toBe(0);
  });
});

describe('sharpenEdge', () => {
  it('drops a border cell the fine mask lacks and keeps an interior one', () => {
    const garment = garmentMask(tee(), W, H, [UPPER]);
    const fine = Uint8Array.from(garment);
    fine[20 * W + 50] = 0; // top edge of the torso
    fine[60 * W + 50] = 0; // deep inside
    const sharp = sharpenEdge(garment, fine, W, H, 6);
    expect(at(sharp, 50, 20)).toBe(0);
    expect(at(sharp, 50, 60)).toBe(1);
    expect(count(sharp)).toBe(TEE_CELLS - 1);
  });
});
