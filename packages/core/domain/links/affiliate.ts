/**
 * Affiliate programs, per brand: how a product link carries Choudo's tag once a brand approves Choudo.
 * Empty until then (every brand null), so links stay the brand's own and nothing says "commission".
 * Fill a brand in when its network approves it, with the IDs the network gives, and check one built
 * link in the network's own link checker before merging. No script, pixel or cookie: only the link.
 * Pure, imports types only.
 */

import type { BrandKey } from './bodyCharts';

/** The networks Choudo has applied to (claude/affiliate-applications.md). */
export type AffiliateNetwork = 'awin' | 'rakuten';

export interface AffiliateProgram {
  network: AffiliateNetwork;
  /** Choudo's publisher id on the network (Awin: awinaffid; Rakuten: the id in a deep link). */
  publisherId: string;
  /** The brand's advertiser id on the network (Awin: awinmid; Rakuten: mid). */
  advertiserId: string;
}

/** Each brand's program, or null: not approved yet. */
export const AFFILIATE_PROGRAMS: Record<BrandKey, AffiliateProgram | null> = {
  princesspolly: null,
  edikted: null,
  alo: null,
  ohpolly: null,
  whitefox: null,
  meshki: null,
};

/** The host each network's links go through (dist:check allows them). */
export const AFFILIATE_HOSTS: Record<AffiliateNetwork, string> = {
  awin: 'www.awin1.com',
  rakuten: 'click.linksynergy.com',
};

const ID = /^[A-Za-z0-9_-]+$/;

/** Whether a program's IDs look like IDs (letters, digits, - and _), so nothing odd lands in a link. */
export const isValidProgram = (p: AffiliateProgram): boolean => ID.test(p.publisherId) && ID.test(p.advertiserId);

/**
 * A product page's link through its network: the network's documented deep-link form, with the page
 * as its destination. Awin: cread.php?awinmid&awinaffid&ued. Rakuten: deeplink?id&mid&murl.
 */
export function affiliateUrl(program: AffiliateProgram, productUrl: string): string {
  const to = encodeURIComponent(productUrl);
  const id = encodeURIComponent(program.publisherId);
  const mid = encodeURIComponent(program.advertiserId);
  switch (program.network) {
    case 'awin':
      return `https://${AFFILIATE_HOSTS.awin}/cread.php?awinmid=${mid}&awinaffid=${id}&ued=${to}`;
    case 'rakuten':
      return `https://${AFFILIATE_HOSTS.rakuten}/deeplink?id=${id}&mid=${mid}&murl=${to}`;
  }
}

/** The brands whose links carry a tag. */
export const taggedBrands = (programs: Record<BrandKey, AffiliateProgram | null> = AFFILIATE_PROGRAMS): BrandKey[] =>
  (Object.keys(programs) as BrandKey[]).filter((b) => programs[b] !== null && isValidProgram(programs[b]!));
