/**
 * The other sites the website talks to for a pasted link, in one place (imports nothing, so
 * scripts/dist-check.mjs reads it too: these are the only new hosts a build may name).
 */

/** Choudo's fetch service (worker/, deployed by .github/workflows/deploy-worker.yml). */
export const FETCH_SERVICE = 'https://choudo-fetch.ryodyoshida.workers.dev';

/** Uniqlo's and Zara's photo hosts: the only other sites the page shows an <img> from. */
export const UNIQLO_IMAGE_HOST = 'image.uniqlo.com';
export const ZARA_IMAGE_HOST = 'static.zara.net';

/**
 * Whether the website reads Zara links. Off: Zara's bot protection answers the fetch service
 * with 403 from Cloudflare (deploy smoke test, 28 Nov 2026), so a Zara link points to the iPhone
 * app, which asks Zara directly. Turn it on when the smoke test says "Zara answered".
 */
export const ZARA_ON_WEB = false;

/** Where the brands' product photos are: Discover's brand cards show an <img> from no other site. */
export const BRAND_IMAGE_HOSTS: readonly string[] = ['cdn.shopify.com'];

/**
 * Whether the public site shows brand products (Discover's cards, liked ones in the Closet). Off until
 * affiliate approval; development and Test mode always show them. Before turning it on, say in
 * public/privacy.html that Discover loads photos from BRAND_IMAGE_HOSTS.
 */
export const BRAND_FEED_ON_WEB: boolean = false;

/**
 * Ryo's two Google Forms (docs.google.com), opened in a new tab: nothing is sent until the
 * visitor submits the form themselves. null hides its button.
 */
/** "Choudo app waitlist": email, shops, phone. */
export const WAITLIST_FORM: string | null =
  'https://docs.google.com/forms/d/e/1FAIpQLSeS28r09ZoLRyMM4NJfgyrVXhnba_7fodaCuitgXx4s3mqgRQ/viewform';

/** "Outfit follow up": prefilled with the product's link and the size Choudo suggests, nothing else. */
export const FIT_FOLLOWUP_FORM: { url: string; linkEntry: string; sizeEntry: string } | null = {
  url: 'https://docs.google.com/forms/d/e/1FAIpQLSe6UpHMOQGxb-Blj1xNX1ESswD7WW7W2rUI3lq0MraRgy1xqw/viewform',
  /** "Product link" (short answer). */
  linkEntry: 'entry.1646612076',
  /** "Size Choudo suggested" (short answer, so any brand's label prefills as it is). */
  sizeEntry: 'entry.448297407',
};
