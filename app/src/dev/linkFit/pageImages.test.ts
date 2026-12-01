import { describe, expect, it } from 'vitest';
import { isDrawing, MAX_PAGE_IMAGES, productImages, sizeInUrl, type PageImage } from './pageImages';

const img = (url: string, width = 0, height = 0, fromJsonLd = false): PageImage => ({ url, width, height, fromJsonLd });

describe('isDrawing', () => {
  it('flags SVG and GIF by extension or format parameter', () => {
    expect(isDrawing('https://cdn.example/flags/au.svg')).toBe(true);
    expect(isDrawing('https://cdn.example/star.SVG?v=2')).toBe(true);
    expect(isDrawing('https://cdn.example/spinner.gif')).toBe(true);
    expect(isDrawing('https://cdn.example/img?id=1&format=svg')).toBe(true);
    expect(isDrawing('https://cdn.example/tee.jpg?width=1200')).toBe(false);
    expect(isDrawing('https://cdn.example/tee.webp')).toBe(false);
  });
});

describe('productImages', () => {
  it('drops drawings and small loaded pictures but keeps lazy ones of unknown size', () => {
    const urls = productImages([
      img('https://cdn.example/flag.svg'),
      img('https://cdn.example/flag-au.png', 24, 16),
      img('https://cdn.example/swatch.jpg', 60, 60),
      img('https://cdn.example/front.jpg', 1200, 1600),
      img('https://cdn.example/lazy.jpg'),
    ]);
    expect(urls).toEqual(['https://cdn.example/front.jpg', 'https://cdn.example/lazy.jpg']);
  });

  it("puts the JSON-LD product photos first, so a long page can't push them out", () => {
    const flags = Array.from({ length: MAX_PAGE_IMAGES + 5 }, (_, i) => img(`https://cdn.example/banner-${i}.jpg`, 800, 400));
    const urls = productImages([...flags, img('https://cdn.example/product.jpg', 0, 0, true)]);
    expect(urls[0]).toBe('https://cdn.example/product.jpg');
    expect(urls).toHaveLength(MAX_PAGE_IMAGES);
  });

  it('lists a picture once', () => {
    expect(productImages([img('https://cdn.example/a.jpg', 0, 0, true), img('https://cdn.example/a.jpg', 900, 900)])).toEqual(['https://cdn.example/a.jpg']);
  });
});

describe('sizeInUrl', () => {
  it("reads the size a lazy picture's link asks the CDN for", () => {
    expect(sizeInUrl('https://shop.example/cdn/shop/files/US-TOPS.jpg?format=pjpg&v=1&width=74')).toBe(74);
    expect(sizeInUrl('https://shop.example/a.jpg?crop=center&height=81&width=600')).toBe(81);
    expect(sizeInUrl('https://cdn.example/a.jpg?v=1&transform=resize=300x400')).toBe(300);
    expect(sizeInUrl('https://cdn.example/a.jpg?v=1')).toBeNull();
  });

  it('drops a lazy picture whose link asks for a thumbnail', () => {
    expect(productImages([img('https://shop.example/menu.jpg?width=74'), img('https://shop.example/tee.jpg?width=1200')])).toEqual(['https://shop.example/tee.jpg?width=1200']);
  });
});
