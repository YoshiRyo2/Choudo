import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { modelNeeds, type BodyRecord } from '@choudo/core/domain/sizes';
import { valueOf } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { FieldsNote, HeightAndWeight } from '../screens/yourSize/BodyFields';
import { useBodyForm } from '../screens/yourSize/useBodyForm';
import { useAfterPress, type AfterPress } from './AskMissing';
import './AskHeight.css';

/** A height counts once she stops typing for this long. */
const PAUSE_MS = 700;

type Needs = NonNullable<ReturnType<typeof modelNeeds>>;
type Values = Pick<BodyRecord, 'heightCm' | 'weightKg'>;

interface AskHeightProps {
  /** `modelNeeds(record)`: null once there's a body to fit clothes to. Keep it on the page then: she may still be typing. */
  needs: Needs | null;
  record: BodyRecord;
  units: UnitSystem;
  onChange: (record: BodyRecord) => void;
}

/**
 * "How tall are you?", where clothes would be fitted to her. What's typed is saved as she pauses, and what waits for it
 * shows at once. The question stays while she's in it, and goes when she leaves it or presses Enter, unless a number
 * in it is wrong. Enter goes on to what's marked `data-answer` on the same screen.
 */
export function AskHeight({ needs, record, units, onChange }: AskHeightProps) {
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
  const afterPress = useAfterPress();

  /** The screen, once she pressed Enter on the last number. */
  const answered = useRef<Element | null>(null);
  useEffect(() => {
    answered.current?.querySelector<HTMLElement>('[data-answer]')?.focus({ preventScroll: true });
    answered.current = null;
  });

  function save(changed: Values) {
    const next = { ...latest.current, ...changed };
    if (next.heightCm === undefined) delete next.heightCm;
    if (next.weightKg === undefined) delete next.weightKg;
    latest.current = next;
    setKnown((k) => ({ ...k, heightCm: next.heightCm, weightKg: next.weightKg }));
    onChange(next);
  }

  const asked = held ?? needs;
  return (
    asked && (
      <Question
        key={known.round}
        needs={asked}
        record={record}
        units={units}
        onSave={save}
        onFocus={() => setHeld(asked)}
        onLeft={() => setHeld(null)}
        onAnswered={(screen) => {
          answered.current = screen;
          setHeld(null);
        }}
        afterPress={afterPress}
      />
    )
  );
}

interface QuestionProps {
  needs: Needs;
  record: BodyRecord;
  units: UnitSystem;
  /** The numbers that changed; undefined takes one out. */
  onSave: (changed: Values) => void;
  onFocus: () => void;
  /** She went to something else, and nothing typed is wrong. */
  onLeft: () => void;
  onAnswered: (screen: Element | null) => void;
  afterPress: AfterPress;
}

function Question({ needs, record, units, onSave, onFocus, onLeft, onAnswered, afterPress }: QuestionProps) {
  const state = useBodyForm(record, units);
  const { form, errors, draft } = state;
  const id = useId();
  const fields = needs === 'height' ? (['height'] as const) : (['height', 'weight'] as const);
  /** 5 ft and no inches yet. */
  const half = form.units === 'imperial' && form.heightFt.trim() !== '' && form.heightIn.trim() === '';
  const [before] = useState<Values>({ heightCm: record.heightCm, weightKg: record.weightKg });
  /** Typed since the last save. */
  const typed = useRef(false);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Saves what changed. A wrong number, or half a height, goes back to what there was before she was asked. */
  function settle(noInches = false) {
    clearTimeout(pause.current);
    if (!typed.current) return;
    typed.current = false;
    const heightCm = errors.height || (half && !noInches) ? before.heightCm : draft.heightCm;
    const weightKg = errors.weight ? before.weightKg : draft.weightKg;
    const changed = { ...(heightCm !== record.heightCm && { heightCm }), ...(weightKg !== record.weightKg && { weightKg }) };
    if (Object.keys(changed).length > 0) onSave(changed);
  }
  // Timers, and the screen closing, need what's typed by then.
  const now = useRef({ paused: () => {}, left: () => {}, settle });
  now.current = {
    paused() {
      if (!half && fields.every((field) => valueOf(form, field) !== undefined && !errors[field])) settle();
    },
    left() {
      // Still in it: she went on to its next field, or to another window.
      if (state.element.current?.contains(document.activeElement)) return now.current.paused();
      settle();
      if (!errors.height && !errors.weight) onLeft();
    },
    settle,
  };
  useEffect(() => () => now.current.settle(), []);
  useEffect(() => {
    if (form.units !== units) state.switchTo(units);
  }, [units]);

  function enter(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!state.check()) return;
    const inputs = [...e.currentTarget.querySelectorAll('input')];
    const at = inputs.indexOf(e.target as HTMLInputElement);
    const empty = [...inputs.slice(at + 1), ...inputs.slice(0, at)].find((input) => input.value.trim() === '');
    if (empty) return empty.focus();
    if (fields.some((field) => valueOf(form, field) === undefined)) return;
    settle(true);
    onAnswered(e.currentTarget.closest('main'));
  }

  return (
    <form
      ref={state.element}
      className="ask-height"
      aria-labelledby={id}
      noValidate
      onFocus={onFocus}
      onChange={() => {
        typed.current = true;
        clearTimeout(pause.current);
        pause.current = setTimeout(() => now.current.paused(), PAUSE_MS);
      }}
      // What she pressed must still be there for its click, which comes just after the press.
      onBlur={() => {
        clearTimeout(pause.current);
        afterPress(() => setTimeout(() => now.current.left()));
      }}
      onKeyDown={enter}
    >
      <p id={id} className="ask-height__heading">
        How tall are you?
      </p>
      <HeightAndWeight state={state} heightOnly={needs === 'height'} />
      <FieldsNote state={state}>{null}</FieldsNote>
    </form>
  );
}
