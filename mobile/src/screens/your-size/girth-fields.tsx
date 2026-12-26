import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BodyMeasure } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { girthField } from '@choudo/core/ui-logic/screens/yourSize';

import { FieldError } from '@/components/field-error';
import { LineField } from '@/components/line-field';
import { GIRTH_FIELDS, type GirthField } from '@/hooks/use-typed-girths';

import { FieldRow, quiet } from './body-fields';
import type { Girths } from './use-girths';

const GIRTHS: Record<GirthField, { measure: BodyMeasure; name: string }> = {
  chest: { measure: 'bust', name: 'Bust' },
  waist: { measure: 'waist', name: 'Waist' },
  hips: { measure: 'hips', name: 'Hips' },
};

/** Bust, waist and hips: her own number, or our estimate in its place. */
export function GirthFields({ state, body }: { state: Girths; body: ShopBody }) {
  const { form, shown } = state;
  const metric = form.units === 'metric';
  return (
    <View>
      <FieldRow label="Your measurements">
        {GIRTH_FIELDS.map((field, i) => {
          const { measure, name } = GIRTHS[field];
          const text = form.overrides[field];
          const estimate = text === '' ? girthField(measure, body, form.units).estimate : null;
          const after = GIRTH_FIELDS[i + 1];
          return (
            <LineField
              key={field}
              inputRef={state.input(field)}
              label={`${name}${estimate ? ' est.' : ''}, ${metric ? 'cm' : 'in'}`}
              spoken={`${name}, ${metric ? 'centimetres' : 'inches'}${estimate ? `, estimated ${estimate}` : ''}`}
              value={text}
              estimate={estimate}
              onChangeText={(typed) => state.edit(field, { overrides: { ...form.overrides, [field]: typed } }, typed === '')}
              onLeave={() => state.leave(field)}
              onDone={() => state.leaveNow(field)}
              error={shown[field]}
              next={after && { name: GIRTHS[after].measure, go: () => (state.leaveNow(field), state.focus(after)) }}
            />
          );
        })}
      </FieldRow>
      {GIRTH_FIELDS.map(
        (field) =>
          shown[field] && (
            <View key={field} style={styles.error}>
              <View style={styles.message}>
                <FieldError message={shown[field]} />
              </View>
              {state.offersCm(field) && (
                <Pressable
                  accessibilityRole="button"
                  style={quiet.target}
                  onPress={() => {
                    state.useCm();
                    // The button goes; the number stays in hand.
                    state.focus(field);
                  }}>
                  <Text style={quiet.link}>Use cm</Text>
                </Pressable>
              )}
            </View>
          ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  error: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44 },
  message: { flexShrink: 1 },
});
