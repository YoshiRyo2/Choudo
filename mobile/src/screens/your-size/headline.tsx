import { useEffect, useRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, type TextInstance } from 'react-native';

import { colors, fonts } from '@/theme';
import { readFrom } from '@/utils/voice-over';

const LINE = 40;

/**
 * The page's title. Always room for two lines, so nothing below moves when the words change. At the usual text size
 * or smaller, a long one is set a little smaller to stay on them. Larger text takes the lines it needs: it's never cut.
 */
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
      // No word alone on the second line.
      lineBreakStrategyIOS="push-out"
      {...(fontScale <= 1 && { numberOfLines: 2, adjustsFontSizeToFit: true, minimumFontScale: 0.9 })}
      style={[styles.headline, { minHeight: LINE * 2 * fontScale }]}>
      {children.replace(/^(One you\.|Add height,) /, '$1\n')}
    </Text>
  );
}

const styles = StyleSheet.create({
  headline: { maxWidth: 342, fontFamily: fonts.display, fontSize: 38, lineHeight: LINE, color: colors.ink },
});
