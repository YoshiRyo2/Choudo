import { describe, expect, it } from 'vitest';
import { TOP_LANDMARKS } from '@choudo/core/domain/garments/types';
import { completePoints, fallbackPoints, galleryFor, pickPhoto } from './gallery';
import { garmentRead } from './testReads';

const read = garmentRead({
  colours: [
    { name: 'Black', photoUrls: ['https://i/black-1.jpg', 'https://i/black-2.jpg'] },
    { name: 'White', photoUrls: [] },
  ],
  photos: [
    { url: 'https://i/black-worn.jpg', shows: 'worn', view: 'front', colour: 'Black' },
    { url: 'https://i/black-back.jpg', shows: 'shirt-alone', view: 'back', colour: 'black' },
    { url: 'https://i/black-flat.jpg', shows: 'shirt-alone', view: 'front', colour: 'Black' },
    { url: 'https://i/white-worn.jpg', shows: 'worn', view: 'front', colour: 'White' },
  ],
});

describe('pickPhoto', () => {
  it('prefers a shirt-alone front photo of the colour', () => {
    expect(pickPhoto(read, 'Black')).toBe('https://i/black-flat.jpg');
  });

  it('is null when the colour has no shirt-alone photo', () => {
    expect(pickPhoto(read, 'White')).toBeNull();
  });

  it('takes a shirt-alone back photo when there is no front one', () => {
    const backOnly = { ...read, photos: read.photos.filter((p) => p.url !== 'https://i/black-flat.jpg') };
    expect(pickPhoto(backOnly, 'Black')).toBe('https://i/black-back.jpg');
  });

  it('counts a photo with no colour for any colour', () => {
    const plain = { ...read, photos: [{ url: 'https://i/flat.jpg', shows: 'shirt-alone' as const, view: 'front' as const, colour: null }] };
    expect(pickPhoto(plain, 'White')).toBe('https://i/flat.jpg');
  });
});

describe('galleryFor', () => {
  it('lists the colour\'s photos first, without repeats', () => {
    expect(galleryFor(read, [], 'Black')).toEqual([
      'https://i/black-1.jpg',
      'https://i/black-2.jpg',
      'https://i/black-worn.jpg',
      'https://i/black-back.jpg',
      'https://i/black-flat.jpg',
    ]);
  });

  it('falls back to every photo on the page when the colour has none', () => {
    const bare = { ...read, photos: [] };
    expect(galleryFor(bare, ['https://i/a.jpg'], 'White')).toEqual(['https://i/a.jpg']);
  });
});

describe('points', () => {
  it('lays out all 13 points inside the photo when none were guessed', () => {
    const p = fallbackPoints(200, 300);
    expect(Object.keys(p).sort()).toEqual([...TOP_LANDMARKS].sort());
    expect(Object.values(p).every((xy) => xy.x > 0 && xy.x < 200 && xy.y > 0 && xy.y < 300)).toBe(true);
  });

  it('is complete only with every point', () => {
    const p = fallbackPoints(200, 300);
    expect(completePoints(p)).toBe(true);
    const { hemLeft: _, ...missing } = p;
    expect(completePoints(missing)).toBe(false);
  });
});
