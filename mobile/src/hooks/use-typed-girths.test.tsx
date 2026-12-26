import { act, renderHook } from '@testing-library/react-native';

import { useBodyForm } from './use-body-form';
import { useTypedGirths } from './use-typed-girths';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

async function open(whenUp: (run: () => void) => void = (run) => run()) {
  const save = jest.fn();
  const { result } = await renderHook(() => useTypedGirths(useBodyForm({ bodyType: 'womens' }, 'imperial'), save, whenUp));
  const type = (field: 'chest' | 'waist', text: string) =>
    act(() => result.current.edit(field, { overrides: { ...result.current.form.overrides, [field]: text } }, text === ''));
  return { save, result, type };
}

test('a good number is saved 700 ms after she stops', async () => {
  const { save, type } = await open();
  await type('chest', '34.5');
  await wait(699);
  expect(save).not.toHaveBeenCalled();
  await wait(1);
  expect(save.mock.calls).toEqual([['chest']]);
});

test('a wrong number is never saved by a pause', async () => {
  const { save, type } = await open();
  await type('chest', '345');
  await wait(60_000);
  expect(save).not.toHaveBeenCalled();
});

test('leaving saves at once, and only once', async () => {
  const { save, type, result } = await open();
  await type('chest', '34.5');
  await type('waist', '28');
  await act(() => result.current.leaveAll());
  expect(save.mock.calls).toEqual([['chest'], ['waist']]);
  await act(() => result.current.leaveAll());
  await act(() => result.current.leave('waist'));
  await wait(5000);
  expect(save).toHaveBeenCalledTimes(2);
});

test('nothing is saved while a finger is down', async () => {
  const held: (() => void)[] = [];
  const { save, type } = await open((run) => void held.push(run));
  await type('chest', '34.5');
  await wait(700);
  expect(save).not.toHaveBeenCalled();
  await act(() => held.forEach((run) => run()));
  expect(save).toHaveBeenCalledTimes(1);
});
