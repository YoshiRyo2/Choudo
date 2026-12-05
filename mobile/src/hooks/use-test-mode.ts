import { isBoolean, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { DEV_TOOLS } from '@/utils/dev-tools';

import { usePersistentState } from './use-persistent-state';

/** Whether the hidden Test mode (for the fit testers) is on. */
export function useTestMode(): [boolean, (on: boolean) => void] {
  return usePersistentState<boolean>(STORAGE_KEYS.testMode, false, isBoolean);
}

/** Test mode where it counts: only where its switch exists (DEV_TOOLS), as on the web's devToolsOn. */
export function useTesting(): boolean {
  const [testMode] = useTestMode();
  return DEV_TOOLS && testMode;
}
