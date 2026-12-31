// Body-chart mode on the phone: a Princess Polly US or Edikted link gets a size from the brand's body
// chart with nothing fetched, a why-line in the chart's terms, confidence at most fair, and no "Try it on".
import Storage from 'expo-sqlite/kv-store';
import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import type { BodyInput } from '@choudo/core/domain/body';
import { inchesToCm } from '@choudo/core/domain/links';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { type } from '@/tests/typing';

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
  await fireEvent.changeText(screen.getByLabelText('Product link'), text);
  await fireEvent.press(screen.getByRole('button', { name: 'Check size' }));
  await act(async () => {
    await Promise.resolve();
  });
}

const card = () => within(screen.getByTestId('body-chart-result'));
const tabs = () => within(card().getByLabelText('Sizes')).getAllByRole('button');
const picked = () => tabs().find((t) => t.props.accessibilityState?.selected)!.props.accessibilityLabel.replace(/^Size /, '');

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
  expect(card().getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(card().getByText('Your bust, waist and hips are all in their US 4.')).toBeTruthy();
  expect(card().getByText('Fair confidence, from your measurements.')).toBeTruthy();
  expect(card().getByText('Based on Princess Polly’s body chart, not this piece’s own measurements.')).toBeTruthy();
  expect(picked()).toBe('US 4');

  // Not in the catalogue: no photo, no drawing, no Try it on.
  expect(card().queryByText(/^Photo:/)).toBeNull();
  expect(card().queryByRole('button', { name: /Try it on/ })).toBeNull();
  expect(screen.queryByTestId('check-preview')).toBeNull();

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
  expect(card().queryByLabelText('Sizes')).toBeNull();

  await fireEvent.press(card().getByRole('button', { name: 'Kind: Bottoms' }));
  expect(card().getByText(/^By Edikted’s chart, you’re an? /)).toBeTruthy();
  // The estimated waist isn't used, so only the hips count toward the guess.
  expect(card().getByText(/Your waist is estimated, so it isn’t used\. Add your waist to count it\.$/)).toBeTruthy();
  expect(card().getByText('Rough guess, from your height and weight.')).toBeTruthy();
  expect(card().getByText('Based on Edikted’s body chart, not this piece’s own measurements.')).toBeTruthy();
  expect(card().getByRole('button', { name: 'Not bottoms?' })).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();

  await fireEvent.press(card().getByRole('button', { name: 'Add your measurement' }));
  expect(screen).toHavePathname('/your-size');
});

describe('a link that doesn’t say whose piece it is', () => {
  const UNISEX_JACKET = 'https://www.aloyoga.com/products/u4061p-alpine-hooded-jacket-espresso-heather';
  const womens = () => card().getByRole('button', { name: 'Women’s piece' });

  test('the answer lasts through “Add your measurement”, and the new number counts at once', async () => {
    Storage.setItemSync(STORAGE_KEYS.myShops, JSON.stringify(['alo']));
    await open(ESTIMATED);
    await checkLink(UNISEX_JACKET);
    await fireEvent.press(womens());
    await fireEvent.press(card().getByRole('button', { name: 'Add your measurement' }));
    expect(screen).toHavePathname('/your-size');
    await type('Bust, inches, estimated 34', '39');
    await act(async () => router.navigate('/check'));
    expect(womens().props.accessibilityState).toEqual({ selected: true });
    expect(card().getByText('By Alo Yoga’s chart, you’re an L')).toBeTruthy();
  });

  test('an answer is for its own piece: the next link asks again', async () => {
    // A men's body gets no brand products by default, so both links still ask if the weekly update adds one of them.
    await open({ heightCm: 178, weightKg: 75, bodyType: 'mens' });
    await checkLink(UNISEX_JACKET);
    await fireEvent.press(womens());
    await checkLink('https://www.aloyoga.com/products/u3031rg-accolade-crew-neck-pullover-vintage-pink');
    expect(womens().props.accessibilityState).toEqual({ selected: false });
    await fireEvent.press(womens());
    // A pullover: the jacket's "Top" isn't carried over either.
    expect(card().getByText('What kind of piece is it?')).toBeTruthy();
  });
});

test('a page on their store that is not a product: asks for a product link, remembers nothing', async () => {
  Storage.setItemSync(STORAGE_KEYS.testMode, 'true');
  await open();
  await checkLink('https://us.princesspolly.com/collections/dresses');
  expect(screen.getByTestId('check-error')).toHaveTextContent('Paste a product link from us.princesspolly.com.');
  expect(Storage.getItemSync(STORAGE_KEYS.unsupportedHosts)).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});
