/**
 * Which of a page's pictures could be product photos. A shop page also carries
 * icons, review stars, payment logos and country flags (Princess Polly: 77 flags
 * before the gallery), which would crowd the gallery out of the list and get
 * tagged and cut out as "the shirt".
 */

export interface PageImage {
  url: string;
  /** The loaded picture's own size; 0 when it hasn't loaded (lazy) and isn't known. */
  width: number;
  height: number;
  /** Named in the page's JSON-LD product data: the shop's own product photos. */
  fromJsonLd: boolean;
}

export const MAX_PAGE_IMAGES = 80;
/** A loaded picture whose short side is under this is an icon, a flag or a swatch. */
export const MIN_PAGE_IMAGE_SIDE_PX = 150;

/** SVG and GIF are drawings and animations, never a product photo. */
export function isDrawing(url: string): boolean {
  try {
    const { pathname, search } = new URL(url);
    return /\.(svg|gif)$/i.test(pathname) || /[?&](format|fm)=(svg|gif)\b/i.test(search);
  } catch {
    return true;
  }
}

/** Product-photo candidates, JSON-LD's first, then the page's in order; no drawings or small pictures, at most MAX_PAGE_IMAGES. */
export function productImages(images: PageImage[]): string[] {
  const small = (i: PageImage) => i.width > 0 && i.height > 0 && Math.min(i.width, i.height) < MIN_PAGE_IMAGE_SIDE_PX;
  const kept = images.filter((i) => !isDrawing(i.url) && !small(i));
  const ordered = [...kept.filter((i) => i.fromJsonLd), ...kept.filter((i) => !i.fromJsonLd)];
  return [...new Set(ordered.map((i) => i.url))].slice(0, MAX_PAGE_IMAGES);
}
