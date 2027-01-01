import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ALL_FIELDS } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { OverrideField } from '@choudo/core/ui-logic/screens/bodyForm';
import { overrideLabel } from '@choudo/core/ui-logic/screens/bodyText';
import { isHalfHeight } from '@choudo/core/ui-logic/screens/recordForm';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { FieldError } from '@/components/field-error';
import type { KeypadStep } from '@/components/keypad';
import { LineField } from '@/components/line-field';
import { Segmented } from '@/components/segmented';
import type { BodyFormState, FieldId } from '@/hooks/use-body-form';
import { useStacked } from '@/hooks/use-stacked';
import { colors, fonts } from '@/theme';

/** Fields side by side, their lines level; one under the other with large text. */
export function FieldRow({ children, label }: { children: ReactNode; label?: string }) {
  const stacked = useStacked();
  return (
    <View style={stacked ? styles.stack : styles.row} accessibilityLabel={label}>
      {Children.map(children, (child) => child && <View style={!stacked && styles.cell}>{child}</View>)}
    </View>
  );
}

interface HeightAndWeightProps {
  state: BodyFormState;
  heightOnly?: boolean;
  autoFocus?: boolean;
  /** The field after these, for the bar over the pad. */
  next?: KeypadStep['next'];
  onFocus?: (id: FieldId) => void;
  /** She left a box, by which one: Feet and Inches are one field. */
  onLeave?: (id: FieldId) => void;
  /** Done on the bar, in this box. Blank Inches are feet sharp by then. True when it goes on to another box. */
  onDone?: (id: FieldId) => boolean | void;
}

export function HeightAndWeight({ state, heightOnly, autoFocus, next, onFocus, onLeave, onDone }: HeightAndWeightProps) {
  const { form, shown } = state;
  const metric = form.units === 'metric';
  /** Going on from the blank Inches says there are none, as Enter does on the website. */
  const inchesDone = () => {
    if (isHalfHeight(form) && !state.errors.height) state.finish();
  };
  const weight = heightOnly ? next : { name: metric ? 'weight' : 'pounds', go: () => state.focus('weight') };
  const box = (id: FieldId, field: 'height' | 'weight') => ({
    inputRef: state.input(id),
    error: shown[field],
    onFocus: () => onFocus?.(id),
    onLeave: () => (onLeave ? onLeave(id) : state.leave(field)),
    onDone: () => {
      if (id === 'inches') inchesDone();
      return onDone?.(id);
    },
  });
  const typed = (patch: Partial<typeof form>, field: 'height' | 'weight') => (text: string) => state.edit(field, patch, text.trim() === '');
  return (
    <FieldRow>
      {metric ? (
        <LineField
          {...box('heightCm', 'height')}
          label="Height, cm"
          spoken="Height, centimetres"
          value={form.heightCm}
          onChangeText={(heightCm) => typed({ heightCm }, 'height')(heightCm)}
          next={weight}
          autoFocus={autoFocus}
        />
      ) : (
        <LineField
          {...box('feet', 'height')}
          label="Feet"
          spoken="Feet"
          value={form.heightFt}
          onChangeText={(heightFt) => typed({ heightFt }, 'height')(heightFt)}
          next={{ name: 'inches', go: () => state.focus('inches') }}
          autoFocus={autoFocus}
        />
      )}
      {!metric && (
        <LineField
          {...box('inches', 'height')}
          label="Inches"
          spoken="Inches"
          value={form.heightIn}
          onChangeText={(heightIn) => typed({ heightIn }, 'height')(heightIn)}
          next={
            weight && {
              name: weight.name,
              go: () => {
                inchesDone();
                weight.go();
              },
            }
          }
        />
      )}
      {!heightOnly && (
        <LineField
          {...box('weight', 'weight')}
          label={metric ? 'Weight, kg' : 'Pounds'}
          spoken={metric ? 'Weight, kilograms' : 'Pounds'}
          value={form.weight}
          onChangeText={(weight) => typed({ weight }, 'weight')(weight)}
          next={next}
        />
      )}
    </FieldRow>
  );
}

interface MeasurementProps {
  state: BodyFormState;
  field: OverrideField;
  next?: KeypadStep['next'];
}

