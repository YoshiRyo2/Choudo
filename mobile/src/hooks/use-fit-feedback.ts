import { isFitFeedbackList, type FitFeedback } from '@choudo/core/ui-logic/state/fitFeedback';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { usePersistentState } from './use-persistent-state';

/** "How did it fit?": brand products Shop was tapped for, and the answers (this phone only; the website's twin is in App). */
export function useFitFeedback(): [FitFeedback[], (next: FitFeedback[]) => void] {
  return usePersistentState<FitFeedback[]>(STORAGE_KEYS.fitFeedback, [], isFitFeedbackList);
}
