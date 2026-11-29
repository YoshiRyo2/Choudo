/**
 * Which shop a link Choudo couldn't read is from, as one key from a fixed list, so the website can
 * count which brands people paste (`unsupported-<key>`) without ever sending the host or the link.
 * Pure, imports nothing.
 */

/** Shops Choudo can't read yet, each with its registrable domain(s). */
const SHOP_DOMAINS = {
  princesspolly: ['princesspolly.com'],
  edikted: ['edikted.com'],
  aritzia: ['aritzia.com'],
  hm: ['hm.com'],
  shein: ['shein.com'],
  gap: ['gap.com'],
  urbanoutfitters: ['urbanoutfitters.com'],
  abercrombie: ['abercrombie.com'],
  hollister: ['hollisterco.com'],
  ae: ['ae.com'],
  asos: ['asos.com'],
  revolve: ['revolve.com'],
  fashionnova: ['fashionnova.com'],
  prettylittlething: ['prettylittlething.com', 'prettylittlething.us'],
  brandymelville: ['brandymelville.com'],
  skims: ['skims.com'],
  lululemon: ['lululemon.com'],
  garage: ['garageclothing.com'],
  freepeople: ['freepeople.com'],
  reformation: ['thereformation.com'],
  mango: ['mango.com'],
  stradivarius: ['stradivarius.com'],
  bershka: ['bershka.com'],
  pullandbear: ['pullandbear.com'],
  amazon: ['amazon.com'],
  /** Any Zara link the website can't read (it reads Zara only in the iPhone app). */
  zara: ['zara.com'],
  /** A Uniqlo link that isn't a US product page (another region, or not a product). */
  'uniqlo-other': ['uniqlo.com'],
} as const satisfies Record<string, readonly string[]>;

/** Every key `shopKey` can return, `other` last. */
export const SHOP_KEYS = [...(Object.keys(SHOP_DOMAINS) as (keyof typeof SHOP_DOMAINS)[]), 'other'] as const;

export type ShopKey = keyof typeof SHOP_DOMAINS | 'other';

/**
 * The shop a host belongs to: the host is one of its domains or a subdomain of one
 * ("us.princesspolly.com", "www2.hm.com"), any case; `other` for everything else.
 * Never returns the host itself.
 */
export function shopKey(host: string): ShopKey {
  const h = host.toLowerCase().replace(/\.$/, '');
  for (const [key, domains] of Object.entries(SHOP_DOMAINS) as [ShopKey, readonly string[]][]) {
    if (domains.some((d) => h === d || h.endsWith(`.${d}`))) return key;
  }
  return 'other';
}