export function Measurement({ state, field, next }: MeasurementProps) {
  const { form, shown } = state;
  const metric = form.units === 'metric';
  const label = overrideLabel(field, form.bodyType);
  return (
    <LineField
      inputRef={state.input(field)}
      label={`${label}, ${metric ? 'cm' : 'in'}`}
      spoken={`${label}, ${metric ? 'centimetres' : 'inches'}`}
      value={form.overrides[field]}
      onChangeText={(text) => state.edit(field, { overrides: { ...form.overrides, [field]: text } }, text.trim() === '')}
      onLeave={() => state.leave(field)}
      error={shown[field]}
      next={next}
    />
  );
}

export function BraSize({ state }: { state: BodyFormState }) {
  const { form, shown } = state;
  return (
    <LineField
      inputRef={state.input('braSize')}
      label="Bra size"
      spoken="Bra size"
      value={form.braSize}
      onChangeText={(braSize) => state.edit('braSize', { braSize }, braSize.trim() === '')}
      onLeave={() => state.leave('braSize')}
      error={shown.braSize}
      text
    />
  );
}

/** Whose cup letters her bra size is in: they part after D. */
export function CupLetters({ state }: { state: BodyFormState }) {
  return (
    <View style={styles.cup}>
      <Text style={styles.cupLabel} accessibilityElementsHidden importantForAccessibility="no">
        Cup letters
      </Text>
      <Segmented
        label="Cup letters"
        hideLabel
        value={state.form.braSystem}
        options={[
          { value: 'us', label: 'US' },
          { value: 'uk', label: 'UK' },
        ]}
        onChange={(braSystem) => state.edit('braSize', { braSystem }, state.form.braSize.trim() === '')}
      />
    </View>
  );
}

/** What the inseam is: her trousers' own, the usual guess, is a different number. */
export const INSEAM_HINT = 'Inseam is from crotch to floor, no shoes.';

/** One line under the fields: what's wrong, or else what's given. */
export function FieldsNote({ state, problem, children }: { state: BodyFormState; problem?: string; children: ReactNode }) {
  const wrong = ALL_FIELDS.filter((field) => state.shown[field]);
  return (
    <>
      {wrong.map((field) => (
        <FieldError key={field} message={state.shown[field]} />
      ))}
      <FieldError message={problem} />
      {wrong.length === 0 && !problem && children}
    </>
  );
}

export function UnitSwitch({ units, onChange }: { units: UnitSystem; onChange: (units: UnitSystem) => void }) {
  return (
    <Segmented
      label="Units"
      hideLabel
      value={units}
      options={[
        { value: 'metric', label: 'cm, kg' },
        { value: 'imperial', label: 'ft, lb' },
      ]}
      onChange={onChange}
      style={styles.units}
    />
  );
}

const page = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32 },
});
/** How Your size and its two pages scroll: a tap works with the pad up, and a drag puts it away. */
export const pageScroll = {
  style: page.screen,
  contentContainerStyle: page.content,
  contentInsetAdjustmentBehavior: 'automatic',
  keyboardShouldPersistTaps: 'handled',
  keyboardDismissMode: 'on-drag',
  automaticallyAdjustKeyboardInsets: true,
} as const;

/** Quiet lines and links on Your size and its two pages. */
export const quiet = StyleSheet.create({
  note: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  link: { fontFamily: fonts.text, fontSize: 15, lineHeight: 21, color: colors.muted, textDecorationLine: 'underline' },
  target: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
});

export function Link({ title, onPress, centred }: { title: string; onPress: () => void; centred?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [quiet.target, styles.link, centred && styles.centred, pressed && styles.pressed]}>
      <Text style={[quiet.link, centred && styles.centredText]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start' },
  centred: { alignSelf: 'center' },
  centredText: { textAlign: 'center' },
  pressed: { opacity: 0.6 },
  // As tall as the fields beside it, so its label is level with theirs whatever the switch's height.
  cup: { flexGrow: 1, gap: 9 },
  cupLabel: { fontFamily: fonts.textSemiBold, fontSize: 14, lineHeight: 19, color: colors.muted },
  row: { flexDirection: 'row', gap: 20 },
  cell: { flex: 1, minWidth: 0, justifyContent: 'flex-end' },
  stack: { gap: 16 },
  units: { width: 140 },
});
