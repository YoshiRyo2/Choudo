import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Keyboard, StyleSheet, Text, View, type TextInstance, type ViewInstance } from 'react-native';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { missingNeed, shopBody, tellSize, type BodyRecord, type Need } from '@choudo/core/domain/sizes';
import { withField } from '@choudo/core/ui-logic/screens/recordForm';
import { askMissing, type MissingAsk } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { useBodyForm } from '@/hooks/use-body-form';
import { useTypedGirths, type GirthField } from '@/hooks/use-typed-girths';
import { FieldRow } from '@/screens/your-size/body-fields';
import { colors, fonts } from '@/theme';
import { readFrom } from '@/utils/voice-over';

import { FieldError } from './field-error';
import { useKeypad } from './keypad';
import { LineField } from './line-field';
import { SizePills } from './size-pills';

const NAME = { chest: 'Chest', waist: 'Waist', hips: 'Hips' } as const;

/** A question as it was asked: it stays so while she answers, though each answer changes what's missing. */
interface Asked {
  kind: PieceKind;
  need: Need;
  ask: MissingAsk;
}

export interface AskMissingProps {
  /** The kind of piece on show, and what it can't be sized without: null once it can. */
  kind: PieceKind;
  need: Need | null;
  /** The piece's shop: her other size there is asked for first. */
  from: BrandKey;
  record: BodyRecord;
  units: UnitSystem;
  onChange: (record: BodyRecord) => void;
  /** The piece's answer, shown once nothing is missing. */
  children: ReactNode;
}

/** What she told us that this question goes by. */
const told = ({ overrides, worn }: BodyRecord) => JSON.stringify([overrides, worn]);

/**
 * Around a piece's answer: until we know enough, the question stands in its place, for her other size at a shop
 * she named or the measurements (the website's AskMissing). Once she's in it, it stays as it is, with the answer
 * under it, until she leaves it, presses Done or taps a size; a field that shows an error keeps it open, and only a
 * tapped size closes it then. Its screen has a KeypadHost.
 */
export function AskMissing({ kind, need, from, record, units, onChange, children }: AskMissingProps) {
  const [held, setHeld] = useState<Asked | null>(null);
  // Another kind of piece asks afresh, and so does this one when it comes back.
  if (held && held.kind !== kind) setHeld(null);
  /** What she had told us when the question was asked, or answered in it: told more elsewhere, it starts afresh. */
  const [known, setKnown] = useState({ round: 0, told: told(record) });
  if (known.told !== told(record)) {
    setKnown({ round: known.round + 1, told: told(record) });
    setHeld(null);
  }
  const asked = held?.kind === kind ? held : need && { kind, need, ask: askMissing(kind, need, shopBody(record), from) };
  const heading = useRef<TextInstance>(null);
  const answer = useRef<ViewInstance>(null);

  return (
    <>
      {asked && (
        <Question
          key={`${asked.kind} ${asked.need} ${known.round}`}
          heading={heading}
          asked={asked}
          record={record}
          units={units}
          onChange={(next) => {
            setKnown((k) => ({ ...k, told: told(next) }));
            onChange(next);
          }}
          onFocus={() => setHeld(asked)}
          onLeft={() => setHeld(null)}
          onAnswered={() => {
            setHeld(null);
            // What she pressed is gone: on to what's still missing, or to the answer.
            readFrom(() => heading.current ?? answer.current);
          }}
        />
      )}
      {!need && <View ref={answer}>{children}</View>}
    </>
  );
}

interface QuestionProps extends Pick<AskMissingProps, 'record' | 'units' | 'onChange'> {
  heading: Ref<TextInstance>;
  asked: Asked;
  onFocus: () => void;
  /** She went to something else, and no field shows an error. */
  onLeft: () => void;
  /** A tapped size, or Done once what was asked for is known and nothing is wrong. */
  onAnswered: () => void;
}

