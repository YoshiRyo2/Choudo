import { AccessibilityInfo, type HostInstance } from 'react-native';

/** Moves VoiceOver to something, once the screen has settled: what she pressed is gone, or has changed. */
export function readFrom(view: () => HostInstance | null | undefined) {
  setTimeout(() => {
    const at = view();
    if (at) AccessibilityInfo.sendAccessibilityEvent(at, 'focus');
  });
}
