import { describe, expect, it } from 'vitest';
import type { SeedGarment } from '@choudo/core/domain/garments/types';
import { blockedText, CUT_TOP_BUTTON, CUTTING_TOP, cutLabel, droppedReasonLabel, filledLine, LOCAL_MODEL_OFF, localModelFailed, NO_CHART, NO_FLAT_PHOTO, NO_PHOTO_LENGTH, NO_TOP, NOT_A_PRODUCT, NOT_ALONE_PHOTO, photoCredit, readByLabel, shapeLabel, sizeGuideTriedLine, tooHidden } from './labels';

const withTier = (tier: 'D' | 'F', brand: string) => ({ brand, source: { placeholder: false, tier } }) as unknown as SeedGarment;

describe('labels', () => {
  it('says where the shape came from, exactly', () => {
    expect(shapeLabel(withTier('D', 'Uniqlo'))).toBe('Measured by Uniqlo');
    expect(shapeLabel(withTier('F', 'Princess Polly'))).toBe("Estimated from Princess Polly's body chart");
  });

  it('says what the garment is drawn as', () => {
    expect(cutLabel({ type: 'tee', sleeve: 'short' })).toBe('Tee, short sleeves');
    expect(cutLabel({ type: 'long-sleeve-tee', sleeve: 'long', neckline: 'v' })).toBe('Long sleeve tee, long sleeves, v neck');
    expect(cutLabel({ type: 'tee', sleeve: 'none', neckline: 'halter' })).toBe('Tee, halter, no sleeves');
  });

  it('credits the photo and names a block, exactly', () => {
    expect(photoCredit('Uniqlo')).toBe('Photo: Uniqlo, shown unchanged');
    expect(blockedText('zara.com')).toBe('Blocked by zara.com');
  });

  it('keeps the fixed lines word for word', () => {
    expect(NO_FLAT_PHOTO).toBe('No shirt-alone photo for this colour (step b will redraw one).');
    expect(NO_PHOTO_LENGTH).toBe('Length estimated without a photo; no sleeve estimate.');
    expect(NOT_A_PRODUCT).toBe("Couldn't find a product on this page");
  });

  it('says who read the page, exactly', () => {
    expect(readByLabel('code')).toBe('Read by code');
    expect(readByLabel('uniqlo')).toBe("Read by Choudo's Uniqlo reader");
    expect(readByLabel('zara')).toBe("Read by Choudo's Zara reader");
    expect(readByLabel('local-model')).toBe('Read by the local model (numbers not used)');
    expect(readByLabel('claude-saved')).toBe('Read by Claude (saved before the free reader)');
  });

  it('keeps the free-reader lines word for word', () => {
    expect(LOCAL_MODEL_OFF).toBe("Local model off (Ollama isn't running)");
    expect(NOT_ALONE_PHOTO).toBe("This photo isn't the shirt by itself, so it isn't warped (step b will redraw one).");
    expect(NO_CHART).toBe('No size chart found on this page.');
  });

  it('lists the size-guide buttons tried, each kept or not', () => {
    expect(sizeGuideTriedLine([{ text: 'Related items', kept: false }, { text: 'Size Guide', kept: true }])).toBe(
      'Size-guide buttons tried: Related items (not a size guide), Size Guide (size guide)',
    );
  });

  it('says why a value was dropped, in words', () => {
    expect(droppedReasonLabel('read-by-model')).toBe('Dropped: read by the local model, not checked against the page');
    expect(droppedReasonLabel('not-in-page')).toBe('not found in the page');
    expect(droppedReasonLabel('no-source')).toBe('no source given');
    expect(droppedReasonLabel('not-a-number')).toBe('not a number');
  });

  it('says the local model failed, and why when it knows', () => {
    expect(localModelFailed('The local model answered 400')).toBe('Local model failed (The local model answered 400), so this is what code read alone.');
    expect(localModelFailed(undefined)).toBe('Local model failed, so this is what code read alone.');
  });

  it('says why a model photo was refused, exactly', () => {
    expect(tooHidden(31.2)).toBe('Too much of the top is hidden in this photo (31% would be filled in). Pick another photo.');
    expect(NO_TOP).toBe('No top found in this photo.');
  });

  it('names the model-photo cut and how much of the top was filled in, exactly', () => {
    expect(CUT_TOP_BUTTON).toBe('Cut the top out of this photo');
    expect(CUTTING_TOP).toBe('Cutting out the top… (first time: downloading two models, ~320 MB)');
    expect(filledLine(6.4)).toBe('Filled in: 6% (hidden by hair or hands)');
    expect(filledLine(0)).toBe('Filled in: none');
    expect(filledLine(0.3)).toBe('Filled in: none');
  });
});
