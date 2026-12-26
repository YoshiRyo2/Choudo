import { StyleSheet, Text, useWindowDimensions } from 'react-native';

import { colors, fonts } from '@/theme';

const LINE = 38;

/** The page's title. Always room for two lines, so nothing below moves when the words change. */
export function Headline({ children }: { children: string }) {
  const { fontScale } = useWindowDimensions();
  return (
    <Text
      accessibilityRole="header"
      accessibilityLabel={children}
      // No word alone on the second line: "Your size, / shop by shop."
      lineBreakStrategyIOS="push-out"
      style={[styles.headline, { minHeight: LINE * 2 * fontScale }]}>
      {children.replace(/^(Your size|Add height), /, '$1,\n')}
    </Text>
  );
}

const styles = StyleSheet.create({
  headline: { maxWidth: 342, fontFamily: fonts.display, fontSize: 35, lineHeight: LINE, color: colors.ink },
});
