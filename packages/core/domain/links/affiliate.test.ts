import { describe, expect, it } from 'vitest';

import { AFFILIATE_PROGRAMS, affiliateUrl, isValidProgram, taggedBrands, type AffiliateProgram } from './affiliate';
import { BRAND_KEYS, type BrandKey } from './bodyCharts';
import { earnsCommission, outboundUrl } from './brandProducts';

const PAGE = 'https://edikted.com/products/darin-button-up-top?variant=1';
const none = Object.fromEntries(BRAND_KEYS.map((b) => [b, null])) as Record<BrandKey, AffiliateProgram | null>;

describe('affiliate programs', () => {
  it('every brand is listed, and none is tagged until a network approves it', () => {
    expect(Object.keys(AFFILIATE_PROGRAMS).sort()).toEqual([...BRAND_KEYS].sort());
    expect(taggedBrands()).toEqual([]);
  });

  it('builds Awin and Rakuten deep links with the page as the destination', () => {
    expect(affiliateUrl({ network: 'awin', publisherId: '123456', advertiserId: '98765' }, PAGE)).toBe(
      'https://www.awin1.com/cread.php?awinmid=98765&awinaffid=123456&ued=https%3A%2F%2Fedikted.com%2Fproducts%2Fdarin-button-up-top%3Fvariant%3D1',
    );
    expect(affiliateUrl({ network: 'rakuten', publisherId: 'AbC-1_x', advertiserId: '44556' }, PAGE)).toBe(
      'https://click.linksynergy.com/deeplink?id=AbC-1_x&mid=44556&murl=https%3A%2F%2Fedikted.com%2Fproducts%2Fdarin-button-up-top%3Fvariant%3D1',
    );
  });

  it('refuses IDs that aren’t IDs', () => {
    expect(isValidProgram({ network: 'awin', publisherId: '123', advertiserId: '45' })).toBe(true);
    expect(isValidProgram({ network: 'awin', publisherId: '', advertiserId: '45' })).toBe(false);
    expect(isValidProgram({ network: 'awin', publisherId: '1&x=2', advertiserId: '45' })).toBe(false);
  });
});

describe('outboundUrl and earnsCommission', () => {
  const product = { url: PAGE, chartKey: 'edikted' as const };
  const pp = { url: 'https://us.princesspolly.com/products/x', chartKey: 'princesspolly-letters' as const };

  it('today: the brand’s own page, and no commission line', () => {
    expect(outboundUrl(product)).toBe(PAGE);
    expect(earnsCommission(product)).toBe(false);
  });

  it('once a brand is approved: its links go through the network, by brand (any of its charts)', () => {
    const programs = { ...none, princesspolly: { network: 'rakuten', publisherId: 'P1', advertiserId: '777' } } as const;
    expect(outboundUrl(pp, programs)).toBe('https://click.linksynergy.com/deeplink?id=P1&mid=777&murl=https%3A%2F%2Fus.princesspolly.com%2Fproducts%2Fx');
    expect(earnsCommission(pp, programs)).toBe(true);
    expect(outboundUrl(product, programs)).toBe(PAGE);
    expect(earnsCommission(product, programs)).toBe(false);
    expect(taggedBrands(programs)).toEqual(['princesspolly']);
  });

  it('a program with a bad ID leaves the link untagged', () => {
    const programs = { ...none, edikted: { network: 'awin', publisherId: '', advertiserId: '1' } } as const;
    expect(outboundUrl(product, programs)).toBe(PAGE);
    expect(earnsCommission(product, programs)).toBe(false);
    expect(taggedBrands(programs)).toEqual([]);
  });
});
