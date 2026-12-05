import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts, radius, spacing, type } from '@/theme';

import { ThemedText } from './themed-text';

export interface NumberFieldProps {
  label: string;
  /** Printed inside the box after the value; none for a text answer like a bra size. */
  unit?: string;
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  hint?: string;
  placeholder?: string;
  /** A red edge. The message itself goes in a FieldError under the field. */
  invalid?: boolean;
  /** The error text, read with the field while it's invalid (iOS has no aria-describedby). */
  error?: string;
  /** Show the label (and hint) above the box; otherwise the label is only read out. */
  showLabel?: boolean;
  autoFocus?: boolean;
  /** The box gets `${testID}-box`. */
  testID?: string;
  /** A text answer (the bra size) uses the same box with its own keyboard. */
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  /**
   * The placeholder is our estimate: while the box is blank it's marked "est." and this note is read
   * with the field (the web NumberInput's estimateNote).
   */
  estimateNote?: string;
  /**
   * `box` (default): a bordered box. `line`: a line to write on, as the website's Your size — a Bodoni
   * number over one 1.5 pt rule, our estimate in muted Hanken.
   */
  variant?: 'box' | 'line';
}

/** A number box with its unit printed inside, like a gauge. Decimal pad by default; a comma is fine. */
export function NumberField({
  label,
  unit,
  value,
  onChangeText,
  onBlur,
  hint,
  placeholder,
  invalid,
  error,
  showLabel,
  autoFocus,
  testID,
  keyboardType = 'decimal-pad',
  autoCapitalize = 'none',
  estimateNote,
  variant = 'box',
}: NumberFieldProps) {
  const [focused, setFocused] = useState(false);
  const isEstimate = Boolean(estimateNote && placeholder && value === '');
  const line = variant === 'line';
  // iOS has no aria-describedby: the error, else the hint and our estimate, go in the hint.
  const spokenHint = invalid && error ? error : [hint, isEstimate ? estimateNote : undefined].filter(Boolean).join('. ') || undefined;
  return (
    <View style={styles.field}>
      {showLabel && (
        <View style={styles.labelBlock}>
          <ThemedText>{label}</ThemedText>
          {hint && (
            <ThemedText variant="small" tone="muted">
              {hint}
            </ThemedText>
          )}
        </View>
      )}
      <View
        testID={testID && `${testID}-box`}
        style={[
          styles.box,
          line && styles.lineBox,
          focused && styles.focused,
          invalid && (line ? styles.lineInvalid : styles.invalid),
        ]}>
        <TextInput
          testID={testID}
          style={[styles.input, line && (value === '' ? styles.lineEstimate : styles.lineValue)]}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          placeholder={placeholder}
          placeholderTextColor={line ? colors.muted : colors.placeholder}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete="off"
          autoCorrect={false}
          autoFocus={autoFocus}
          accessibilityLabel={label}
          accessibilityHint={spokenHint}
        />
        {isEstimate && (
          <Text style={styles.est} accessibilityElementsHidden importantForAccessibility="no">
            est.
          </Text>
        )}
        {unit && (
          <Text style={styles.unit} accessibilityElementsHidden importantForAccessibility="no">
            {unit}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flex: 1, minWidth: 0 },
  labelBlock: { marginBottom: spacing.xs },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 200,
    minHeight: 48,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.fieldEdge,
    borderRadius: radius.s,
  },
  focused: { borderColor: colors.ink },
  // Thicker as well as red, so it never reads as focus.
  invalid: { borderColor: colors.fitBad, borderWidth: 2.5 },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontFamily: fonts.textBold,
    fontSize: 22,
    color: colors.ink,
  },
  // The website's Your size fields: a line to write on.
  lineBox: { maxWidth: undefined, paddingHorizontal: 0, backgroundColor: 'transparent', borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 1.5, borderRadius: 0 },
  lineInvalid: { borderColor: colors.fitBad, borderBottomWidth: 3 },
  // Your own numbers are Bodoni; our estimate (the placeholder, same font as the value in React Native) is Hanken.
  lineValue: { fontFamily: fonts.displaySemiBold },
  lineEstimate: { fontFamily: fonts.text, fontSize: 20 },
  est: { ...type.small, fontSize: 12, color: colors.muted, marginLeft: spacing.xs },
  unit: { ...type.body, color: colors.muted, marginLeft: spacing.xs },
});
