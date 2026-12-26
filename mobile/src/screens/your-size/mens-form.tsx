import { useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { valueOf } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import { isHalfHeight } from '@choudo/core/ui-logic/screens/recordForm';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { Button } from '@/components/button';
import { KeypadHost } from '@/components/keypad';
import { Wordmark } from '@/components/wordmark';
import { useBodyForm } from '@/hooks/use-body-form';
import { useFresh } from '@/hooks/use-fresh';
import { colors, fonts } from '@/theme';

import { BodyExtras, type BodyExtrasProps } from './body-extras';
import { FieldRow, FieldsNote, HeightAndWeight, INSEAM_HINT, Link, Measurement, pageScroll, quiet, UnitSwitch } from './body-fields';
import { Headline } from './headline';

const SAVED = 'Saved on this device.';
const MISSING = 'Enter your height and weight to continue.';
const say = (text: string) => AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });

export interface MensFormProps {
  /** Women's until the form is saved: nothing here changes it before that. */
  record: BodyRecord;
  /** It's the Your size tab, and keeps each good number as it's typed. Before that it's a page over it. */
  saved: boolean;
  units: UnitSystem;
  /** The record as a men's one. */
  onSave: (record: BodyRecord) => void;
  onUnitsChange: (units: UnitSystem) => void;
  /** Back to women's clothes, with what was typed. */
  onWomens: (record: BodyRecord) => void;
  extras: BodyExtrasProps;
}

/** Men's clothes: height, weight and measurements in one form (the website's MensForm). */
export function MensForm({ record, units, onSave, onUnitsChange, ...rest }: MensFormProps) {
  const fresh = useFresh(record, units);
  const scroll = useRef<ScrollViewInstance>(null);
  return (
    <KeypadHost scroll={scroll}>
      <ScrollView ref={scroll} {...pageScroll}>
        <Form
          key={fresh.key}
          record={record}
          units={units}
          onSave={(next) => {
            fresh.mine({ record: next });
            onSave(next);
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

function Form({ record, saved, units, onSave, onUnitsChange, onWomens, extras }: MensFormProps) {
  const state = useBodyForm({ ...record, bodyType: 'mens' }, units, (next, whole) => {
    if (saved && whole) onSave(next);
  });
  const { form, draft, errors } = state;
  const [asked, setAsked] = useState(false);
  /** What Save last kept, to say so until something changes. */
  const [kept, setKept] = useState<BodyRecord | null>(null);
  const missing = (['height', 'weight'] as const).find((field) => valueOf(form, field) === undefined);
  /** Nothing typed is waiting to be kept. */
  const upToDate = saved && Object.keys(errors).length === 0 && !isHalfHeight(form) && JSON.stringify(draft) === JSON.stringify(record);

  function save() {
    setAsked(true);
    if (!state.check()) return;
    if (missing) {
      say(MISSING);
      state.focus(missing === 'weight' ? 'weight' : form.units === 'metric' ? 'heightCm' : 'feet');
      return;
    }
    setAsked(false);
    Keyboard.dismiss();
    const next = state.finish();
    setKept(next);
    say(SAVED);
    onSave(next);
  }

  return (
    <>
      {saved && (
        <View style={styles.wordmark}>
          <Wordmark nameOnly />
        </View>
      )}
      <Headline>Your height, weight and measurements.</Headline>
      <Text style={styles.lead}>Our six shop charts are women’s.</Text>

      <View style={styles.fields}>
        <HeightAndWeight state={state} next={{ name: 'chest', go: () => state.focus('chest') }} />
      </View>
      <View style={styles.more}>
        <FieldRow label="Your measurements">
          <Measurement state={state} field="chest" next={{ name: 'waist', go: () => state.focus('waist') }} />
          <Measurement state={state} field="waist" next={{ name: 'hips', go: () => state.focus('hips') }} />
          <Measurement state={state} field="hips" next={saved ? { name: 'inseam', go: () => state.focus('inseam') } : undefined} />
        </FieldRow>
      </View>
      <View style={styles.note}>
        <FieldsNote state={state} problem={asked && missing ? MISSING : undefined}>
          <Text style={quiet.note}>{kept === draft || upToDate ? SAVED : 'Stays on this device.'}</Text>
        </FieldsNote>
      </View>

      <View style={styles.submit}>
        <Button title="Save" stretch onPress={save} />
      </View>
      <View style={styles.links}>
        <Link title="Shop women’s clothes" onPress={() => onWomens({ ...draft, bodyType: 'womens' })} />
        <UnitSwitch
          units={units}
          onChange={(to) => {
            state.switchTo(to);
            onUnitsChange(to);
          }}
        />
      </View>
      {saved && (
        <>
          <View style={styles.more}>
            <FieldRow>
              <Measurement state={state} field="inseam" />
              <View />
              <View />
            </FieldRow>
            <Text style={[quiet.note, styles.hint]}>{INSEAM_HINT}</Text>
          </View>
          <BodyExtras {...extras} />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  wordmark: { marginBottom: 28 },
  lead: { marginTop: 4, fontFamily: fonts.text, fontSize: 16, lineHeight: 23, color: colors.muted },
  fields: { marginTop: 14 },
  more: { marginTop: 24 },
  note: { marginTop: 14 },
  submit: { marginTop: 16 },
  links: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 },
  hint: { marginTop: 10 },
});
