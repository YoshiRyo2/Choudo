import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { useAppActive } from './use-app-active';

test('the app is active until it goes to the background, and again once it’s back', async () => {
  let tell: (state: AppStateStatus) => void = () => {};
  const remove = jest.fn();
  const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    tell = listener as typeof tell;
    return { remove } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  const { result, unmount } = await renderHook(useAppActive);
  expect(result.current).toBe(true);
  for (const [state, active] of [['inactive', false], ['background', false], ['active', true]] as const) {
    await act(() => tell(state));
    expect(result.current).toBe(active);
  }
  await unmount();
  expect(remove).toHaveBeenCalled();
  listen.mockRestore();
});
