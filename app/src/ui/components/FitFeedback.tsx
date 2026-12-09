import { useEffect, useRef } from 'react';
import {
  FIT_ANSWER_TEXT,
  FIT_ANSWERS,
  FIT_FEEDBACK_NOTE,
  fitAnswerLine,
  fitQuestion,
  type FitAnswer,
  type FitFeedback as Entry,
} from '@choudo/core/ui-logic/state/fitFeedback';
import './FitFeedback.css';

interface FitFeedbackProps {
  /** What was shopped (Shop was tapped for this product). */
  entry: Entry;
  onAnswer: (answer: FitAnswer) => void;
  onChange: () => void;
}

/**
 * "How did the M fit?" under Shop, after Shop was tapped: four answers, then the answer in words with Change.
 * Focus follows the swap (the tapped button is gone), never on first show.
 */
export function FitFeedback({ entry, onAnswer, onChange }: FitFeedbackProps) {
  const answered = entry.answer !== undefined;
  const target = useRef<HTMLButtonElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    target.current?.focus();
  }, [answered]);

  if (entry.answer !== undefined) {
    return (
      <div className="fit-feedback fit-feedback--answered">
        <p>{fitAnswerLine(entry.size, entry.answer)}</p>
        <button ref={target} type="button" className="button button--quiet button--small" onClick={onChange}>
          Change
        </button>
      </div>
    );
  }
  return (
    <fieldset className="fit-feedback">
      <legend>{fitQuestion(entry.size)}</legend>
      <div className="fit-feedback__answers">
        {FIT_ANSWERS.map((answer, i) => (
          <button
            key={answer}
            ref={i === 0 ? target : undefined}
            type="button"
            // Not buying isn't a fit: it reads as a way out, not a fourth size answer.
            className={`button button--small ${answer === 'didnt-buy' ? 'button--quiet' : 'button--outline'}`}
            onClick={() => onAnswer(answer)}
          >
            {FIT_ANSWER_TEXT[answer]}
          </button>
        ))}
      </div>
      <p className="fit-feedback__note">{FIT_FEEDBACK_NOTE}</p>
    </fieldset>
  );
}
