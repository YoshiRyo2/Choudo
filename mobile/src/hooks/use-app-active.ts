import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Whether the app is the one she's looking at: false in the background, and while Control Center or the app switcher is over it. */
export function useAppActive(): boolean {
  const [active, setActive] = useState(() => AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => listener.remove();
  }, []);
  return active;
}
