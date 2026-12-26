import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { DeviceEventEmitter, Keyboard, StyleSheet } from 'react-native';

import { KeypadHost, useKeypad, type KeypadStep } from './keypad';
import { LineField } from './line-field';

const pad = (screenY: number) => ({ duration: 250, endCoordinates: { screenX: 0, screenY, width: 393, height: 291 } });
const up = () => act(() => void DeviceEventEmitter.emit('keyboardWillShow', pad(561)));
const down = () => act(() => void DeviceEventEmitter.emit('keyboardWillHide', pad(852)));
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const button = (name: string) => screen.queryByRole('button', { name });

let keypad: ReturnType<typeof useKeypad>;
function Grab() {
  keypad = useKeypad();
  return null;
}
const open = () =>
  render(
    <KeypadHost>
      <Grab />
    </KeypadHost>,
  );

test('no bar without a number field in hand, or without the pad', async () => {
  await open();
  await up();
  expect(button('Done')).toBeNull();
  await down();
  await act(() => keypad.show({ done: () => {} }));
  expect(button('Done')).toBeNull();
});

test('Next and Done over the pad, each a full tap target; they go with it', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const [go, done] = [jest.fn(), jest.fn()];
  await open();
  await act(() => keypad.show({ next: { name: 'waist', go }, done }));
  await up();
  for (const name of ['Next: waist', 'Done']) expect(StyleSheet.flatten(button(name)!.props.style)).toMatchObject({ minHeight: 44 });
  await fireEvent.press(button('Next: waist')!);
  expect(go).toHaveBeenCalledTimes(1);
  expect(dismiss).not.toHaveBeenCalled();
  await fireEvent.press(button('Done')!);
  expect(done).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalledTimes(1);
  await down();
  expect(button('Done')).toBeNull();
  dismiss.mockRestore();
});

test('the last field has Done only', async () => {
  await open();
  await act(() => keypad.show({ done: () => {} }));
  await up();
  expect(screen.queryByText(/^Next/)).toBeNull();
  expect(button('Done')).toBeTruthy();
});

test('leaving one field for another keeps the bar', async () => {
  const first: KeypadStep = { done: () => {} };
  await open();
  await act(() => keypad.show(first));
  await up();
  await act(() => keypad.show({ next: { name: 'hips', go: () => {} }, done: () => {} }));
  await act(() => keypad.hide(first));
  await wait(1000);
  expect(button('Next: hips')).toBeTruthy();
});

test('on to a field with letters: the old bar doesn’t come back as the keyboard closes', async () => {
  const pounds: KeypadStep = { done: () => {} };
  await open();
  await act(() => keypad.show(pounds));
  await up();
  await act(() => keypad.hide(pounds));
  await wait(50);
  expect(screen.queryByText('Done')).toBeNull();
  await down();
  expect(screen.queryByText('Done', { includeHiddenElements: true })).toBeNull();
});

test('Done that goes on to another field leaves the pad up', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  await open();
  await act(() => keypad.show({ done: () => true }));
  await up();
  await fireEvent.press(button('Done')!);
  expect(dismiss).not.toHaveBeenCalled();
  dismiss.mockRestore();
});

describe('LineField', () => {
  function Field(props: Partial<React.ComponentProps<typeof LineField>>) {
    const [value, setValue] = useState('');
    return (
      <KeypadHost>
        <LineField label="Bust est., in" spoken="Bust, inches, estimated 35" value={value} onChangeText={setValue} onLeave={() => {}} estimate="35" {...props} />
      </KeypadHost>
    );
  }
  const input = () => screen.getByLabelText('Bust, inches, estimated 35');

  test('a decimal pad; only what can be a number gets in; the estimate is under it', async () => {
    await render(<Field />);
    expect(input().props.keyboardType).toBe('decimal-pad');
    expect(input().props.placeholder).toBe('35');
    await fireEvent.changeText(input(), '12a,5');
    expect(input().props.value).toBe('12,5');
  });

  test('in it, the bar shows its next step and Done as they are now', async () => {
    const [go, onDone, onLeave] = [jest.fn(), jest.fn(), jest.fn()];
    const { rerender } = await render(<Field next={{ name: 'waist', go: () => {} }} onDone={() => {}} />);
    await fireEvent(input(), 'focus');
    await up();
    await rerender(<Field next={{ name: 'waist', go }} onDone={onDone} onLeave={onLeave} />);
    await fireEvent.press(button('Next: waist')!);
    await fireEvent.press(button('Done')!);
    expect([go.mock.calls.length, onDone.mock.calls.length]).toEqual([1, 1]);
    await fireEvent(input(), 'blur');
    expect(onLeave).toHaveBeenCalledTimes(1);
    await wait(50);
    expect(button('Done')).toBeNull();
  });

  test('an error is read with the field', async () => {
    await render(<Field error="Bust should be 24–71 in." />);
    expect(input().props.accessibilityHint).toBe('Bust should be 24–71 in.');
  });

  test('a bra size has letters, the keyboard’s own Done and no bar', async () => {
    const onDone = jest.fn();
    await render(<Field text onDone={onDone} estimate={null} spoken="Bra size" />);
    const bra = screen.getByLabelText('Bra size');
    expect(bra.props).toMatchObject({ returnKeyType: 'done', autoCapitalize: 'characters' });
    expect(bra.props.keyboardType).toBeUndefined();
    await fireEvent.changeText(bra, '34dd');
    expect(bra.props.value).toBe('34dd');
    await fireEvent(bra, 'focus');
    await up();
    expect(button('Done')).toBeNull();
    await fireEvent(bra, 'submitEditing');
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
