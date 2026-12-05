/**
 * The path the site is served at: the root of https://trychoudo.com/ (GitHub Pages, custom domain).
 * Used by vite.config.ts (the build's base) and scripts/dist-check.mjs.
 */
export const PAGES_BASE = '/';

/** The site's full address: link previews (index.html's og:url and og:image) must use it. */
export const PAGES_URL = `https://trychoudo.com${PAGES_BASE}`;
