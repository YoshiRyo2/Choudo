import { createContext, use, useState, type ReactElement, type ReactNode } from 'react';
import { hasSizes } from '@choudo/core/ui-logic/screens/yourSize';

import { ToTab } from '@/components/to-tab';

import { useRecord } from './use-record';

const StartedContext = createContext(false);

/** Whether there have been sizes since the app was opened: emptying a field afterwards doesn't take the tab bar away. */
export function StartedProvider({ children }: { children: ReactNode }) {
  const [record] = useRecord();
  const sized = hasSizes(record);
  const [started, setStarted] = useState(sized);
  if (sized && !started) setStarted(true);
  return <StartedContext value={sized || started}>{children}</StartedContext>;
}

export const useStarted = (): boolean => use(StartedContext);

/** What a screen draws instead of itself before there are sizes: the way to Your size. Null once there are. */
export function useWayIn(): ReactElement | null {
  return useStarted() ? null : <ToTab href="/your-size" />;
}
