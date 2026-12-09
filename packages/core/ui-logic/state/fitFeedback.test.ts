import { describe, expect, it } from 'vitest';
import {
  answerFit,
  clearFitAnswer,
  FIT_ANSWERS,
  FIT_ANSWER_TEXT,
  feedbackFor,
  fitAnswerLine,
  fitQuestion,
  isFitFeedbackList,
  MAX_FIT_FEEDBACK,
  recordShop,
  type FitFeedback,
} from './fitFeedback';

const day = (d: number) => new Date(`2026-12-${String(d).padStart(2, '0')}T12:00:00Z`);

describe('fit feedback', () => {
  it('records a shop newest first, one entry per product', () => {
    let list = recordShop([], 'a', 'M', day(1));
    list = recordShop(list, 'b', null, day(2));
    list = recordShop(list, 'a', 'M', day(3));
    expect(list.map((f) => f.productId)).toEqual(['a', 'b']);
    expect(feedbackFor(list, 'a')).toEqual({ productId: 'a', size: 'M', shoppedAt: day(3).toISOString() });
    expect(feedbackFor(list, 'c')).toBeUndefined();
  });

  it('keeps an answer when the same size is shopped again, and asks again for a new size', () => {
    const answered = answerFit(recordShop([], 'a', 'M', day(1)), 'a', 'too-big', day(5));
    expect(feedbackFor(recordShop(answered, 'a', 'M', day(6)), 'a')).toMatchObject({ answer: 'too-big', shoppedAt: day(6).toISOString() });
    expect(feedbackFor(recordShop(answered, 'a', 'S', day(6)), 'a')).toEqual({ productId: 'a', size: 'S', shoppedAt: day(6).toISOString() });
  });

  it('answers only a product that was shopped, and can go back to the question', () => {
    const list = recordShop([], 'a', 'M', day(1));
    expect(answerFit(list, 'z', 'just-right', day(2))).toEqual(list);
    const answered = answerFit(list, 'a', 'just-right', day(2));
    expect(feedbackFor(answered, 'a')).toMatchObject({ answer: 'just-right', answeredAt: day(2).toISOString() });
    expect(clearFitAnswer(answered, 'a')).toEqual(list);
  });

  it('keeps at most MAX_FIT_FEEDBACK, dropping the oldest', () => {
    let list: FitFeedback[] = [];
    for (let i = 0; i <= MAX_FIT_FEEDBACK; i++) list = recordShop(list, `p${i}`, null, day(1));
    expect(list).toHaveLength(MAX_FIT_FEEDBACK);
    expect(feedbackFor(list, 'p0')).toBeUndefined();
  });

  it('reads back only well-formed lists', () => {
    const good = answerFit(recordShop([], 'a', 'M', day(1)), 'a', 'too-small', day(2));
    expect(isFitFeedbackList(good)).toBe(true);
    expect(isFitFeedbackList([])).toBe(true);
    expect(isFitFeedbackList({})).toBe(false);
    expect(isFitFeedbackList([{ productId: 'a', size: 3, shoppedAt: day(1).toISOString() }])).toBe(false);
    expect(isFitFeedbackList([{ productId: 'a', size: null, shoppedAt: 'soon' }])).toBe(false);
    expect(isFitFeedbackList([{ productId: 'a', size: null, shoppedAt: day(1).toISOString(), answer: 'meh' }])).toBe(false);
  });

  it('words the question and the answer', () => {
    expect(fitQuestion('M')).toBe('How did the M fit?');
    expect(fitQuestion(null)).toBe('How did it fit?');
    expect(FIT_ANSWERS.map((a) => FIT_ANSWER_TEXT[a])).toEqual(['Too small', 'Just right', 'Too big', 'Didn’t buy it']);
    expect(fitAnswerLine('US 4', 'too-small')).toBe('The US 4 was too small.');
    expect(fitAnswerLine(null, 'just-right')).toBe('It was just right.');
    expect(fitAnswerLine('M', 'didnt-buy')).toBe('You didn’t buy this one.');
  });
});
