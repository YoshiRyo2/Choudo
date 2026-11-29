/**
 * The GitHub Pages project path: the site is served at https://yoshiryo2.github.io/Choudo/.
 * Used by vite.config.ts (the build's base) and scripts/dist-check.mjs.
 */
export const PAGES_BASE = '/Choudo/';

/** The site's full address: link previews (index.html's og:url and og:image) must use it. */
export const PAGES_URL = `https://yoshiryo2.github.io${PAGES_BASE}`;
