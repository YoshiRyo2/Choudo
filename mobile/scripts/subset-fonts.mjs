#!/usr/bin/env node
/**
 * Bodoni Moda (display) and Hanken Grotesk (text), cut down to the characters the app can draw:
 * Latin subsets of the static weights the app uses, a few tens of KB each.
 *
 *   npm run fonts      (from mobile/)
 *
 * Reads @expo-google-fonts/bodoni-moda (500, 600, 700) and @expo-google-fonts/hanken-grotesk
 * (500, 600, 700, 800) and writes assets/fonts/BodoniModa-*.ttf and HankenGrotesk-*.ttf plus each
 * family's licence (OFL-BodoniModa.txt, OFL-HankenGrotesk.txt). Google's static Bodoni Moda files are
 * its one optical size (the variable font's opsz axis isn't in them). Ranges: Google Fonts' "latin"
 * subset, the arrows block, the maths signs in the copy and the fractions block. The licence name
 * records stay in each file. Neither font has a Reserved Font Name, so the subsets keep their names.
 * Outputs are committed; src/tests/font-coverage.test.ts fails if the copy ever uses a character
 * outside them.
 */

import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const sourceOf = (pkg) => dirname(require.resolve(`${pkg}/package.json`));
const OUT = fileURLToPath(new URL('../assets/fonts/', import.meta.url));

const FAMILIES = [
  {
    source: sourceOf('@expo-google-fonts/bodoni-moda'),
    licence: 'OFL-BodoniModa.txt',
    weights: [
      ['500Medium/BodoniModa_500Medium.ttf', 'BodoniModa-Medium.ttf'],
      ['600SemiBold/BodoniModa_600SemiBold.ttf', 'BodoniModa-SemiBold.ttf'],
      ['700Bold/BodoniModa_700Bold.ttf', 'BodoniModa-Bold.ttf'],
    ],
  },
  {
    source: sourceOf('@expo-google-fonts/hanken-grotesk'),
    licence: 'OFL-HankenGrotesk.txt',
    weights: [
      ['500Medium/HankenGrotesk_500Medium.ttf', 'HankenGrotesk-Medium.ttf'],
      ['600SemiBold/HankenGrotesk_600SemiBold.ttf', 'HankenGrotesk-SemiBold.ttf'],
      ['700Bold/HankenGrotesk_700Bold.ttf', 'HankenGrotesk-Bold.ttf'],
      ['800ExtraBold/HankenGrotesk_800ExtraBold.ttf', 'HankenGrotesk-ExtraBold.ttf'],
    ],
  },
];

/** Inclusive code point ranges. */
const RANGES = [
  // Google Fonts "latin": U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC,
  // U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD
  [0x0000, 0x00ff], [0x0131, 0x0131], [0x0152, 0x0153], [0x02bb, 0x02bc], [0x02c6, 0x02c6], [0x02da, 0x02da],
  [0x02dc, 0x02dc], [0x0304, 0x0304], [0x0308, 0x0308], [0x0329, 0x0329], [0x2000, 0x206f], [0x20ac, 0x20ac],
  [0x2122, 0x2122], [0x2215, 0x2215], [0xfeff, 0xfeff], [0xfffd, 0xfffd],
  // Arrows (→ in the copy, ↑ ↓ in the latin set).
  [0x2190, 0x21ff],
  // Maths signs the copy uses: − × ≤ ≥ ±.
  [0x2212, 0x2212], [0x00d7, 0x00d7], [0x2264, 0x2265], [0x00b1, 0x00b1],
  // Fractions in size-chart notes (⅝ in, beside ¼ ½ ¾ from latin).
  [0x2150, 0x215f],
];

/** Name records kept: the font's names (0-6) and its licence and licence URL (13, 14), so the OFL goes with every copy. */
const NAME_IDS = [0, 1, 2, 3, 4, 5, 6, 13, 14];

const characters = RANGES.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i))).join('');

for (const { source, licence, weights } of FAMILIES) {
  for (const [from, to] of weights) {
    const subset = await subsetFont(await readFile(join(source, from)), characters, { targetFormat: 'truetype', preserveNameIds: NAME_IDS });
    await writeFile(join(OUT, to), subset);
    console.log(`assets/fonts/${to} (${Math.round(subset.length / 1024)} KB)`);
  }
  await copyFile(join(source, 'LICENSE_FONT'), join(OUT, licence));
  console.log(`assets/fonts/${licence}`);
}
