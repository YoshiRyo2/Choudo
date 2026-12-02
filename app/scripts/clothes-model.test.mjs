import { describe, expect, it } from 'vitest';
import { labelsFromLogits } from './clothes-model.mjs';

describe('labelsFromLogits', () => {
  it('upsamples the argmax label of each low-resolution cell', () => {
    // 2 classes × 2×2 cells, channel-first. Class 1 wins only in the top-right cell.
    const logits = new Float32Array([
      // class 0
      5, 0, 5, 5,
      // class 1
      0, 9, 0, 0,
    ]);
    const labels = labelsFromLogits(logits, 2, 2, 2, 4, 4);
    expect(Array.from(labels)).toEqual([
      0, 0, 1, 1,
      0, 0, 1, 1,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
  });

  it('handles an output size that is not a multiple of the logits grid', () => {
    // 2 classes, 1×3 cells: class 1 wins only in the middle cell. Pixel centres
    // of a 4-wide output fall at 0.375, 1.125, 1.875, 2.625 cells.
    const logits = new Float32Array([1, 0, 1, 0, 1, 0]);
    expect(Array.from(labelsFromLogits(logits, 2, 1, 3, 4, 1))).toEqual([0, 1, 1, 0]);
  });
});
