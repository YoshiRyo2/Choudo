import { usePersistentState } from './use-persistent-state';

/** For you as a photo grid, or one card at a time. */
export type ForYouView = 'grid' | 'swipe';

/** Where the Grid / Swipe switch is kept on the device. */
export const FOR_YOU_VIEW_KEY = 'choudo.forYou.view';

const isForYouView = (v: unknown): v is ForYouView => v === 'grid' || v === 'swipe';

/** The Grid / Swipe switch at the top of For you, remembered on the device (Grid to start with). */
export function useForYouView(): [ForYouView, (view: ForYouView) => void] {
  return usePersistentState<ForYouView>(FOR_YOU_VIEW_KEY, 'grid', isForYouView);
}
