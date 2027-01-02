import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { colors, fonts } from '@/theme';

export interface WordsProps<T extends string> {
  /** What they choose between. iOS never reads a row's own label, so each word says enough by itself. */
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Big words in a row that scrolls sideways, one of them chosen: what a wall of photos shows. */
export function Words<T extends string>({ label, value, options, onChange }: WordsProps<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollsToTop={false}
      // As tall as its words, wherever it sits.
      style={styles.row}
      contentContainerStyle={styles.words}
      accessibilityLabel={label}
      accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) onChange(option.value);
            }}
            style={({ pressed }) => [styles.word, pressed && styles.pressed]}>
            <Text style={[styles.text, selected && styles.chosen]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexGrow: 0, flexShrink: 0 },
  words: { gap: 20, paddingHorizontal: 16 },
  word: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
  text: { fontFamily: fonts.display, fontSize: 27, lineHeight: 32, color: colors.muted },
  chosen: { color: colors.ink },
  pressed: { opacity: 0.7 },
});
