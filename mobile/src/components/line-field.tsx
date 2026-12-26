import { useEffect, useRef, useState, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';

import { numberText } from '@/hooks/typing';
import { colors, fonts } from '@/theme';

import { useKeypad, type KeypadStep } from './keypad';

export interface LineFieldProps {
  /** Over the line, with its unit: "Bust est., in". */
  label: string;
  /** What VoiceOver calls it: "Bust, inches, estimated 35". */
  spoken: string;
  value: string;
  onChangeText: (text: string) => void;
  onFocus?: () => void;
  onLeave: () => void;
  /** Ours, on the line until she types: lighter than her own number. */
  estimate?: string | null;
  /** What's wrong with it, read with the field; it's shown under the fields. */
  error?: string;
  /** The field after it, for the bar over the pad. */
  next?: KeypadStep['next'];
  /** Before Done puts the pad away. */
  onDone?: () => void;
  /** Letters too, with the keyboard's own Done: a bra size. */
  text?: boolean;
  autoFocus?: boolean;
  inputRef?: Ref<TextInputInstance>;
  testID?: string;
}

/** A number on a line, as on the website's Your size. */
export function LineField({ label, spoken, value, onChangeText, onFocus, onLeave, estimate, error, next, onDone, text, autoFocus, inputRef, testID }: LineFieldProps) {
  const [focused, setFocused] = useState(false);
  const keypad = useKeypad();
  const now = useRef({ next, onDone });
  now.current = { next, onDone };
  const nextName = next?.name;
  /** The bar's buttons for this field: the same ones while she's in it, doing what's right by then. */
  const step = useRef<KeypadStep | null>(null);

  function leaveBar() {
    if (step.current) keypad.hide(step.current);
    step.current = null;
  }
  const gone = useRef(leaveBar);
  gone.current = leaveBar;
  useEffect(() => () => gone.current(), []);

  return (
    <View style={styles.field}>
      {/* The field says it. */}
      <Text style={styles.label} accessibilityElementsHidden importantForAccessibility="no">
        {label}
      </Text>
      <View testID={testID && `${testID}-line`} style={[styles.line, focused && styles.focused, error !== undefined && styles.wrong]}>
        <TextInput
          ref={inputRef}
          testID={testID}
          style={styles.input}
          value={value}
          onChangeText={(typed) => onChangeText(text ? typed : numberText(typed))}
          onFocus={() => {
            setFocused(true);
            if (!text) {
              step.current = {
                next: nextName === undefined ? undefined : { name: nextName, go: () => now.current.next?.go() },
                done: () => now.current.onDone?.(),
              };
              keypad.show(step.current);
            }
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
            leaveBar();
            onLeave();
          }}
          onSubmitEditing={text ? onDone : undefined}
          returnKeyType="done"
          placeholder={estimate ?? undefined}
          placeholderTextColor={colors.muted}
          keyboardType={text ? undefined : 'decimal-pad'}
          autoCapitalize={text ? 'characters' : 'none'}
          autoComplete="off"
          autoCorrect={false}
          autoFocus={autoFocus}
          accessibilityLabel={spoken}
          accessibilityHint={error}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The lines stay level when one label takes two lines.
  field: { flex: 1, minWidth: 0, justifyContent: 'flex-end' },
  label: { fontFamily: fonts.textSemiBold, fontSize: 14, lineHeight: 19, color: colors.muted },
  // As tall whatever the line's weight, so nothing under it moves.
  line: { marginTop: 4, paddingBottom: 1.5, borderBottomWidth: 1.5, borderBottomColor: colors.fieldEdge },
  focused: { paddingBottom: 1, borderBottomWidth: 2, borderBottomColor: colors.ink },
  // Thicker as well as red, so it never reads as focus.
  wrong: { paddingBottom: 0, borderBottomWidth: 3, borderBottomColor: colors.fitBad },
  input: { minHeight: 44, paddingVertical: 5, fontFamily: fonts.displaySemiBold, fontSize: 26, color: colors.ink },
});
