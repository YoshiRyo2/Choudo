import { expect, it } from 'vitest';
import { BRAND_PRODUCTS } from './brandFeed';
import { BRAND_FEED_ON_WEB } from './service';

it('the public site’s brand cards are off until affiliate approval', () => {
  expect(BRAND_FEED_ON_WEB).toBe(false);
});

it('every product says when its prices were read', () => {
  expect(BRAND_PRODUCTS.length).toBeGreaterThan(0);
  expect(BRAND_PRODUCTS.filter((p) => !/^\d{4}-\d{2}-\d{2}$/.test(p.checkedOn ?? ''))).toEqual([]);
});
