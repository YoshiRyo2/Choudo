/**
 * The font files app/_layout.tsx loads with useFonts. Keys are the family names theme/typography.ts
 * uses; the files are Latin subsets (npm run fonts), a few tens of KB each.
 */
export const FONT_FILES = {
  BodoniModa_500Medium: require('../../assets/fonts/BodoniModa-Medium.ttf'),
  BodoniModa_600SemiBold: require('../../assets/fonts/BodoniModa-SemiBold.ttf'),
  BodoniModa_700Bold: require('../../assets/fonts/BodoniModa-Bold.ttf'),
  HankenGrotesk_500Medium: require('../../assets/fonts/HankenGrotesk-Medium.ttf'),
  HankenGrotesk_600SemiBold: require('../../assets/fonts/HankenGrotesk-SemiBold.ttf'),
  HankenGrotesk_700Bold: require('../../assets/fonts/HankenGrotesk-Bold.ttf'),
  HankenGrotesk_800ExtraBold: require('../../assets/fonts/HankenGrotesk-ExtraBold.ttf'),
} as const;
