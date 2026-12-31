import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { colors, fonts, light, spacing } from '@/theme';

import { ThemedText } from './themed-text';

/** The Choudo lockup: the app icon (decorative) next to the name, lowercase in Bodoni Moda as on the website; or the name alone, smaller. `onLight`: on a light panel (the shared picture). */
export function Wordmark({ nameOnly = false, onLight = false }: { nameOnly?: boolean; onLight?: boolean }) {
  if (nameOnly) return <ThemedText style={[styles.name, styles.alone]}>choudo</ThemedText>;
  return (
    <View style={styles.row}>
      <Image source={require('../../assets/images/wordmark-icon.png')} style={styles.icon} accessible={false} />
      <ThemedText style={[styles.name, onLight && styles.onLight]}>choudo</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: 28, height: 28, borderRadius: 7 },
  // styles.css .wordmark: 600, 30 px, line height 1, -0.5 px tracking.
  name: { fontFamily: fonts.displaySemiBold, fontSize: 30, lineHeight: 32, letterSpacing: -0.5, color: colors.ink },
  onLight: { color: light.ink },
  alone: { fontSize: 26, lineHeight: 28 },
});
