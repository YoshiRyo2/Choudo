import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { missingNeed, shopBody, tellSize, type BodyRecord, type Need } from '@choudo/core/domain/sizes';
import type { OverrideField } from '@choudo/core/ui-logic/screens/bodyForm';
import { withField } from '@choudo/core/ui-logic/screens/recordForm';
import { askMissing, type MissingAsk } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import { errorId, LineField } from '../screens/yourSize/BodyFields';
import { columns } from '../screens/yourSize/ShopRow';
import { useBodyForm } from '../screens/yourSize/useBodyForm';
import { useAfterPress, usePause, type AfterPress } from '../state/typing';
import '../screens/YourSize.css';
import './AskMissing.css';
import { FieldError } from './NumberInput';

const NAME = { chest: 'Chest', waist: 'Waist', hips: 'Hips' } as const;

/** A question as it was asked: it stays so while she answers, though each answer changes what's missing. */
interface Asked {
  kind: PieceKind;
  need: Need;
  ask: MissingAsk;
}

interface AskMissingProps {
  /** The kind of piece on show, and what it can't be sized without: null once it can. */
  kind: PieceKind;
  need: Need | null;
  /** The piece's shop: her other size there is asked for first. */
  from: BrandKey;
  record: BodyRecord;
  units: UnitSystem;
  onChange: (record: BodyRecord) => void;
  /** The piece's answer, shown once nothing is missing. What to read out first is marked `data-answer`. */
  children: ReactNode;
}

/**
 * Around a piece's answer: until we know enough, the question stands in its place, for her other size at a shop
 * she named or the measurements. Either is saved with the rest of her details.
 *
 * She may pause, or have a second number to give, so once she's in the question it stays as it is, with the
 * answer under it, until she goes to something else, presses Enter or taps a size. The last two go on to the answer.
 * A field that shows an error keeps it open, whatever the others answer; only a size she taps closes it then.
 */
export function AskMissing({ kind, need, from, record, units, onChange, children }: AskMissingProps) {
  const [held, setHeld] = useState<Asked | null>(null);
  // Another kind of piece asks afresh, and so does this one when it comes back.
  if (held && held.kind !== kind) setHeld(null);
  const holding = held?.kind === kind;
  const asked = holding ? held : need && { kind, need, ask: askMissing(kind, need, shopBody(record), from) };
  const question = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const afterPress = useAfterPress();

  useEffect(() => {
    if (!holding) return;
    const inQuestion = (el: EventTarget | null) => question.current?.contains(el as Node) ?? false;
    const onFocusIn = (e: FocusEvent) => {
      if (inQuestion(e.target)) return;
      // A press's click comes just after it ends, and must still find what was pressed.
      afterPress(() =>
        setTimeout(() => {
          const wrong = question.current?.querySelector('[aria-invalid]');
          if (!wrong && !inQuestion(document.activeElement)) setHeld(null);
        }),
      );
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [holding, afterPress]);

  /** She has answered, so what she pressed is gone: on to the answer, or to what's still missing. */
  const moveOn = useRef(false);
  useEffect(() => {
    if (!moveOn.current) return;
    moveOn.current = false;
    const next = need ? question.current : (answer.current!.querySelector<HTMLElement>('[data-answer]') ?? answer.current);
    next!.focus();
  });

  return (
    <>
      {asked && (
        <Question
          key={`${asked.kind} ${asked.need}`}
          ref={question}
          asked={asked}
          record={record}
          units={units}
          onChange={onChange}
          onFocus={() => setHeld(asked)}
          onAnswered={() => {
            moveOn.current = true;
            setHeld(null);
          }}
          afterPress={afterPress}
        />
      )}
      {!need && (
        <div ref={answer} className="ask-missing__answer" tabIndex={-1}>
          {children}
        </div>
      )}
    </>
  );
}

interface QuestionProps extends Pick<AskMissingProps, 'record' | 'units' | 'onChange'> {
  ref: Ref<HTMLDivElement>;
  asked: Asked;
  onFocus: () => void;
  /** A tapped size, or Enter once what was asked for is known and nothing is wrong. */
  onAnswered: () => void;
  afterPress: AfterPress;
}

function Question({ ref, asked, record, units, onChange, onFocus, onAnswered, afterPress }: QuestionProps) {
  const { heading, pick, fields } = asked.ask;
  const state = useBodyForm(record, units);
  const { form, errors, shown } = state;
  // One tap can both save a typed number (its field loses focus) and pick a size: each must see the other's change.
  const latest = useRef(record);
  latest.current = record;
  /** Typed and not saved yet. */
  const pending = useRef<OverrideField | null>(null);
  const id = useId();

  function save(next: BodyRecord) {
    latest.current = next;
    onChange(next);
  }
  /**
   * Saves the number typed last. An emptied field counts only when she has left it, and so does a wrong
   * number: what a pause saved was only the start of it, so that goes.
   */
  function settle(left: boolean) {
    const field = pending.current;
    if (!field) return;
    const none = form.overrides[field] === '' || errors[field] !== undefined;
    if (none && !left) return;
    pending.current = null;
    const before = latest.current;
    const next = withField(before, none ? { ...form, overrides: { ...form.overrides, [field]: '' } } : form, field);
    if (next.overrides?.[`${field}Cm`] === before.overrides?.[`${field}Cm`]) return;
    if (!none) track('measurement-typed');
    save(next);
  }
  const pause = usePause(() => settle(false), afterPress);
  function leave(field: OverrideField) {
    state.leave(field);
    if (pending.current !== field) return;
    pause.cancel();
    settle(true);
  }
  const now = useRef(leave);
  now.current = leave;

  function enter(field: OverrideField, question: HTMLElement) {
    leave(field);
    const wrong = errors[field] ? field : fields.find((f) => errors[f]);
    if (wrong) question.querySelector<HTMLElement>(`[data-field='${wrong}']`)!.focus();
    else if (missingNeed(asked.kind, shopBody(latest.current)) !== asked.need) onAnswered();
  }

  return (
    <div ref={ref} role="group" aria-labelledby={`${id}-heading`} className="ask-missing" tabIndex={-1} onFocus={onFocus}>
      <p id={`${id}-heading`} className="ask-missing__heading">
        {heading}
      </p>
      {pick && (
        <div className="shop-row__sizes" style={{ gridTemplateColumns: `repeat(${columns(pick.sizes.length)}, minmax(0, 1fr))` }}>
          {pick.sizes.map(({ size, label }) => (
            <button
              key={size}
              type="button"
              onClick={() => {
                if (pending.current) leave(pending.current);
                track('worn-size-added');
                save(tellSize(latest.current, { shop: pick.shop, kind: pick.kind, size, fit: 'right' }));
                onAnswered();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="girths">
        {fields.map((field) => (
          <LineField
            key={field}
            state={{
              ...state,
              edit(...typed) {
                state.edit(...typed);
                pending.current = field;
                pause.restart();
              },
              leave() {
                pause.cancel();
                afterPress(() => now.current(field));
              },
            }}
            field={field}
            label={`${field === 'chest' && record.bodyType === 'womens' ? 'Bust' : NAME[field]}, ${form.units === 'metric' ? 'cm' : 'in'}`}
            value={form.overrides[field]}
            patch={(text) => ({ overrides: { ...form.overrides, [field]: text } })}
            onEnter={(e) => enter(field, e.currentTarget.closest('[role=group]')!)}
          />
        ))}
      </div>
      {fields.map((field) => shown[field] && <FieldError key={field} id={errorId(field)} message={shown[field]} />)}
    </div>
  );
}
