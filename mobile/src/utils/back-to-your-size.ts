import { router } from 'expo-router';

/** From a page over Your size, back to it; on a cold start there's nothing under the page yet. */
export function backToYourSize() {
  if (router.canGoBack()) router.back();
  else router.replace('/your-size');
}
