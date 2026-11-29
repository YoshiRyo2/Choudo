import { describe, expect, it } from 'vitest';
import { SHOP_KEYS, shopKey } from './shopKey';

/** One real-looking host per key. */
const HOSTS: Record<(typeof SHOP_KEYS)[number], string> = {
  princesspolly: 'us.princesspolly.com',
  edikted: 'edikted.com',
  aritzia: 'www.aritzia.com',
  hm: 'www2.hm.com',
  shein: 'us.shein.com',
  gap: 'www.gap.com',
  urbanoutfitters: 'www.urbanoutfitters.com',
  abercrombie: 'www.abercrombie.com',
  hollister: 'www.hollisterco.com',
  ae: 'www.ae.com',
  asos: 'www.asos.com',
  revolve: 'www.revolve.com',
  fashionnova: 'www.fashionnova.com',
  prettylittlething: 'www.prettylittlething.us',
  brandymelville: 'us.brandymelville.com',
  skims: 'skims.com',
  lululemon: 'shop.lululemon.com',
  garage: 'www.garageclothing.com',
  freepeople: 'www.freepeople.com',
  reformation: 'www.thereformation.com',
  mango: 'shop.mango.com',
  stradivarius: 'www.stradivarius.com',
  bershka: 'www.bershka.com',
  pullandbear: 'www.pullandbear.com',
  amazon: 'www.amazon.com',
  zara: 'www.zara.com',
  'uniqlo-other': 'www.uniqlo.com',
  other: 'www.example.com',
};

describe('shopKey', () => {
  it('knows the fixed list, other last', () => {
    expect(SHOP_KEYS).toEqual(Object.keys(HOSTS));
    expect(SHOP_KEYS.at(-1)).toBe('other');
  });

  it.each(Object.entries(HOSTS))('%s ← %s', (key, host) => {
    expect(shopKey(host)).toBe(key);
  });

  it('matches the domain itself and any subdomain, any case, with a trailing dot', () => {
    expect(shopKey('princesspolly.com')).toBe('princesspolly');
    expect(shopKey('US.PrincessPolly.com')).toBe('princesspolly');
    expect(shopKey('hm.com.')).toBe('hm');
    expect(shopKey('m.zara.com')).toBe('zara');
  });

  it('never matches a look-alike that only ends with the same letters', () => {
    expect(shopKey('notgap.com')).toBe('other');
    expect(shopKey('fakehm.com')).toBe('other');
    expect(shopKey('princesspolly.com.evil.example')).toBe('other');
    expect(shopKey('zara.co.uk')).toBe('other');
  });

  it('only ever returns a key from the list, never the host', () => {
    for (const host of [...Object.values(HOSTS), 'shop.example.org', 'a.b.c.d']) {
      const key = shopKey(host);
      expect(SHOP_KEYS).toContain(key);
      expect(key).not.toContain('.');
    }
  });
});
