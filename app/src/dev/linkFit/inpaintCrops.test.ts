import { describe, expect, it } from 'vitest';
import { CONTEXT_PX, fabricContext, inpaintCrops } from './inpaintCrops';

type Box = { left: number; top: number; width: number; height: number };

function blobs(w: number, h: number, boxes: Box[]): Uint8Array {
  const mask = new Uint8Array(w * h);
  for (const b of boxes) {
    for (let y = b.top; y < b.top + b.height; y++) for (let x = b.left; x < b.left + b.width; x++) mask[y * w + x] = 1;
  }
  return mask;
}

/** Every hidden pixel sits in some crop with CONTEXT_PX around it (or the image's edge). */
function coversWithContext(mask: Uint8Array, w: number, h: number, crops: Box[]) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      const ok = crops.some(
        (c) =>
          (x - c.left >= CONTEXT_PX || c.left === 0) &&
          (c.left + c.width - 1 - x >= CONTEXT_PX || c.left + c.width === w) &&
          (y - c.top >= CONTEXT_PX || c.top === 0) &&
          (c.top + c.height - 1 - y >= CONTEXT_PX || c.top + c.height === h),
      );
      if (!ok) return false;
    }
  }
  return true;
}

describe('inpaintCrops', () => {
  it('gives 24 px of context', () => {
    expect(CONTEXT_PX).toBe(24);
  });

  it('puts one small blob in one 512 box with room around it', () => {
    const [w, h] = [2000, 2400];
    const mask = blobs(w, h, [{ left: 1000, top: 1200, width: 20, height: 20 }]);
    const crops = inpaintCrops(mask, w, h);
    expect(crops).toHaveLength(1);
    const c = crops[0]!;
    expect([c.width, c.height]).toEqual([512, 512]);
    expect(c.left).toBeLessThanOrEqual(1000 - 24);
    expect(c.left + c.width).toBeGreaterThanOrEqual(1020 + 24);
    expect(c.top).toBeLessThanOrEqual(1200 - 24);
    expect(c.top + c.height).toBeGreaterThanOrEqual(1220 + 24);
  });

  it('shares one box between two blobs 100 px apart', () => {
    const [w, h] = [2000, 2400];
    const mask = blobs(w, h, [
      { left: 1000, top: 1200, width: 20, height: 20 },
      { left: 1120, top: 1200, width: 20, height: 20 },
    ]);
    const crops = inpaintCrops(mask, w, h);
    expect(crops).toHaveLength(1);
    expect(coversWithContext(mask, w, h, crops)).toBe(true);
  });

  it('gives two blobs 1500 px apart a box each', () => {
    const [w, h] = [2000, 2400];
    const mask = blobs(w, h, [
      { left: 200, top: 300, width: 20, height: 20 },
      { left: 1720, top: 300, width: 20, height: 20 },
    ]);
    const crops = inpaintCrops(mask, w, h);
    expect(crops).toHaveLength(2);
    expect(coversWithContext(mask, w, h, crops)).toBe(true);
  });

  it('uses the whole image when it is smaller than a box', () => {
    const mask = blobs(400, 500, [{ left: 100, top: 100, width: 20, height: 20 }]);
    expect(inpaintCrops(mask, 400, 500)).toEqual([{ left: 0, top: 0, width: 400, height: 500 }]);
  });

  it('tiles a hidden area too big for one box, every pixel with context', () => {
    const [w, h] = [2000, 2400];
    const mask = blobs(w, h, [{ left: 300, top: 400, width: 900, height: 150 }]);
    const crops = inpaintCrops(mask, w, h);
    expect(crops.length).toBeGreaterThan(1);
    for (const c of crops) expect([c.width, c.height]).toEqual([512, 512]);
    expect(coversWithContext(mask, w, h, crops)).toBe(true);
  });

  it('asks for nothing when nothing is hidden', () => {
    expect(inpaintCrops(new Uint8Array(100 * 100), 100, 100)).toEqual([]);
  });
});

describe('fabricContext', () => {
  it("paints everything outside the top in the top's median colour, so hair next to it isn't copied in", () => {
    // 4×1: two fabric pixels, then hair, then background.
    const rgb = Uint8Array.from([200, 10, 10, 210, 20, 20, 30, 20, 10, 250, 250, 250]);
    const top = new Uint8Array([1, 1, 0, 0]);
    const out = fabricContext(rgb, top, 4, 1);
    expect(Array.from(out)).toEqual([200, 10, 10, 210, 20, 20, 210, 20, 20, 210, 20, 20]);
    expect(Array.from(rgb.subarray(6, 9))).toEqual([30, 20, 10]); // the photo itself is untouched
  });
});
