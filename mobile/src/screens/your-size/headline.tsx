import { useEffect, useRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, type TextInstance } from 'react-native';

import { colors, fonts } from '@/theme';
import { readFrom } from '@/utils/voice-over';

const LINE = 38;

/** The page's title. Always room for two lines, so nothing below moves when the words change. */
export function Headline({ children, read }: { children: string; /** VoiceOver starts here: what she pressed to get here is gone. */ read?: boolean }) {
  const { fontScale } = useWindowDimensions();
  const title = useRef<TextInstance>(null);
  useEffect(() => {
    if (read) readFrom(() => title.current);
  }, []);
  return (
    <Text
      ref={title}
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
