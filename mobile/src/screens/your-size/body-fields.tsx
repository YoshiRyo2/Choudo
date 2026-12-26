import { Children, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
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
import { colors, fonts } from '@/theme';

/** From this text size on, a third of a phone is too narrow for a number and its label. */
const STACKED_FROM = 1.6;
export const useStacked = () => useWindowDimensions().fontScale >= STACKED_FROM;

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
  /** Done on the bar, in this box. Blank Inches are feet sharp by then. */
  onDone?: (id: FieldId) => void;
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
      onDone?.(id);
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

/** Two cells of a FieldRow: the size, and whose cup letters it's in. */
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

export function CupLetters({ state }: { state: BodyFormState }) {
  return (
    <Segmented
      label="Cup letters"
      value={state.form.braSystem}
      options={[
        { value: 'us', label: 'US' },
        { value: 'uk', label: 'UK' },
      ]}
      onChange={(braSystem) => state.edit('braSize', { braSystem }, state.form.braSize.trim() === '')}
    />
  );
}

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

/** Quiet lines and links on Your size and its two pages. */
export const quiet = StyleSheet.create({
  note: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  link: { fontFamily: fonts.text, fontSize: 15, lineHeight: 21, color: colors.muted, textDecorationLine: 'underline' },
  target: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 20 },
  cell: { flex: 1, minWidth: 0, justifyContent: 'flex-end' },
  stack: { gap: 16 },
  units: { width: 140 },
});
