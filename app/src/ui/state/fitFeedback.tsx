import { createContext, useContext, useMemo, type ReactNode } from 'react';
import {
  answerFit,
  clearFitAnswer,
  isFitFeedbackList,
  recordShop,
  type FitAnswer,
  type FitFeedback,
} from '@choudo/core/ui-logic/state/fitFeedback';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { usePersistentState } from './usePersistentState';

/** "How did it fit?": what was shopped and the answers, kept once (in App) so every Shop and question share it. */
export interface FitFeedbackStore {
  entries: FitFeedback[];
  shop: (productId: string, size: string | null) => void;
  answer: (productId: string, answer: FitAnswer) => void;
  change: (productId: string) => void;
}

const FitFeedbackContext = createContext<FitFeedbackStore | null>(null);

/** Holds the list in this browser (`choudo.fitFeedback.v1`) for everything under it. */
export function FitFeedbackProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = usePersistentState<FitFeedback[]>(STORAGE_KEYS.fitFeedback, [], isFitFeedbackList);
  const store = useMemo<FitFeedbackStore>(
    () => ({
      entries,
      shop: (productId, size) => setEntries(recordShop(entries, productId, size, new Date())),
      answer: (productId, a) => setEntries(answerFit(entries, productId, a, new Date())),
      change: (productId) => setEntries(clearFitAnswer(entries, productId)),
    }),
    [entries, setEntries],
  );
  return <FitFeedbackContext.Provider value={store}>{children}</FitFeedbackContext.Provider>;
}

/** The shared list, or null outside a provider (nothing is kept then). */
export const useFitFeedback = (): FitFeedbackStore | null => useContext(FitFeedbackContext);
