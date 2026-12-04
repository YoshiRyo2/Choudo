// @vitest-environment jsdom
// Body-chart mode on the website: a Princess Polly US or Edikted link gets a size from the brand's body
// chart with nothing fetched, a why-line in the chart's terms, confidence at most fair, and no "Try it on".
import './ui/test/dom';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest';
import { inchesToCm } from '@choudo/core/domain/links';
import type { BodyInput } from '@choudo/core/domain/body';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { App } from './App';
import { track } from './ui/analytics';

// As on the public site today: no brand products, so it opens on Check.
vi.mock('./links/brandFeed', () => ({ BRAND_PRODUCTS: [] }));
vi.mock('./ui/analytics', async (original) => ({ ...(await original<typeof import('./ui/analytics')>()), track: vi.fn() }));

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

let fetchMock: Mock;

function open(body: BodyInput = TYPED) {
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(body));
  render(<App />);
  // Opening on Check counts check-opened; the tests below look at what comes after.
  vi.mocked(track).mockClear();
}

async function checkLink(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Paste a Uniqlo, Princess Polly or Edikted link' }), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Check size' }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const card = () => within(screen.getByTestId('body-chart-result'));
const answer = () => screen.getByTestId('body-chart-answer');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(track).mockClear();
  fetchMock = vi.fn(() => Promise.reject(new TypeError('no network in body-chart mode')));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
});

