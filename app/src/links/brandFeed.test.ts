import { expect, it } from 'vitest';
import { withShownPhotos } from './brandFeed';
import { BRAND_FEED_ON_WEB } from './service';

it('the public site’s brand cards are off until affiliate approval', () => {
  expect(BRAND_FEED_ON_WEB).toBe(false);
});

it('shows photos from the brands’ image hosts only, and no product without one', () => {
  const ok = 'https://cdn.shopify.com/s/files/a.jpg';
  const products = [
    { id: 'a', photos: ['https://evil.test/cdn.shopify.com/a.jpg', ok, 'http://cdn.shopify.com/b.jpg'] },
    { id: 'b', photos: ['https://cdn.shopify.com.evil.test/a.jpg'] },
  ];
  expect(withShownPhotos(products)).toEqual([{ id: 'a', photos: [ok] }]);
});
