/**
 * Which of the brands' product photos a page may show, for the website and the phone alike.
 * Pure: imports nothing, so the website's dist-check can read BRAND_IMAGE_HOSTS too.
 */

/** Where the brands' product photos are: brand cards show an image from no other site. */
export const BRAND_IMAGE_HOSTS: readonly string[] = ['cdn.shopify.com'];

/** The products with only the photos the page may show; none left, no card. */
export function withShownPhotos<P extends { photos: string[] }>(products: readonly P[]): P[] {
  const shown = (url: string) => BRAND_IMAGE_HOSTS.some((host) => url.startsWith(`https://${host}/`));
  return products.map((p) => ({ ...p, photos: p.photos.filter(shown) })).filter((p) => p.photos.length > 0);
}