function Question({ heading, asked, record, units, onChange, onFocus, onLeft, onAnswered }: QuestionProps) {
  const { pick, fields } = asked.ask;
  const { whenUp } = useKeypad();
  const state = useBodyForm(record, units);
  const { form, errors, shown } = state;
  // One tap can both save a typed number and pick a size: each must see the other's change.
  const latest = useRef(record);
  latest.current = record;
  /** The field she's in. */
  const inField = useRef<GirthField | null>(null);

  function save(next: BodyRecord) {
    latest.current = next;
    onChange(next);
  }
  /** A field left empty or wrong has no number: what a pause saved was only the start of one, so that goes. */
  function saveField(field: GirthField) {
    const none = form.overrides[field] === '' || errors[field] !== undefined;
    const before = latest.current;
    const next = withField(before, none ? { ...form, overrides: { ...form.overrides, [field]: '' } } : form, field);
    if (next.overrides?.[`${field}Cm`] !== before.overrides?.[`${field}Cm`]) save(next);
  }
  const girths = useTypedGirths(state, saveField, whenUp);
  // The screen can close over a number she has just typed.
  useEffect(() => () => girths.saveGood(), []);

  function left() {
    if (!inField.current && !fields.some((field) => shown[field])) onLeft();
  }
  const now = useRef(left);
  now.current = left;
  useEffect(() => {
    if (form.units === units) return;
    girths.leaveAll();
    // What was wrong in the old unit stays as typed, and counts now if it's right in the new one.
    const { draft, wrong } = state.switchTo(units);
    for (const field of fields) {
      const cm = draft.overrides?.[`${field}Cm`];
      if (errors[field] && !wrong[field]) save({ ...latest.current, overrides: { ...latest.current.overrides, [`${field}Cm`]: cm } });
    }
    if (inField.current) Keyboard.dismiss();
    inField.current = null;
    setTimeout(() => now.current());
  }, [units]);

  function doneIn(field: GirthField) {
    girths.leaveNow(field);
    if (!fields.some((f) => errors[f]) && missingNeed(asked.kind, shopBody(latest.current)) !== asked.need) onAnswered();
  }

  return (
    <View style={styles.question}>
      <Text ref={heading} style={styles.heading} accessibilityRole="header">
        {asked.ask.heading}
      </Text>
      {pick && (
        <SizePills
          label={asked.ask.heading}
          sizes={pick.sizes}
          edge
          onPick={(size) => {
            girths.leaveAll();
            Keyboard.dismiss();
            save(tellSize(latest.current, { shop: pick.shop, kind: pick.kind, size, fit: 'right' }));
            onAnswered();
          }}
        />
      )}
      <FieldRow>
        {fields.map((field, i) => {
          const name = field === 'chest' && record.bodyType === 'womens' ? 'Bust' : NAME[field];
          const metric = form.units === 'metric';
          const after = fields[i + 1];
          return (
            <LineField
              key={field}
              inputRef={state.input(field)}
              label={`${name}, ${metric ? 'cm' : 'in'}`}
              spoken={`${name}, ${metric ? 'centimetres' : 'inches'}`}
              value={form.overrides[field]}
              onChangeText={(text) => girths.edit(field, { overrides: { ...form.overrides, [field]: text } }, text === '')}
              error={shown[field]}
              next={after && { name: after, go: () => state.focus(after) }}
              onFocus={() => {
                inField.current = field;
                onFocus();
              }}
              onLeave={() => {
                if (inField.current === field) inField.current = null;
                girths.leave(field);
                setTimeout(() => whenUp(() => now.current()));
              }}
              onDone={() => doneIn(field)}
            />
          );
        })}
      </FieldRow>
      {fields.map((field) => (
        <FieldError key={field} message={shown[field]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  question: { gap: 14 },
  heading: { fontFamily: fonts.display, fontSize: 21, lineHeight: 27, color: colors.ink },
});
