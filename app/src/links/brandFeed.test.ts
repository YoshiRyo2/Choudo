import { expect, it } from 'vitest';
import { BRAND_FEED_ON_WEB } from './service';

it('the public site’s brand cards are off until affiliate approval', () => {
  expect(BRAND_FEED_ON_WEB).toBe(false);
});
