import { act } from '@testing-library/react';

/** The entry before the app's own: being on it means Back left the site. */
const BEFORE_THE_APP = { beforeTheApp: true };

/** A browser's moves land a moment after they're asked for (an in-app Back's too). */
export const historySettled = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

/** Call before render: the app opens on an entry of its own, with one to leave to before it. */
export async function arriveAtApp(): Promise<void> {
  await historySettled();
  history.pushState(BEFORE_THE_APP, '');
  history.pushState(null, '');
}

/** The browser's or phone's own Back (edge swipe, Android Back). */
export async function browserBack(): Promise<void> {
  history.back();
  await historySettled();
}

export async function browserForward(): Promise<void> {
  history.forward();
  await historySettled();
}

export const hasLeftTheSite = (): boolean => (history.state as typeof BEFORE_THE_APP | null)?.beforeTheApp === true;
