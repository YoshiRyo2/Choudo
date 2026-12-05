import type { TextStyle } from 'react-native';

import { colors } from './colors';

/**
 * The two families from styles.css, loaded with useFonts in app/_layout.tsx (theme/font-files.ts):
 * Bodoni Moda (display) for the wordmark, page titles and product names; Hanken Grotesk for everything else.
 */
export const fonts = {
  display: 'BodoniModa_500Medium',
  displaySemiBold: 'BodoniModa_600SemiBold',
  displayBold: 'BodoniModa_700Bold',
  text: 'HankenGrotesk_500Medium',
  textSemiBold: 'HankenGrotesk_600SemiBold',
  textBold: 'HankenGrotesk_700Bold',
  textExtraBold: 'HankenGrotesk_800ExtraBold',
} as const;

/** The type scale from styles.css: headline 36/500 and title 22/500 in Bodoni Moda, body 16/500 and small 13/500 in Hanken Grotesk. */
export const type = {
  headline: { fontFamily: fonts.display, fontSize: 36, lineHeight: 40, color: colors.ink },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 23, color: colors.ink },
  small: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.ink },
} as const satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;
