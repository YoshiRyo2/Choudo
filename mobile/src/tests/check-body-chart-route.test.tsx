// Body-chart mode on the phone: a Princess Polly US or Edikted link gets a size from the brand's body
// chart with nothing fetched, a why-line in the chart's terms, confidence at most fair, and no "Try it on".
import Storage from 'expo-sqlite/kv-store';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import type { BodyInput } from '@choudo/core/domain/body';
import { inchesToCm } from '@choudo/core/domain/links';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })) }));

const appDir = './src/app';
const PP_DRESS = 'https://us.princesspolly.com/products/lucky-one-lace-mini-dress-black';
const ED_CODE = 'https://edikted.com/products/s19743_burgundy';
/** Bust, waist and hips typed in: Princess Polly's US 4 (34, 27, 37 in). */
const TYPED: BodyInput = {
  heightCm: 165,
  weightKg: 58,
  bodyType: 'womens',
  overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) },
};
/** Height and weight only: every girth estimated. */
const ESTIMATED: BodyInput = { heightCm: 163, weightKg: 56, bodyType: 'womens' };

let fetchMock: jest.Mock;

async function open(body: BodyInput = TYPED) {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(body));
  await renderRouter(appDir, { initialUrl: '/check' });
}

async function checkLink(text: string) {
  await fireEvent.changeText(screen.getByLabelText('Paste a Uniqlo, Zara, Princess Polly or Edikted link'), text);
  await fireEvent.press(screen.getByRole('button', { name: 'Check size' }));
  await act(async () => {
    await Promise.resolve();
  });
}

const card = () => within(screen.getByTestId('body-chart-result'));
const answer = () => within(screen.getByTestId('body-chart-answer'));

beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
  fetchMock = jest.fn(() => Promise.reject(new TypeError('no network in body-chart mode')));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

test('a Princess Polly dress: the size by their chart, why, fair confidence, their sizes; nothing fetched', async () => {
  await open();
  await checkLink(`Is this my size? ${PP_DRESS}?variant=4567&utm_source=ig`);

  expect(card().getByText('Princess Polly')).toBeTruthy();
  expect(card().getByRole('header', { name: 'Lucky One Lace Mini Dress Black' })).toBeTruthy();
  expect(card().getByRole('button', { name: 'Not a dress?' })).toBeTruthy();
  expect(answer().getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(answer().getByText('Your bust, waist and hips are all in their US 4.')).toBeTruthy();
  expect(screen.getByTestId('body-chart-trust')).toHaveTextContent(
    'Fair confidence: based on Princess Polly’s body chart, not this piece’s own measurements.',
  );
  expect(screen.getByTestId('body-chart-size-US 4').props.accessibilityState).toEqual({ selected: true });

  // No photo, no drawing, no Try it on: one line says why.
  expect(card().queryByRole('button', { name: /Try it on/ })).toBeNull();
  expect(screen.queryByTestId('check-preview')).toBeNull();
  expect(card().getByText('Choudo can’t draw this on you: Princess Polly’s chart measures bodies, not this piece.')).toBeTruthy();

  await act(() => fireEvent.press(card().getByRole('button', { name: 'Open at Princess Polly' })));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(PP_DRESS);

  // Never stored, never counted as unsupported, nothing asked of the network.
  expect(Storage.getItemSync(STORAGE_KEYS.fetched)).toBeNull();
  expect(Storage.getItemSync(STORAGE_KEYS.unsupportedHosts)).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('an Edikted style code: asks what kind of piece; a rough guess from height and weight, with a way to add measurements', async () => {
  await open(ESTIMATED);
  await checkLink(ED_CODE);

  expect(card().getByRole('header', { name: 'Edikted piece' })).toBeTruthy();
  expect(card().getByText('What kind of piece is it?')).toBeTruthy();
  expect(screen.queryByTestId('body-chart-answer')).toBeNull();

  await fireEvent.press(card().getByRole('button', { name: 'Bottoms' }));
  expect(answer().getByText(/^By Edikted’s chart, you’re an? /)).toBeTruthy();
  // The estimated waist isn't used, so only the hips count toward the guess.
  expect(answer().getByText(/Your waist is estimated, so it isn’t used\. Add your waist to count it\.$/)).toBeTruthy();
  expect(screen.getByTestId('body-chart-trust')).toHaveTextContent(
    'Rough guess: your hips are estimated from height and weight. Add your measurement',
  );
  expect(answer().getByText('Based on Edikted’s body chart, not this piece’s own measurements.')).toBeTruthy();
  expect(card().getByRole('button', { name: 'Not bottoms?' })).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();

  await fireEvent.press(answer().getByRole('link', { name: 'Add your measurement' }));
  expect(screen).toHavePathname('/your-size');
});

test('a page on their store that is not a product: asks for a product link, remembers nothing', async () => {
  Storage.setItemSync(STORAGE_KEYS.testMode, 'true');
  await open();
  await checkLink('https://us.princesspolly.com/collections/dresses');
  expect(screen.getByTestId('check-error')).toHaveTextContent('Paste a product link from us.princesspolly.com.');
  expect(Storage.getItemSync(STORAGE_KEYS.unsupportedHosts)).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});
