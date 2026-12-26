#!/usr/bin/env node
/**
 * The link-preview picture (og:image in index.html): 1200 × 630, the app logo (icons/choudo.svg)
 * without its peach square, beside "Choudo" and "Know your size before you buy." in ink on the
 * site's background, written to public/og-image.png. The words are outlined from Bodoni Moda Bold,
 * the site's display face (OFL, the copy in ../mobile/assets/fonts), so no installed font is needed.
 *
 *   npm run og-image
 *
 * The output is committed; rerun after changing the logo or the words.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';

const ICONS = fileURLToPath(new URL('../icons/', import.meta.url));
const OUT = fileURLToPath(new URL('../public/og-image.png', import.meta.url));
const FONT = fileURLToPath(new URL('../../mobile/assets/fonts/BodoniModa-Bold.ttf', import.meta.url));

const WIDTH = 1200;
const HEIGHT = 630;
/** styles.css --bg and --ink. */
const BG = '#fdfaf9';
const INK = '#2a2140';

const LOGO_SIDE = 380;
const LOGO_X = 90;
const TEXT_X = LOGO_X + LOGO_SIDE + 50;
const TEXT_WIDTH = WIDTH - TEXT_X - 70;

const font = opentype.parse((await readFile(FONT)).buffer);

/** One line as SVG path data, its left edge at x and its baseline at y, shrunk to fit TEXT_WIDTH. */
function line(text, size, x, y) {
  const fitted = Math.min(size, (size * TEXT_WIDTH) / font.getAdvanceWidth(text, size));
  return font.getPath(text, x, y, fitted).toPathData(1);
}

const lines = [
  line('Choudo', 64, TEXT_X, 228),
  line('Know your size', 96, TEXT_X, 352),
  line('before you buy.', 96, TEXT_X, 462),
];
const words = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">` +
    `<path fill="${INK}" d="${lines.join(' ')}"/></svg>`,
);
const LOGO = await readFile(`${ICONS}choudo.svg`, 'utf8');
/** The square is the app icon's; here the circle sits on the page itself, as it did on the peach. */
const ON_PAGE = LOGO.replace(/<rect width="100" height="100"[^>]*\/>/, '');
if (ON_PAGE === LOGO) throw new Error('choudo.svg changed: the background rect was not found');
const logo = await sharp(Buffer.from(ON_PAGE), { density: (72 * LOGO_SIDE) / 100 })
  .resize(LOGO_SIDE, LOGO_SIDE)
  .png()
  .toBuffer();

const png = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: BG } })
  .composite([
    { input: logo, left: LOGO_X, top: Math.round((HEIGHT - LOGO_SIDE) / 2) },
    { input: words, left: 0, top: 0 },
  ])
  .png({ compressionLevel: 9 })
  .toBuffer();
await writeFile(OUT, png);
console.log(`public/og-image.png (${WIDTH} × ${HEIGHT} px)`);
