import { act, fireEvent, screen } from '@testing-library/react-native';
import { DeviceEventEmitter } from 'react-native';

import { HANDOVER_MS } from '@/components/keypad';

/** What a phone does as she types, for tests on fake timers: fields are entered, left and typed in, with the number pad up. */

const pad = (screenY: number, height: number) => ({ duration: 250, endCoordinates: { screenX: 0, screenY, width: 393, height } });
let inField: string | null = null;

export const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
export const field = (name: string) => screen.getByLabelText(name);
export const text = (name: string): string => field(name).props.value;

/** Out of the field she's in, by a tap elsewhere or a scroll. */
export async function leave() {
  const from = inField;
  inField = null;
  if (from && screen.queryByLabelText(from)) await fireEvent(field(from), 'blur');
  await wait(HANDOVER_MS);
}
export async function enter(name: string) {
  if (inField === name) return;
  // iOS leaves the old field first; what waits for that must not take it for leaving.
  const from = inField;
  inField = name;
  if (from && screen.queryByLabelText(from)) await fireEvent(field(from), 'blur');
  await fireEvent(field(name), 'focus');
  await act(() => void DeviceEventEmitter.emit('keyboardWillShow', pad(561, 291)));
  // Nobody types sooner than this.
  await wait(HANDOVER_MS);
}
export async function type(name: string, value: string) {
  await enter(name);
  await fireEvent.changeText(field(name), value);
}
/** The bar's Done, and the pad going down. */
export async function done() {
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  await leave();
  await act(() => void DeviceEventEmitter.emit('keyboardWillHide', pad(852, 0)));
  await wait(250);
}
/** The bar's Next: it goes to `name`. (Refs' focus() does nothing in Jest.) */
export async function next(name: string, to: string) {
  await fireEvent.press(screen.getByRole('button', { name: `Next: ${name}` }));
  await enter(to);
}
export const forgetField = () => {
  inField = null;
};
