import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { modelNeeds, type BodyRecord } from '@choudo/core/domain/sizes';
import { valueOf, type FormField } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import { isHalfHeight } from '@choudo/core/ui-logic/screens/recordForm';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { FieldsNote, HeightAndWeight } from '../screens/yourSize/BodyFields';
import { useBodyForm } from '../screens/yourSize/useBodyForm';
import { useAfterPress, usePause, type AfterPress } from '../state/typing';
import './AskHeight.css';

type Needs = NonNullable<ReturnType<typeof modelNeeds>>;
type Values = Pick<BodyRecord, 'heightCm' | 'weightKg'>;

interface AskHeightProps {
  /** `modelNeeds(record)`: null once there's a body to fit clothes to. Keep it on the page then: she may still be typing. */
  needs: Needs | null;
  record: BodyRecord;
  units: UnitSystem;
  onChange: (record: BodyRecord) => void;
  /** Hears whether the question is on show. */
  onAsking?: (asking: boolean) => void;
}

/**
 * "How tall are you?", where clothes would be fitted to her. What's typed is saved as she pauses, and what waits for it
 * shows at once. The question stays while she's in it, and goes when she leaves it or presses Enter, unless a number
 * in it is wrong. Enter goes on to what's marked `data-answer` on the same screen.
 */
export function AskHeight({ needs, record, units, onChange, onAsking }: AskHeightProps) {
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
  const asking = asked !== null;
  useEffect(() => onAsking?.(asking), [asking]);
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
  /** She pressed Enter in the blank Inches: none, until the height is typed in again. */
  const noInches = useRef(false);
  /** 5 ft and no inches yet. */
  const isHalf = () => isHalfHeight(form) && !noInches.current;
  const [before] = useState<Values>({ heightCm: record.heightCm, weightKg: record.weightKg });
  /** Typed and not saved yet: half a height, or a wrong number, stays here until it can be. */
  const typed = useRef(new Set<FormField>());

  /** Saves what's typed. For a wrong number, or half a height, that's what there was before she was asked. */
  function settle(from = draft) {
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
  function paused() {
    if (!isHalf() && fields.every((field) => valueOf(form, field) !== undefined && !errors[field])) settle();
  }
  const pause = usePause(paused, afterPress);
  // What waits for a press, and the screen closing, need what's typed by then.
  const now = useRef({ left: () => {}, leave: state.leave, settle });
  now.current = {
    left() {
      // Still in it: she went on to its next field, or to another window.
      if (state.element.current?.contains(document.activeElement)) return paused();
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
    // The switch isn't in the question, so she has left it: what's right in the new unit is saved now.
    setTimeout(() => now.current.left());
  }, [units]);

  /** An error pushes down what's below, so it waits for the press too. */
  const leave = (field: FormField) => afterPress(() => setTimeout(() => now.current.leave(field)));

  function enter(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const inputs = [...e.currentTarget.querySelectorAll('input')];
    const at = inputs.indexOf(e.target as HTMLInputElement);
    // Inches come next; Enter there with none is 5 ft sharp, as on the height page.
    if (isHalf() && at === 1) {
      noInches.current = true;
      state.finish();
    }
    if (!state.check()) return;
    if (isHalf() && at === 0) return inputs[1]!.focus();
    if (fields.some((field) => valueOf(form, field) === undefined)) {
      return [...inputs.slice(at + 1), ...inputs.slice(0, at)].find((input) => input.value.trim() === '')?.focus();
    }
    noInches.current = true;
    settle(state.finish());
    onAnswered(e.currentTarget.closest('main'));
  }

  return (
    <form
      ref={state.element}
      className="ask-height"
      aria-labelledby={id}
      noValidate
      onFocus={onFocus}
      onChange={(e: ChangeEvent<HTMLElement>) => {
        const field = e.target.dataset.field as FormField;
        if (field === 'height') noInches.current = false;
        typed.current.add(field);
        pause.restart();
      }}
      // What she pressed must still be there for its click, which comes just after the press, and where the focus is now
      // is known only after this. With no press and no next focus, the screen may be changing: the next one reads at once.
      onBlur={({ relatedTarget }) => {
        pause.cancel();
        const left = () => now.current.left();
        afterPress((on) => (on || relatedTarget ? void setTimeout(left) : left()));
      }}
      onKeyDown={enter}
    >
      <p id={id} className="ask-height__heading">
        How tall are you?
      </p>
      <HeightAndWeight state={{ ...state, leave }} heightOnly={needs === 'height'} />
      <FieldsNote state={state}>{null}</FieldsNote>
    </form>
  );
}
