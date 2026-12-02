import { describe, expect, it } from 'vitest';
import { MODELS } from './photo-model.mjs';

describe('MODELS', () => {
  it('pins the SegFormer-B2 clothes model to its checked file', () => {
    expect(MODELS.segformerClothes.sha256).toBe('a93a8dac171b5c1fcc53632a8bfc180bfd9759ea69a3e207451bb07f76add54f');
    expect(MODELS.segformerClothes.bytes).toBe(110039290);
    expect(MODELS.segformerClothes.size).toBe(512);
  });

  it('pins LaMa to its checked file', () => {
    expect(MODELS.lama.sha256).toBe('1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6');
    expect(MODELS.lama.size).toBe(512);
  });

  it('downloads every model from a pinned 40-hex revision', () => {
    for (const spec of Object.values(MODELS)) {
      expect(spec.url).toMatch(/\/resolve\/[0-9a-f]{40}\//);
      expect(spec.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('keeps BiRefNet as it was', () => {
    expect(MODELS.birefnet.sha256).toBe('5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333');
    expect(MODELS.birefnet.size).toBe(1024);
  });
});
