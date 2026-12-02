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
  return { garment, hidden, verdict: decide(garment, hidden, labels, W, H) };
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

describe('a top split or widely covered (review findings)', () => {
  it('a forearm right across the waist joins the two halves and is filled in', () => {
    const labels = tee();
    paint(labels, 10, 60, 90, 67, LEFT_ARM); // 8 rows, the whole torso width
    const { garment, hidden, verdict } = run(labels);
    expect(at(garment, 50, 80)).toBe(1); // the tee below the arm is kept
    expect(at(hidden, 50, 63)).toBe(1);
    expect(verdict.kind).toBe('ok');
    if (verdict.kind === 'none') throw new Error('expected a top');
    expect(verdict.pct).toBeGreaterThan(8);
    expect(verdict.pct).toBeLessThan(9); // 40 × 8 of 3,800
  });

  it('long hair down one side past the hem is counted, and refused when it is too much', () => {
    const labels = tee();
    paint(labels, 36, 0, 44, 120, HAIR); // 9 wide, over all 80 rows of the torso
    const { verdict } = run(labels);
    expect(verdict.kind).toBe('refuse');
    if (verdict.kind === 'none') throw new Error('expected a top');
    expect(verdict.pct).toBeGreaterThan(18);
    expect(verdict.pct).toBeLessThan(20); // 720 of 3,800
  });

  it('a piece of the top cut off by something too wide to bridge is refused, never dropped quietly', () => {
    const labels = tee();
    paint(labels, 10, 60, 90, 89, LEFT_ARM); // 30 rows: wider than the arms' bridge
    expect(run(labels).verdict.kind).toBe('refuse');
  });

  it('a dress bodice read as upper clothes is not a top', () => {
    const labels = new Uint8Array(W * H);
    paint(labels, 30, 20, 69, 49, UPPER);
    paint(labels, 18, 20, 29, 40, UPPER);
    paint(labels, 70, 20, 81, 40, UPPER);
    paint(labels, 26, 50, 73, 130, CLOTHES.dress);
    expect(run(labels).verdict).toEqual({ kind: 'none' });
  });

  it('a top tucked into a skirt is still a top', () => {
    const labels = tee();
    paint(labels, 28, 100, 71, 139, CLOTHES.skirt);
    expect(run(labels).verdict).toEqual({ kind: 'ok', pct: 0 });
  });

  describe('at a real photo size', () => {
    const BW = 1000;
    const BH = 1400;
    const big = (): Uint8Array => {
      const labels = new Uint8Array(BW * BH);
      const box = (x0: number, y0: number, x1: number, y1: number, v: number) => {
        for (let y = y0; y <= y1; y++) labels.fill(v, y * BW + x0, y * BW + x1 + 1);
      };
      box(300, 200, 699, 999, UPPER); // torso 400 × 800
      box(180, 200, 299, 449, UPPER); // sleeves
      box(700, 200, 819, 449, UPPER);
      return Object.assign(labels, { box });
    };
    const bigRun = (labels: Uint8Array) => {
      const garment = garmentMask(labels, BW, BH, [UPPER]);
      const hidden = hiddenMask(labels, garment, BW, BH);
      return decide(garment, hidden, labels, BW, BH);
    };

    it('wide hair over both shoulders (19% of the height each) is refused', () => {
      const labels = big() as Uint8Array & { box: (a: number, b: number, c: number, d: number, v: number) => void };
      labels.box(320, 0, 469, 599, HAIR);
      labels.box(530, 0, 679, 599, HAIR);
      const verdict = bigRun(labels);
      expect(verdict.kind).toBe('refuse');
      if (verdict.kind === 'none') throw new Error('expected a top');
      expect(verdict.pct).toBeGreaterThan(30);
    });

    it('arms hanging beside the torso with a gap are still never hidden', () => {
      const labels = big() as Uint8Array & { box: (a: number, b: number, c: number, d: number, v: number) => void };
      labels.box(180, 450, 239, 1100, LEFT_ARM); // gap x 240..299
      labels.box(760, 450, 819, 1100, RIGHT_ARM);
      expect(bigRun(labels)).toEqual({ kind: 'ok', pct: 0 });
    });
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
