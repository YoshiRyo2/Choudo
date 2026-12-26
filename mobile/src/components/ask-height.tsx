import { useEffect, useRef, useState, type RefObject } from 'react';
import { Keyboard, StyleSheet, Text, View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';
import type { BodyRecord, modelNeeds } from '@choudo/core/domain/sizes';
import { valueOf, type FormField } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import { isHalfHeight } from '@choudo/core/ui-logic/screens/recordForm';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { usePause } from '@/hooks/typing';
import { useBodyForm, type FieldId } from '@/hooks/use-body-form';
import { FieldsNote, HeightAndWeight } from '@/screens/your-size/body-fields';
import { colors, fonts } from '@/theme';
import { readFrom } from '@/utils/voice-over';

import { HANDOVER_MS, useKeypad } from './keypad';

type Needs = NonNullable<ReturnType<typeof modelNeeds>>;
type Values = Pick<BodyRecord, 'heightCm' | 'weightKg'>;

export interface AskHeightProps {
  /** `modelNeeds(record)`: null once there's a body to fit clothes to. Keep it on the page then: she may still be typing. */
  needs: Needs | null;
  record: BodyRecord;
  units: UnitSystem;
  onChange: (record: BodyRecord) => void;
  /** The first thing her height fills in, for VoiceOver to go on to after Done. */
  answer?: RefObject<ViewInstance | null>;
  /** Hears whether the question is on show. */
  onAsking?: (asking: boolean) => void;
  /** Room around it, only while it's on show. */
  style?: StyleProp<ViewStyle>;
}

/**
 * "How tall are you?", where clothes would be fitted to her (the website's AskHeight). What's typed is saved as she
 * pauses, and what waits for it shows at once. The question stays while she's in it, and goes when she leaves it or
 * presses Done, unless a number in it is wrong. Its screen has a KeypadHost.
 */
export function AskHeight({ needs, record, units, onChange, answer, onAsking, style }: AskHeightProps) {
  const { heightCm, weightKg } = record;
  /** What was asked for when she began: typing changes what's needed. */
  const [held, setHeld] = useState<Needs | null>(null);
  /** The numbers the fields were filled from, or saved: when they're given elsewhere, the question starts afresh. */
  const [known, setKnown] = useState({ round: 0, heightCm, weightKg });
  if (known.heightCm !== heightCm || known.weightKg !== weightKg) {
    setKnown({ round: known.round + 1, heightCm, weightKg });
    setHeld(null);
  }
  const latest = useRef(record);
  latest.current = record;

  function save(changed: Values) {
    const next = { ...latest.current, ...changed };
    if (next.heightCm === undefined) delete next.heightCm;
    if (next.weightKg === undefined) delete next.weightKg;
    latest.current = next;
    setKnown((k) => ({ ...k, heightCm: next.heightCm, weightKg: next.weightKg }));
    onChange(next);
  }

  const asked = held ?? needs;
  const asking = asked !== null;
  useEffect(() => onAsking?.(asking), [asking]);
  return (
    asked && (
      <Question
        key={known.round}
        needs={asked}
        record={record}
        units={units}
        style={style}
        onSave={save}
        onFocus={() => setHeld(asked)}
        onLeft={() => setHeld(null)}
        onAnswered={() => {
          setHeld(null);
          readFrom(() => answer?.current);
        }}
      />
    )
  );
}

interface QuestionProps {
  needs: Needs;
  record: BodyRecord;
  units: UnitSystem;
  style?: StyleProp<ViewStyle>;
  /** The numbers that changed; undefined takes one out. */
  onSave: (changed: Values) => void;
  onFocus: () => void;
  /** She went to something else, and nothing typed is wrong. */
  onLeft: () => void;
  onAnswered: () => void;
}

function Question({ needs, record, units, style, onSave, onFocus, onLeft, onAnswered }: QuestionProps) {
  const { whenUp } = useKeypad();
  const state = useBodyForm(record, units);
  const { form, errors, draft } = state;
  const fields = needs === 'height' ? (['height'] as const) : (['height', 'weight'] as const);
  /** She went on from the blank Inches: none, until the height is typed in again. */
  const noInches = useRef(false);
  /** 5 ft and no inches yet. */
  const isHalf = () => isHalfHeight(form) && !noInches.current;
  const [before] = useState<Values>({ heightCm: record.heightCm, weightKg: record.weightKg });
  /** Typed and not saved yet: half a height, or a wrong number, stays here until it can be. */
  const typed = useRef(new Set<FormField>());
  /** The box she's in. */
  const inBox = useRef<FieldId | null>(null);

  /** Saves what's typed. For a wrong number, or half a height, that's what there was before she was asked. */
  function settle(from = noInches.current ? state.finished : draft) {
    pause.cancel();
    const changed: Values = {};
    for (const field of fields) {
      if (!typed.current.has(field)) continue;
      const notYet = errors[field] || (field === 'height' && isHalf());
      if (!notYet) typed.current.delete(field);
      const key = field === 'height' ? 'heightCm' : 'weightKg';
      const value = (notYet ? before : from)[key];
      if (value !== record[key]) changed[key] = value;
    }
    if (Object.keys(changed).length > 0) onSave(changed);
  }
  const whole = () => !isHalf() && fields.every((field) => valueOf(form, field) !== undefined && !errors[field]);
  function paused() {
    if (whole()) settle();
  }
  const pause = usePause(paused, whenUp);
  // What waits for the finger to go up, and the screen closing, need what's typed by then.
  const now = useRef({ left: () => {}, leave: state.leave, settle });
  now.current = {
    left() {
      // Still in it: she went on to its next field.
      if (inBox.current) return paused();
      settle();
      if (!errors.height && !errors.weight) onLeft();
    },
    leave: state.leave,
    settle,
  };
  useEffect(() => () => now.current.settle(), []);
  useEffect(() => {
    if (form.units === units) return;
    if (isHalf() && !errors.height) {
      // 5 ft isn't 152.4 cm: she hadn't said the inches. So it's as if she hadn't begun.
      settle();
      typed.current.delete('height');
      state.switchTo(units, undefined, { ...draft, heightCm: before.heightCm });
    } else state.switchTo(units);
    // The boxes change with the units, so she has left them: what's right in the new unit is saved now.
    if (inBox.current) Keyboard.dismiss();
    inBox.current = null;
    setTimeout(() => now.current.left());
  }, [units]);

  function edit(field: FormField, ...change: [Parameters<typeof state.edit>[1], boolean?]) {
    if (field === 'height') noInches.current = false;
    typed.current.add(field);
    state.edit(field, ...change);
    pause.restart();
  }

  return (
    <View style={style}>
      <Text style={styles.heading} accessibilityRole="header">
        How tall are you?
      </Text>
      <View style={styles.fields}>
        <HeightAndWeight
          state={{
            ...state,
            edit,
            finish: () => {
              noInches.current = true;
              return state.finish();
            },
          }}
          heightOnly={needs === 'height'}
          onFocus={(id) => {
            inBox.current = id;
            onFocus();
          }}
          // An error pushes down what's below, so it waits for the finger too.
          onLeave={(id) => {
            pause.cancel();
            if (inBox.current === id) inBox.current = null;
            setTimeout(
              () =>
                whenUp(() => {
                  now.current.leave(id === 'weight' ? 'weight' : 'height');
                  now.current.left();
                }),
              HANDOVER_MS,
            );
          }}
          onDone={(id) => {
            // 5 ft and what? The Inches are still to say.
            if (id === 'feet' && isHalf() && !errors.height) {
              state.focus('inches');
              return true;
            }
            if (!whole()) return;
            settle(state.finished);
            onAnswered();
          }}
        />
      </View>
      <FieldsNote state={state}>{null}</FieldsNote>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: fonts.display, fontSize: 21, lineHeight: 27, color: colors.ink },
  fields: { marginTop: 14 },
});
