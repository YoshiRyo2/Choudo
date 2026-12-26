import { useEffect, useRef } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { ALL_FIELDS } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import { hasSizes } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { Button } from '@/components/button';
import { KeypadHost } from '@/components/keypad';
import { useBodyForm } from '@/hooks/use-body-form';
import { useFresh } from '@/hooks/use-fresh';

import { BodyExtras, type BodyExtrasProps } from './body-extras';
import { BraSize, CupLetters, FieldRow, FieldsNote, HeightAndWeight, INSEAM_HINT, Link, Measurement, pageScroll, quiet, UnitSwitch } from './body-fields';
import { Headline } from './headline';

export interface HeightPageProps {
  record: BodyRecord;
  units: UnitSystem;
  /** Opened from a page that has sizes: a bra size, an inseam and the rest can be added too. */
  adding: boolean;
  /** Every good number as it's typed, so going back keeps it. */
  onChange: (record: BodyRecord) => void;
  onUnitsChange: (units: UnitSystem) => void;
  /** Back to Your size. */
  onDone: () => void;
  onMens: () => void;
  extras: BodyExtrasProps;
}

/** Height and weight, for a woman who doesn't know her measurements or wants a surer answer (the website's HeightPage). */
export function HeightPage({ record, units, onChange, onUnitsChange, ...rest }: HeightPageProps) {
  const fresh = useFresh(record, units);
  const scroll = useRef<ScrollViewInstance>(null);
  return (
    <KeypadHost scroll={scroll}>
      <ScrollView ref={scroll} {...pageScroll}>
        <Form
          key={fresh.key}
          record={record}
          units={units}
          onChange={(next) => {
            fresh.mine({ record: next });
            onChange(next);
          }}
          onUnitsChange={(next) => {
            fresh.mine({ units: next });
            onUnitsChange(next);
          }}
          {...rest}
        />
      </ScrollView>
    </KeypadHost>
  );
}

function Form({ record, units, adding, onChange, onUnitsChange, onDone, onMens, extras }: HeightPageProps) {
  const state = useBodyForm(record, units, (draft) => onChange(draft));
  // Swiped back from a field she had emptied: she has left it.
  const leave = useRef(state.leave);
  leave.current = state.leave;
  useEffect(() => () => leave.current(ALL_FIELDS[0]!), []);

  return (
    <>
      <Headline>{adding ? 'Add height, weight or bra size.' : 'Use your height and weight.'}</Headline>
      <View style={styles.fields}>
        <HeightAndWeight
          state={state}
          autoFocus={!adding}
          next={adding ? { name: 'bra size', go: () => state.focus('braSize') } : undefined}
        />
      </View>
      {adding && (
        <View style={styles.more}>
          <FieldRow>
            <BraSize state={state} />
            <CupLetters state={state} />
            <Measurement state={state} field="inseam" />
          </FieldRow>
        </View>
      )}
      <View style={styles.note}>
        {adding && <Text style={quiet.note}>{INSEAM_HINT}</Text>}
        <FieldsNote state={state}>
          <Text style={quiet.note}>Stays on this device.</Text>
        </FieldsNote>
      </View>

      {hasSizes(state.finished) && (
        <View style={styles.submit}>
          <Button
            title="See my sizes"
            stretch
            onPress={() => {
              if (!state.check()) return;
              Keyboard.dismiss();
              state.finish();
              onDone();
            }}
          />
        </View>
      )}
      <View style={styles.links}>
        <Link title="Shop men’s clothes" onPress={onMens} />
        <UnitSwitch
          units={units}
          onChange={(to) => {
            state.switchTo(to);
            onUnitsChange(to);
          }}
        />
      </View>
      {adding && <BodyExtras {...extras} />}
    </>
  );
}

const styles = StyleSheet.create({
  fields: { marginTop: 20 },
  more: { marginTop: 24 },
  note: { marginTop: 14 },
  submit: { marginTop: 16 },
  links: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 },
});
