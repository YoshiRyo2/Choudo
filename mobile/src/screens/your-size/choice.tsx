import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

interface ChoicesProps<T extends string> {
  label: string;
  value: T;
  /** `says` is for VoiceOver, where the word alone doesn't say what it answers: iOS never reads `label`. */
  options: readonly { value: T; label: string; says?: string }[];
  onChange: (value: T) => void;
  small?: boolean;
}

/** Choices as words: the chosen one is ink with a peach line under it. */
export function Choices<T extends string>({ label, value, options, onChange, small }: ChoicesProps<T>) {
  return (
    <View accessibilityLabel={label} style={styles.row}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={option.says}
            accessibilityState={{ selected: chosen }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [styles.target, pressed && styles.pressed]}>
            <View style={[styles.word, chosen && styles.chosen]}>
              <Text style={[styles.text, small && styles.small, chosen && styles.ink]}>{option.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // With each word's own padding, 24 between them: "Tops" is narrower than a tap target.
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 },
  target: { minWidth: 44, minHeight: 44, paddingRight: 10, justifyContent: 'center', alignItems: 'flex-start' },
  pressed: { opacity: 0.6 },
  word: { paddingBottom: 3, marginTop: 5, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  chosen: { borderBottomColor: colors.brand },
  text: { fontFamily: fonts.textSemiBold, fontSize: 16, lineHeight: 22, color: colors.muted },
  small: { fontSize: 15, lineHeight: 21 },
  ink: { color: colors.ink },
});
