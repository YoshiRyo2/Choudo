/**
 * "How did it fit?": after Shop on a brand product, the user can say how the size fit. Kept on the device only
 * (STORAGE_KEYS.fitFeedback), newest first; nothing is sent. One entry per product: shopping it again keeps the
 * answer unless the size changed, so a new size asks again.
 */

export const FIT_ANSWERS = ['too-small', 'just-right', 'too-big', 'didnt-buy'] as const;
export type FitAnswer = (typeof FIT_ANSWERS)[number];

export interface FitFeedback {
  /** The brand product's id (BrandProduct.id). */
  productId: string;
  /** The size Shop named, or null when it named none. */
  size: string | null;
  /** When Shop was last tapped (ISO timestamp). */
  shoppedAt: string;
  answer?: FitAnswer;
  answeredAt?: string;
}

/** The most kept; the oldest go first. */
export const MAX_FIT_FEEDBACK = 100;

/** The entry for a product, if Shop was tapped for it. */
export const feedbackFor = (list: readonly FitFeedback[], productId: string): FitFeedback | undefined =>
  list.find((f) => f.productId === productId);

/** Shop was tapped: the product goes first. Its answer stays unless the size is a different one. */
export function recordShop(list: readonly FitFeedback[], productId: string, size: string | null, now: Date): FitFeedback[] {
  const before = feedbackFor(list, productId);
  const keep = before?.answer !== undefined && before.size === size;
  const entry: FitFeedback = keep ? { ...before, shoppedAt: now.toISOString() } : { productId, size, shoppedAt: now.toISOString() };
  return [entry, ...list.filter((f) => f.productId !== productId)].slice(0, MAX_FIT_FEEDBACK);
}

/** The user's answer for a product they shopped (nothing changes for one they didn't). */
export function answerFit(list: readonly FitFeedback[], productId: string, answer: FitAnswer, now: Date): FitFeedback[] {
  return list.map((f) => (f.productId === productId ? { ...f, answer, answeredAt: now.toISOString() } : f));
}

/** Back to the question (the user wants to change the answer). */
export function clearFitAnswer(list: readonly FitFeedback[], productId: string): FitFeedback[] {
  return list.map((f) => {
    if (f.productId !== productId) return f;
    const { answer: _answer, answeredAt: _answeredAt, ...rest } = f;
    return rest;
  });
}

const isIso = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** Guard for what's read back from storage. */
export function isFitFeedbackList(value: unknown): value is FitFeedback[] {
  return (
    Array.isArray(value) &&
    value.every((f) => {
      if (typeof f !== 'object' || f === null) return false;
      const e = f as Record<string, unknown>;
      return (
        typeof e.productId === 'string' &&
        (e.size === null || typeof e.size === 'string') &&
        isIso(e.shoppedAt) &&
        (e.answer === undefined || (FIT_ANSWERS as readonly unknown[]).includes(e.answer)) &&
        (e.answeredAt === undefined || isIso(e.answeredAt))
      );
    })
  );
}

/** The question under Shop, once Shop was tapped. */
export const fitQuestion = (size: string | null): string => (size === null ? 'How did it fit?' : `How did the ${size} fit?`);

/** The answers, in the order they're offered. */
export const FIT_ANSWER_TEXT: Readonly<Record<FitAnswer, string>> = {
  'too-small': 'Too small',
  'just-right': 'Just right',
  'too-big': 'Too big',
  'didnt-buy': 'Didn’t buy it',
};

/** What the user said, shown in place of the question. */
export function fitAnswerLine(size: string | null, answer: FitAnswer): string {
  if (answer === 'didnt-buy') return 'You didn’t buy this one.';
  const piece = size === null ? 'It' : `The ${size}`;
  return answer === 'just-right' ? `${piece} was just right.` : `${piece} was ${FIT_ANSWER_TEXT[answer].toLowerCase()}.`;
}

/** Under the question: who sees the answer (nobody else; nothing uses it yet). */
export const FIT_FEEDBACK_NOTE = 'Only you see your answer. It stays on this device.';
