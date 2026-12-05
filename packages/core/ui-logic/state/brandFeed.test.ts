import { expect, it } from 'vitest';
import { BRAND_IMAGE_HOSTS, withShownPhotos } from './brandFeed';

it('brand photos come from Shopify’s image host only', () => {
  expect(BRAND_IMAGE_HOSTS).toEqual(['cdn.shopify.com']);
});

it('shows photos from the brands’ image hosts only, and no product without one', () => {
  const ok = 'https://cdn.shopify.com/s/files/a.jpg';
  const products = [
    { id: 'a', photos: ['https://evil.test/cdn.shopify.com/a.jpg', ok, 'http://cdn.shopify.com/b.jpg'] },
    { id: 'b', photos: ['https://cdn.shopify.com.evil.test/a.jpg'] },
  ];
  expect(withShownPhotos(products)).toEqual([{ id: 'a', photos: [ok] }]);
});