it('a Princess Polly dress: the size by their chart, why, fair confidence, their sizes; nothing fetched', async () => {
  open();
  await checkLink(`Is this my size? ${PP_DRESS}?variant=4567&utm_source=ig`);

  expect(card().getByText('Princess Polly')).toBeTruthy();
  expect(card().getByRole('heading', { name: 'Lucky One Lace Mini Dress Black' })).toBeTruthy();
  expect(card().getByRole('button', { name: 'Not a dress?' })).toBeTruthy();
  expect(within(answer()).getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(within(answer()).getByText('Your bust, waist and hips are all in their US 4.')).toBeTruthy();
  expect(screen.getByTestId('body-chart-trust').textContent).toBe(
    'Fair confidence: based on Princess Polly’s body chart, not this piece’s own measurements.',
  );
  expect(screen.getByTestId('body-chart-trust').className).toContain('is-fair');
  // No cm-of-room line, no percentages.
  expect(answer().textContent).not.toMatch(/cm|%/);

  // The sizes this piece is sold in (regular: US 0–12), the suggested one marked with your measurements.
  const sizes = within(screen.getByTestId('body-chart-sizes')).getAllByRole('listitem');
  expect(sizes.map((li) => li.querySelector('.size-chip__label')!.textContent)).toEqual(['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12']);
  expect(sizes[2]!.textContent).toBe('US 4bust, waist, hips');
  expect(sizes[2]!.querySelector('[aria-current="true"]')).not.toBeNull();

  // No photo, no drawing, no Try it on: one line says why.
  expect(card().queryByRole('button', { name: /Try it on/ })).toBeNull();
  expect(screen.queryByTestId('check-preview')).toBeNull();
  expect(card().getByText('Choudo can’t draw this on you: Princess Polly’s chart measures bodies, not this piece.')).toBeTruthy();

  const openAt = card().getByRole('link', { name: 'Open at Princess Polly' }) as HTMLAnchorElement;
  expect(openAt.href).toBe(PP_DRESS);
  expect(openAt.target).toBe('_blank');
  expect(openAt.rel).toBe('noopener noreferrer');

  // Counted as checked and as a body chart, never as unsupported; nothing asked of the network.
  expect(vi.mocked(track).mock.calls).toEqual([['link-checked'], ['body-chart-checked']]);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('the follow-up form gets only the cleaned link and the suggested size', async () => {
  open();
  await checkLink(`${PP_DRESS}?variant=4567`);
  const href = new URL((screen.getByTestId('fit-followup') as HTMLAnchorElement).href);
  expect([...href.searchParams]).toEqual([
    ['usp', 'pp_url'],
    ['entry.1646612076', PP_DRESS],
    ['entry.448297407', 'US 4'],
  ]);
  for (const n of ['165', '58', String(inchesToCm(34)), String(inchesToCm(27))]) expect(href.search).not.toContain(n);
});

it('an Edikted style code: asks what kind of piece; a rough guess from height and weight, with a way to add measurements', async () => {
  open(ESTIMATED);
  await checkLink(ED_CODE);

  expect(card().getByRole('heading', { name: 'Edikted piece' })).toBeTruthy();
  expect(card().getByText('What kind of piece is it?')).toBeTruthy();
  expect(screen.queryByTestId('body-chart-answer')).toBeNull();
  expect(screen.queryByTestId('fit-followup')).toBeNull();

  fireEvent.click(card().getByRole('button', { name: 'Bottoms' }));
  expect(within(answer()).getByText(/^By Edikted’s chart, you’re an? /)).toBeTruthy();
  const trust = screen.getByTestId('body-chart-trust');
  expect(trust.className).toContain('is-rough');
  // The estimated waist isn't used, so only the hips count toward the guess.
  expect(within(answer()).getByText(/Your waist is estimated, so it isn’t used\. Add your waist to count it\.$/)).toBeTruthy();
  expect(trust.textContent).toBe('Rough guess: your hips are estimated from height and weight. Add your measurement');
  expect(within(answer()).getByText('Based on Edikted’s body chart, not this piece’s own measurements.')).toBeTruthy();
  expect(card().getByRole('button', { name: 'Not bottoms?' })).toBeTruthy();

  fireEvent.click(within(trust).getByRole('button', { name: 'Add your measurement' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Your measurements' })).toBeTruthy();
});

it('an Edikted link from a collection reads its kind from the collection', async () => {
  open();
  await checkLink('https://edikted.com/collections/mini-dresses/products/s19743_burgundy?variant=1');
  expect(card().getByRole('button', { name: 'Not a dress?' })).toBeTruthy();
  expect(within(answer()).getByText(/^By Edikted’s chart, you’re an? /)).toBeTruthy();
  expect((card().getByRole('link', { name: 'Open at Edikted' }) as HTMLAnchorElement).href).toBe(ED_CODE);
});

it('“Not a dress?” changes the kind, and the answer uses only what that kind needs', async () => {
  // Bust in US 4, hips in US 10: as a dress the hips decide; as a top only the bust counts.
  open({ ...TYPED, overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(43) } });
  await checkLink(PP_DRESS);
  expect(within(answer()).getByText('By Princess Polly’s chart, you’re a US 10')).toBeTruthy();
  expect(within(answer()).getByText('Your hips are in their US 10, your bust and waist are both in their US 4, so US 10.')).toBeTruthy();

  fireEvent.click(card().getByRole('button', { name: 'Not a dress?' }));
  fireEvent.click(card().getByRole('button', { name: 'Top' }));
  expect(within(answer()).getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(within(answer()).getByText('Your bust is in their US 4.')).toBeTruthy();
});

it('bigger than a regular piece’s sizes: says so and points to the Curve range; no size for the form', async () => {
  open({ ...TYPED, overrides: { chestCm: inchesToCm(45), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) } });
  await checkLink(PP_DRESS);
  expect(within(answer()).getByText('Bigger than this piece’s largest size (US 12) by their chart.')).toBeTruthy();
  expect(within(answer()).getByText('Their Curve range goes up to US 20.')).toBeTruthy();
  const href = new URL((screen.getByTestId('fit-followup') as HTMLAnchorElement).href);
  expect(href.searchParams.has('entry.448297407')).toBe(false);
});

it('a page on their store that is not a product: asks for a product link, counts nothing', async () => {
  open();
  await checkLink('https://us.princesspolly.com/collections/dresses');
  expect(screen.getByTestId('check-error').textContent).toBe('Paste a product link from us.princesspolly.com.');
  expect(vi.mocked(track)).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});
