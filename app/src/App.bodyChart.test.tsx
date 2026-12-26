// @vitest-environment jsdom
// Body-chart mode on the website: a Princess Polly US or Edikted link gets a size from the brand's body
// chart with nothing fetched, a sentence for every size in the chart's terms, confidence at most fair, and no "Try it on".
import './ui/test/dom';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { inchesToCm, type BrandProduct } from '@choudo/core/domain/links';
import type { BodyInput } from '@choudo/core/domain/body';
import type { BodyRecord, WornFit, WornSize } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { App } from './App';
import { browserBack } from './ui/test/browserHistory';
import { track } from './ui/analytics';

// None unless a test adds some, as on the public site today.
const feed = vi.hoisted(() => ({ products: [] as BrandProduct[] }));
vi.mock('./links/brandFeed', () => ({
  get BRAND_PRODUCTS() {
    return feed.products;
  },
}));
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

/** FAKE: made-up products, sized by the brands' real charts. */
const edikted = (n: number, more: Partial<BrandProduct> = {}): BrandProduct => ({
  id: `edikted:${n}`,
  chartKey: 'edikted',
  handle: `lace-dress-${n}`,
  title: `Lace Dress ${n}`,
  url: `https://edikted.com/products/lace-dress-${n}`,
  photos: ['https://cdn.shopify.com/a.jpg'],
  price: { amount: 34.5, currency: 'USD' },
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  sizesInStock: ['S', 'M', 'L', 'XL'],
  kind: 'dress',
  publishedAt: '2026-11-28T18:00:00.000Z',
  ...more,
});
const PP_SIZES = ['US 0', 'US 2', 'US 4', 'US 6'];
const polly = (n: number, more: Partial<BrandProduct> = {}) =>
  edikted(n, { id: `princesspolly:${n}`, chartKey: 'princesspolly', title: `Polly Dress ${n}`, sizes: PP_SIZES, sizesInStock: PP_SIZES, ...more });
const inches = (bust: number, waist: number, hips: number): BodyInput => ({
  ...TYPED,
  overrides: { chestCm: inchesToCm(bust), waistCm: inchesToCm(waist), hipsCm: inchesToCm(hips) },
});
/** All in Edikted's M. */
const ALL_M = inches(34.5, 28, 37.5);
/** Edikted: bust and waist in M, hips between M and L. Princess Polly: all in US 6. */
const SPLIT = inches(35.4, 29, 38.8);

let fetchMock: Mock;

function open(body: BodyRecord = TYPED) {
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(body));
  render(<App />);
  // With brand products the site opens on For you.
  fireEvent.click(screen.getByRole('button', { name: 'Check a link' }));
  // Opening on Check counts check-opened; the tests below look at what comes after.
  vi.mocked(track).mockClear();
}

async function checkLink(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Product link' }), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Check size' }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const card = () => within(screen.getByTestId('body-chart-result'));
const trust = () => document.querySelector('.brand-fit__trust')!.textContent;
const tabs = () => within(card().getByRole('group', { name: 'Sizes' })).getAllByRole('button');
const pressed = () => tabs().find((t) => t.getAttribute('aria-pressed') === 'true')!.textContent;
const pick = (size: string) => fireEvent.click(card().getByRole('button', { name: size }));
const tag = () => document.querySelector('[data-testid="body-chart-result"] .hang-tag')?.textContent;
const better = () => screen.queryByRole('region', { name: 'These fit you better' });
const forLess = () => screen.queryByRole('region', { name: 'Similar for less' });

beforeEach(() => {
  feed.products = [];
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
  expect(card().getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(card().getByText('Your bust, waist and hips are all in their US 4.')).toBeTruthy();
  expect(trust()).toBe('Fair confidence, from your measurements.');
  expect(card().getByText('Based on Princess Polly’s body chart, not this piece’s own measurements.')).toBeTruthy();
  // No cm-of-room line, no percentages.
  expect(screen.getByTestId('body-chart-result').textContent).not.toMatch(/cm|%/);

  // The sizes this piece is sold in (regular: US 0–12), opened on yours.
  expect(tabs().map((t) => t.textContent)).toEqual(['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12']);
  expect(pressed()).toBe('US 4');

  // Not in the catalogue: no photo and nothing pinned to it. Never a drawing or Try it on.
  expect(card().queryByRole('img')).toBeNull();
  expect(tag()).toBeUndefined();
  expect(card().queryByRole('button', { name: /Try it on/ })).toBeNull();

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
  expect(card().queryByRole('group', { name: 'Sizes' })).toBeNull();
  expect(screen.queryByTestId('fit-followup')).toBeNull();

  fireEvent.click(card().getByRole('button', { name: 'Bottoms' }));
  expect(card().getByText(/^By Edikted’s chart, you’re an? /)).toBeTruthy();
  // The estimated waist isn't used, so only the hips count toward the guess.
  expect(card().getByText(/Your waist is estimated, so it isn’t used\. Add your waist to count it\.$/)).toBeTruthy();
  expect(trust()).toBe('Rough guess, from your height and weight. Add your measurement');
  expect(card().getByText('Based on Edikted’s body chart, not this piece’s own measurements.')).toBeTruthy();
  expect(card().getByRole('button', { name: 'Not bottoms?' })).toBeTruthy();

  fireEvent.click(card().getByRole('button', { name: 'Add your measurement' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Your size, shop by shop.' })).toBeTruthy();
});

it('an Edikted link from a collection reads its kind from the collection', async () => {
  open();
  await checkLink('https://edikted.com/collections/mini-dresses/products/s19743_burgundy?variant=1');
  expect(card().getByRole('button', { name: 'Not a dress?' })).toBeTruthy();
  expect(card().getByText(/^By Edikted’s chart, you’re an? /)).toBeTruthy();
  expect((card().getByRole('link', { name: 'Open at Edikted' }) as HTMLAnchorElement).href).toBe(ED_CODE);
});

it('“Not a dress?” changes the kind, and the answer uses only what that kind needs', async () => {
  // Bust in US 4, hips in US 10: as a dress the hips decide; as a top only the bust counts.
  open({ ...TYPED, overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(43) } });
  await checkLink(PP_DRESS);
  expect(card().getByText('By Princess Polly’s chart, you’re a US 10')).toBeTruthy();
  expect(card().getByText('Your hips are in their US 10, your bust and waist are both in their US 4, so US 10.')).toBeTruthy();

  fireEvent.click(card().getByRole('button', { name: 'Not a dress?' }));
  fireEvent.click(card().getByRole('button', { name: 'Top' }));
  expect(card().getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(card().getByText('Your bust is in their US 4.')).toBeTruthy();
});

it('bigger than a regular piece’s sizes: says so and points to the Curve range; no size for the form', async () => {
  open({ ...TYPED, overrides: { chestCm: inchesToCm(45), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) } });
  await checkLink(PP_DRESS);
  expect(card().getByText('Bigger than this piece’s largest size (US 12) by their chart.')).toBeTruthy();
  expect(card().getByText('Their Curve range goes up to US 20.')).toBeTruthy();
  // That comes first, then the sizes, opened on the closest.
  const text = screen.getByTestId('body-chart-result').textContent!;
  expect(text.indexOf('Their Curve range')).toBeLessThan(text.indexOf('US 0'));
  expect(pressed()).toBe('US 12');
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

describe('sizes she told us she wears', () => {
  const wears = (kind: WornSize['kind'], size: string, fit: WornFit = 'right', shop: WornSize['shop'] = 'edikted'): WornSize => ({ shop, kind, size, fit });
  const wearing = (...worn: WornSize[]): BodyRecord => ({ bodyType: 'womens', worn });
  const ED_TOP = 'https://edikted.com/products/old-lace-top';
  const ED_DRESS = 'https://edikted.com/products/old-lace-dress';
  const ED_SKIRT = 'https://edikted.com/products/old-lace-skirt';
  const sentence = () => document.querySelector('.brand-fit__sentence')?.textContent;
  const formSize = () => new URL((screen.getByTestId('fit-followup') as HTMLAnchorElement).href).searchParams.get('entry.448297407');
  const sizeRow = () => card().queryByRole('group', { name: 'Sizes' });
  const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.body)!) as BodyRecord;

  it('a link from the shop and kind she gave us: her own size, as the reason', async () => {
    feed.products = [polly(1, { kind: 'top', title: 'Polly Top' })];
    open(wearing(wears('top', 'M')));
    await checkLink(ED_TOP);
    expect(pressed()).toBe('M');
    expect(sentence()).toBe('You wear an M here.');
    expect(trust()).toBe('Fair confidence: it’s the size you wear there.');
    pick('S');
    expect(sentence()).toBe('S is a size smaller than you wear here.');
    pick('XL');
    expect(sentence()).toBe('XL is 2 sizes bigger than you wear here.');
    expect(better()).toBeNull();
    expect(formSize()).toBeNull();
  });

  it.each([
    ['tight', 'L', 'Your M is a bit tight, so try an L.'],
    ['loose', 'S', 'Your M is a bit loose, so try an S.'],
  ] as const)('hers is a bit %s: the next size, and why', async (fit, size, why) => {
    open(wearing(wears('top', 'M', fit)));
    await checkLink(ED_TOP);
    expect(pressed()).toBe(size);
    expect(sentence()).toBe(why);
    pick('M');
    expect(sentence()).toBe('M is the size you wear here.');
  });

  it('her own size is the reason, so the chart’s headline is left out', async () => {
    for (const fit of ['right', 'tight', 'loose'] as const) {
      open(wearing(wears('top', 'M', fit)));
      await checkLink(ED_TOP);
      expect(card().queryByText(/^By Edikted’s chart/)).toBeNull();
      cleanup();
    }
  });

  it('loose in their smallest size: says so once, never “may be loose”, and offers nothing better', async () => {
    feed.products = [polly(1, { kind: 'top', title: 'Polly Top' })];
    open(wearing(wears('top', 'XS', 'loose')));
    await checkLink(ED_TOP);
    expect(sentence()).toBe('Your XS is a bit loose, and it’s their smallest size.');
    expect(screen.getByTestId('body-chart-result').textContent).not.toContain('may be loose');
    expect(better()).toBeNull();
  });

  it('a dress, from her top and bottoms there: a waist she hasn’t typed isn’t counted', async () => {
    open(wearing(wears('top', 'S'), wears('bottoms', 'M')));
    await checkLink(ED_DRESS);
    expect(pressed()).toBe('M');
    expect(sentence()).toBe('Your hips are in their M, your bust is in their S, so M. Your waist is estimated, so it isn’t used. Add your waist to count it.');
    pick('L');
    expect(sentence()).toBe('By their chart, L is roomy for your bust and hips.');
  });

  it('another kind there keeps the ordinary lines', async () => {
    open({ ...wearing(wears('top', 'M')), overrides: { hipsCm: 96 } });
    await checkLink(ED_SKIRT);
    expect(sentence()).toBe('Your hips are in their M.');
    expect(trust()).toBe('Fair confidence, from your measurements.');
  });

  it('another shop: the size her own points to, and which shop it’s from', async () => {
    open(wearing(wears('top', 'M')));
    await checkLink('https://us.princesspolly.com/products/lace-top');
    expect(card().getByText(/^By Princess Polly’s chart, you’re an? US /)).toBeTruthy();
    expect(trust()).toBe('Fair confidence, from your M at Edikted.');
    expect(formSize()).toBe(pressed());
  });

  it('the follow-up form never gets a size at a shop she named, whatever the kind and wherever it came from', async () => {
    open({ ...wearing(wears('bottoms', 'L')), overrides: { chestCm: 88 } });
    await checkLink(ED_DRESS);
    expect(pressed()).toBe('L');
    expect(formSize()).toBeNull();
    cleanup();

    open({ ...wearing(wears('bottoms', 'L', 'right', 'ohpolly')), overrides: { chestCm: 88 } });
    await checkLink('https://us.ohpolly.com/products/lace-top');
    expect(formSize()).toBeNull();
    await checkLink(ED_TOP);
    expect(formSize()).toBe('M');
  });

  it.each<[string, BodyRecord]>([
    ['while he shops men’s clothes', { bodyType: 'mens', heightCm: 178, weightKg: 80, worn: [wears('top', 'M')] }],
    ['when the shop’s chart no longer has it', { bodyType: 'womens', worn: [wears('top', 'XXL')], overrides: { chestCm: 88 } }],
  ])('nor %s, though the size isn’t used then', async (_, record) => {
    open(record);
    await checkLink(ED_TOP);
    // The answer is from the measurements, and would go out at any other shop.
    expect(pressed()).toBeTruthy();
    expect(sentence()).not.toContain('wear');
    expect(formSize()).toBeNull();
    await checkLink('https://us.princesspolly.com/products/lace-top');
    expect(formSize()).toBe(pressed());
  });

  it('a Princess Polly piece that isn’t Curve, for a US 14: stops at US 12 and names Curve', async () => {
    open(wearing(wears('top', 'US 14', 'right', 'princesspolly')));
    await checkLink('https://us.princesspolly.com/products/lace-top');
    expect(card().getByText('Bigger than this piece’s largest size (US 12) by their chart.')).toBeTruthy();
    expect(card().getByText('Their Curve range goes up to US 20.')).toBeTruthy();
  });

  describe('Oh Polly, which sells in letters and in numbers', () => {
    const taped = (chestCm: number, hipsCm: number): BodyRecord => ({ bodyType: 'womens', overrides: { chestCm, hipsCm } });
    const TOP = 'https://us.ohpolly.com/products/lace-top';
    const SKIRT = 'https://us.ohpolly.com/products/lace-skirt';

    it('both, letters first; the size row in letters', async () => {
      open(taped(88.3, 101));
      await checkLink(TOP);
      expect(card().getByText('You’re an S, or a 4 if it’s sold in numbers.')).toBeTruthy();
      expect(card().queryByText(/^By Oh Polly’s chart/)).toBeNull();
      expect(tabs().map((t) => t.textContent)).toEqual(['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL']);
      expect(pressed()).toBe('S');
      await checkLink(SKIRT);
      expect(card().getByText('You’re an M, or a 6 if it’s sold in numbers.')).toBeTruthy();
      expect(pressed()).toBe('M');
    });

    it('a men’s body: the women’s chart, said to be one', async () => {
      open({ bodyType: 'mens', heightCm: 178, weightKg: 75 });
      await checkLink(TOP);
      expect(card().getByText(/^By Oh Polly’s women’s chart, you’re an? /)).toBeTruthy();
      expect(card().queryByText(/sold in numbers/)).toBeNull();
    });

    it('past the numbers, and past both', async () => {
      open(taped(116, 123));
      await checkLink(TOP);
      expect(card().getByText('You’re an XXL. Their number sizes stop at 14.')).toBeTruthy();
      await checkLink(SKIRT);
      expect(card().getByText('You’re an XXL. Their number sizes stop at 14.')).toBeTruthy();
      cleanup();
      open(taped(130, 123));
      await checkLink(TOP);
      expect(card().getByText('Bigger than their largest size (XXL) by their chart.')).toBeTruthy();
    });

    it('a piece in the catalogue: its own sizes only', async () => {
      const sizes = ['0', '2', '4', '6'];
      feed.products = [edikted(1, { id: 'ohpolly:1', chartKey: 'ohpolly', handle: 'lace-top', url: TOP, kind: 'top', sizes, sizesInStock: sizes })];
      open(taped(88.3, 101));
      await checkLink(TOP);
      expect(tabs().map((t) => t.textContent)).toEqual(sizes);
      expect(pressed()).toBe('4');
      expect(screen.getByTestId('body-chart-result').textContent).not.toContain('sold in numbers');
    });
  });

  describe('when something is missing, it asks in place', () => {
    const asks = (name: string) => card().queryByRole('group', { name });
    const type = (name: string, value: string) => {
      const input = card().getByRole('textbox', { name });
      input.focus();
      fireEvent.change(input, { target: { value } });
      fireEvent.keyDown(input, { key: 'Enter' });
    };

    function expectNoAnswer() {
      expect(sizeRow()).toBeNull();
      expect(sentence()).toBeUndefined();
      expect(screen.getByTestId('body-chart-result').textContent).not.toMatch(/confidence|Rough guess|Based on|you’re/);
      expect(formSize()).toBeNull();
      expect(card().getByRole('link', { name: /^Open at/ })).toBeTruthy();
    }

    it('a dress, from only her top: her bottoms size there sizes it at once, and is saved', async () => {
      open(wearing(wears('top', 'M')));
      await checkLink(ED_DRESS);
      expectNoAnswer();
      const ask = asks('What size bottoms do you wear at Edikted?')!;
      expect(within(ask).getAllByRole('textbox')).toHaveLength(2);
      const large = within(ask).getByRole('button', { name: 'L' });
      large.focus();
      fireEvent.click(large, { detail: 0 });

      expect(asks('What size bottoms do you wear at Edikted?')).toBeNull();
      expect(pressed()).toBe('L');
      expect(card().getByText('By Edikted’s chart, you’re an L')).toBeTruthy();
      expect(saved()).toEqual(wearing(wears('top', 'M'), wears('bottoms', 'L')));
      // What was tapped is gone, so focus goes to the answer that took its place.
      expect(document.activeElement!.textContent).toContain('By Edikted’s chart, you’re an L');
    });

    it('or her waist or hips, typed', async () => {
      open(wearing(wears('top', 'M')));
      await checkLink(ED_DRESS);
      type('Hips, in', '37.5');
      expect(pressed()).toBe('M');
      expect(saved()).toMatchObject({ worn: [wears('top', 'M')], overrides: { hipsCm: expect.closeTo(95.25) } });
      expect(document.activeElement!.textContent).toContain('By Edikted’s chart, you’re an M');
    });

    it('a number still being typed: the answer follows it, under the question', async () => {
      open(wearing(wears('top', 'M')));
      await checkLink(ED_DRESS);
      vi.useFakeTimers();
      try {
        const hips = card().getByRole<HTMLInputElement>('textbox', { name: 'Hips, in' });
        act(() => hips.focus());
        fireEvent.change(hips, { target: { value: '38' } });
        act(() => void vi.advanceTimersByTime(900));
        expect(pressed()).toBe('M');
        fireEvent.change(hips, { target: { value: '38.8' } });
        act(() => void vi.advanceTimersByTime(900));
        expect(pressed()).toBe('L');
        expect(document.activeElement).toBe(hips);
        act(() => screen.getByLabelText('Product link').focus());
        act(() => void vi.advanceTimersByTime(0));
        expect(asks('What size bottoms do you wear at Edikted?')).toBeNull();
        expect(pressed()).toBe('L');
        expect(document.activeElement).toBe(screen.getByLabelText('Product link'));
      } finally {
        vi.useRealTimers();
      }
    });

    it('several shops: her size at the one the piece is from', async () => {
      open(wearing(wears('top', 'M'), wears('top', 'M', 'right', 'whitefox')));
      await checkLink('https://whitefoxboutique.com/products/lace-dress');
      expect(asks('What size bottoms do you wear at White Fox?')).toBeTruthy();
    });

    it('only a typed bust: the fields alone', async () => {
      open({ bodyType: 'womens', overrides: { chestCm: 88 } });
      await checkLink(ED_DRESS);
      expectNoAnswer();
      expect(within(asks('Dresses need your waist or hips too.')!).queryByRole('button')).toBeNull();
      await checkLink(ED_SKIRT);
      expect(asks('Bottoms need your waist or hips.')).toBeTruthy();
    });

    it('a top, from only her hips or her bottoms size', async () => {
      open({ bodyType: 'womens', overrides: { hipsCm: 96 } });
      await checkLink(ED_TOP);
      expectNoAnswer();
      expect(asks('Tops need your bust.')).toBeTruthy();
      cleanup();
      open(wearing(wears('bottoms', 'M')));
      await checkLink(ED_TOP);
      expect(asks('What size top do you wear at Edikted?')).toBeTruthy();
    });

    it('a piece in the catalogue: no size on its photo, and nothing suggested, until she answers', async () => {
      feed.products = [edikted(1), edikted(2, { price: { amount: 10, currency: 'USD' } }), polly(3)];
      open(wearing(wears('top', 'M')));
      await checkLink(feed.products[0]!.url);
      expect(tag()).toBeUndefined();
      expect(better()).toBeNull();
      expect(forLess()).toBeNull();
      expect(card().getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
      fireEvent.click(card().getByRole('button', { name: 'M' }));
      expect(tag()).toBe('M your size');
    });
  });
});

describe('men’s pieces and men’s bodies: every chart here is a women’s one', () => {
  /** Height and weight only, sized in men's clothes. */
  const MENS_BODY: BodyInput = { heightCm: 178, weightKg: 75, bodyType: 'mens' };
  const MENS_TEE = 'https://www.aloyoga.com/products/m1204r-the-triumph-crew-neck-tee-black';
  const WOMENS_TANK = 'https://www.aloyoga.com/products/w2791r-ribbed-delicate-lounge-tank-taupe';
  /** A unisex style: Alo's link doesn't say. */
  const UNISEX_JACKET = 'https://www.aloyoga.com/products/u4061p-alpine-hooded-jacket-espresso-heather';
  const WHY_NOT = 'It comes in men’s sizes, and Choudo only has Alo Yoga’s women’s chart.';

  const sizeRow = () => card().queryByRole('group', { name: 'Sizes' });
  const question = () => card().queryByRole('group', { name: 'Is it a women’s or men’s piece?' });
  const whose = (name: string) => within(question()!).getByRole('button', { name });

  function expectNoSize(why = WHY_NOT) {
    expect(card().getByText('Choudo can’t size this one yet.')).toBeTruthy();
    expect(card().getByText(why)).toBeTruthy();
    expect(sizeRow()).toBeNull();
    expect(card().queryByText(/you’re an? /)).toBeNull();
    expect(screen.queryByTestId('fit-followup')).toBeNull();
  }

  it.each([
    ['men’s', MENS_BODY],
    ['women’s', ESTIMATED],
  ])('a men’s tee, a %s body: no size, and why; the way to the piece stays', async (_, body) => {
    open(body);
    await checkLink(MENS_TEE);
    expectNoSize();
    // Nothing to ask: no answer would give it a size.
    expect(question()).toBeNull();
    expect(card().queryByRole('button', { name: 'Not a top?' })).toBeNull();
    expect((card().getByRole('link', { name: 'Open at Alo Yoga' }) as HTMLAnchorElement).href).toBe(MENS_TEE);
  });

  it('a men’s body on a women’s piece: a size, said to be by a women’s chart and only a rough guess', async () => {
    open(MENS_BODY);
    await checkLink(WOMENS_TANK);
    expect(question()).toBeNull();
    expect(card().getByText('By Alo Yoga’s women’s chart, you’re an L')).toBeTruthy();
    expect(pressed()).toBe('L');
    expect(trust()).toBe('Rough guess: this is a women’s chart, and your chest is estimated from height and weight. Add your measurement');
  });

  it('a link that doesn’t say: asks before giving a size, and either answer can be changed', async () => {
    open(MENS_BODY);
    await checkLink(UNISEX_JACKET);
    const help = 'The link doesn’t say. If it’s unisex, pick the sizes you wear.';
    expect(card().getByRole('group', { name: 'Is it a women’s or men’s piece?', description: help })).toBeTruthy();
    expect(card().getByRole('link', { name: 'Open at Alo Yoga' })).toBeTruthy();
    expect(sizeRow()).toBeNull();
    expect(card().queryByText(WHY_NOT)).toBeNull();
    expect(card().queryByRole('button', { name: 'Not a top?' })).toBeNull();

    fireEvent.click(whose('Women’s'));
    expect(whose('Women’s').getAttribute('aria-pressed')).toBe('true');
    expect(card().getByText('By Alo Yoga’s women’s chart, you’re an L')).toBeTruthy();
    expect(card().getByRole('button', { name: 'Not a top?' })).toBeTruthy();

    fireEvent.click(whose('Men’s'));
    expect(whose('Women’s').getAttribute('aria-pressed')).toBe('false');
    expectNoSize();

    fireEvent.click(whose('Women’s'));
    expect(pressed()).toBe('L');
    expect(card().queryByText(WHY_NOT)).toBeNull();
  });

  it('what an answer adds comes after the chips, so they stay where they were tapped', async () => {
    open(MENS_BODY);
    await checkLink(UNISEX_JACKET);
    fireEvent.click(whose('Women’s'));
    expect(card().getAllByRole('button').slice(0, 4).map((b) => b.textContent)).toEqual(['Women’s', 'Men’s', 'Not a top?', 'XXS']);
  });

  it('asks a women’s body too, then sizes it as always', async () => {
    open(ESTIMATED);
    await checkLink(UNISEX_JACKET);
    expect(sizeRow()).toBeNull();
    fireEvent.click(whose('Women’s'));
    expect(card().getByText(/^By Alo Yoga’s chart, you’re an? /)).toBeTruthy();
    expect(trust()).toBe('Rough guess, from your height and weight. Add your measurement');
  });

  it('asks whose it is before what kind it is, one question at a time', async () => {
    open(MENS_BODY);
    await checkLink('https://www.aloyoga.com/products/u3031rg-accolade-crew-neck-pullover-vintage-pink');
    expect(card().queryByText('What kind of piece is it?')).toBeNull();
    fireEvent.click(whose('Women’s'));
    expect(card().getByText('What kind of piece is it?')).toBeTruthy();
    fireEvent.click(whose('Men’s'));
    expectNoSize();
    expect(card().queryByText('What kind of piece is it?')).toBeNull();
  });

  it('a tap on Men’s is read out: the lines land in a live region that was already there', async () => {
    open(MENS_BODY);
    await checkLink(UNISEX_JACKET);
    const live = screen.getByTestId('body-chart-result').querySelector('[aria-live="polite"]')!;
    expect(live.textContent).toBe('');
    fireEvent.click(whose('Men’s'));
    expect([...live.children].map((line) => line.textContent)).toEqual(['Choudo can’t size this one yet.', WHY_NOT]);
  });

  it('the same piece pasted again from a men’s collection: the link beats the tap', async () => {
    open(MENS_BODY);
    await checkLink(UNISEX_JACKET);
    fireEvent.click(whose('Women’s'));
    await checkLink('https://www.aloyoga.com/collections/mens-jackets/products/u4061p-alpine-hooded-jacket-espresso-heather');
    expectNoSize();
    expect(question()).toBeNull();
  });

  it('an answer is for its own piece: the next link asks again', async () => {
    open(MENS_BODY);
    await checkLink(UNISEX_JACKET);
    fireEvent.click(whose('Women’s'));
    await checkLink('https://www.aloyoga.com/products/u3031rg-accolade-crew-neck-pullover-vintage-pink');
    expect(whose('Women’s').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(whose('Women’s'));
    // A pullover: the jacket's "Top" isn't carried over either.
    expect(card().getByText('What kind of piece is it?')).toBeTruthy();
  });

  it('an answer lasts through “Add your measurement”: back from Your size, the new number counts at once', async () => {
    open(ESTIMATED);
    await checkLink(UNISEX_JACKET);
    fireEvent.click(whose('Women’s'));
    fireEvent.click(card().getByRole('button', { name: 'Add your measurement' }));
    const bust = screen.getByRole('textbox', { name: /^Bust/ });
    fireEvent.change(bust, { target: { value: '39' } });
    fireEvent.blur(bust);
    await browserBack();
    await screen.findByTestId('body-chart-result');
    expect(whose('Women’s').getAttribute('aria-pressed')).toBe('true');
    expect(card().getByText('By Alo Yoga’s chart, you’re an L')).toBeTruthy();
  });

  it('a check of the same link again keeps the answer', async () => {
    open(MENS_BODY);
    await checkLink(UNISEX_JACKET);
    fireEvent.click(whose('Women’s'));
    await checkLink(UNISEX_JACKET);
    expect(whose('Women’s').getAttribute('aria-pressed')).toBe('true');
  });

  describe('a piece in the catalogue', () => {
    const alo = (handle: string, title: string, kind: BrandProduct['kind'] = 'top') =>
      edikted(1, {
        id: `alo:${handle}`,
        chartKey: 'alo',
        handle,
        title,
        url: `https://www.aloyoga.com/products/${handle}`,
        price: { amount: 128, currency: 'USD' },
        sizes: ['S', 'M', 'L', 'XL', '2XL'],
        sizesInStock: ['S', 'M', 'L', 'XL', '2XL'],
        kind,
      });

    it('men’s joggers Alo lists for women too: no size, nor anything picked by one', async () => {
      const womens = alo('w51369r-waffle-weekend-escape-jogger-black', 'Waffle Weekend Escape Jogger - Black', 'bottoms');
      const relisted = alo('m5198r-edition-sueded-jogger-black-womens', 'Edition Sueded Jogger - Black', 'bottoms');
      feed.products = [womens, relisted, polly(2, { title: 'Polly Joggers', kind: 'bottoms' }), edikted(3, { title: 'Lace Joggers', kind: 'bottoms' })];
      // Alo: waist and hips in different sizes. Princess Polly: both in one.
      open(inches(34, 28, 39));
      await checkLink(womens.url);
      expect(tag()).toContain('your size');
      expect(better()).toBeTruthy();
      expect(forLess()).toBeTruthy();

      await checkLink(relisted.url);
      expectNoSize('Alo Yoga sells it to women in men’s sizes, and Choudo only has their women’s chart.');
      expect(card().getByText('$128')).toBeTruthy();
      expect(card().getByRole('link', { name: 'Shop at Alo Yoga' })).toBeTruthy();
      expect(tag()).toBeUndefined();
      expect(better()).toBeNull();
      expect(forLess()).toBeNull();
    });

    it('a unisex one it lists for women: nothing to ask', async () => {
      const listed = alo('u3041rg-accolade-full-zip-hoodie-gravel', 'Accolade Full Zip Hoodie - Gravel');
      feed.products = [listed];
      open(ALL_M);
      await checkLink(listed.url);
      expect(question()).toBeNull();
      expect(tag()).toContain('your size');
    });
  });
});

describe('a piece in the catalogue', () => {
  const PASTED = 'https://edikted.com/products/lace-dress-1';

  it('the brand’s photo and credit, your size pinned to it, and a sentence for every size', async () => {
    feed.products = [edikted(2), edikted(1)];
    open(ALL_M);
    await checkLink(PASTED);
    expect(card().getByRole('heading', { level: 2, name: 'Lace Dress 1' })).toBeTruthy();
    expect(card().getByRole<HTMLImageElement>('img').alt).toBe('Lace Dress 1');
    expect(card().getByText('Photo: Edikted, shown unchanged')).toBeTruthy();
    expect(card().getByText('$34.50')).toBeTruthy();
    expect(tag()).toBe('M your size');
    expect(card().getByText('Your bust, waist and hips are all in their M.')).toBeTruthy();

    const shop = card().getByRole<HTMLAnchorElement>('link', { name: 'Shop the M at Edikted' });
    expect([shop.href, shop.target, shop.rel]).toEqual([PASTED, '_blank', 'noopener noreferrer']);

    pick('L');
    expect(tag()).toBe('L trying on');
    expect(card().getByText('By their chart, L is roomy for your bust, waist and hips.')).toBeTruthy();

    fireEvent.click(card().getByRole('button', { name: /^XS/ }));
    expect(card().getByText(/Sold out when we last checked\.$/)).toBeTruthy();
    expect(card().getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
  });

  it('Shop here is kept for the piece\'s item page to ask "How did it fit?"; the card keeps its own follow-up link', async () => {
    feed.products = [edikted(2), edikted(1)];
    open(ALL_M);
    await checkLink(PASTED);
    fireEvent.click(card().getByRole('link', { name: 'Shop the M at Edikted' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.fitFeedback)!)).toEqual([expect.objectContaining({ productId: edikted(1).id, size: 'M' })]);
    expect(card().queryByRole('group', { name: 'How did the M fit?' })).toBeNull();
  });

  it('a style code’s kind comes from the catalogue, so nothing is asked', async () => {
    feed.products = [edikted(1, { handle: 's19743_burgundy' })];
    open(ALL_M);
    await checkLink(ED_CODE);
    expect(card().queryByText('What kind of piece is it?')).toBeNull();
    expect(card().getByRole('button', { name: 'Not a dress?' })).toBeTruthy();
  });
});

it('a piece that isn’t in the catalogue: no size is marked sold out, and other pieces may still fit better', async () => {
  feed.products = [polly(1)];
  open(SPLIT);
  await checkLink('https://edikted.com/products/old-lace-dress');
  expect(card().queryByRole('img', { name: /Old/ })).toBeNull();
  expect(tag()).toBeUndefined();
  expect(pressed()).toBe('L');
  expect(tabs().map((t) => t.textContent)).toEqual(['XS', 'S', 'M', 'L', 'XL']);
  expect(card().getByRole('link', { name: 'Open at Edikted' })).toBeTruthy();
  expect(better()).not.toBeNull();
});

describe('These fit you better', () => {
  const DRESS = 'https://edikted.com/products/old-lace-dress';

  it('measurements in different sizes: up to four dresses that fit in one; a tile opens its page', async () => {
    feed.products = [edikted(9), ...[1, 2, 3, 4, 5].map((n) => polly(n))];
    open(SPLIT);
    await checkLink(DRESS);
    expect(within(better()!).getByText('Similar dresses where your measurements land in one size')).toBeTruthy();
    const tiles = within(better()!).getAllByRole('button');
    expect(tiles).toHaveLength(4);
    fireEvent.click(tiles[1]!);
    expect(screen.getByRole('heading', { level: 1, name: 'Polly Dress 2' })).toBeTruthy();
    expect(vi.mocked(track)).toHaveBeenCalledWith('item-opened');
  });

  it('Back from a tile’s page returns to where the results were, on that tile', async () => {
    feed.products = [1, 2, 3].map((n) => polly(n));
    open(SPLIT);
    await checkLink(DRESS);
    window.scrollTo(0, 800);
    fireEvent.click(within(better()!).getAllByRole('button')[1]!);
    expect(window.scrollY).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(window.scrollY).toBe(800);
    expect(document.activeElement).toBe(within(better()!).getAllByRole('button')[1]);
  });

  it('not when they’re all in one size, nor when no other piece fits better', async () => {
    feed.products = [polly(1), edikted(2)];
    open(ALL_M);
    await checkLink(DRESS);
    expect(card().getByText('Your bust, waist and hips are all in their M.')).toBeTruthy();
    expect(better()).toBeNull();
    cleanup();

    feed.products = [edikted(2)];
    open(SPLIT);
    await checkLink(DRESS);
    expect(better()).toBeNull();
    cleanup();

    feed.products = [];
    open(SPLIT);
    await checkLink(DRESS);
    expect(better()).toBeNull();
  });

  it('another kind: the size, its sentence and these all follow it, from your size for that kind', async () => {
    feed.products = [edikted(1), polly(1), polly(2, { kind: 'top', title: 'Polly Top' })];
    // Edikted: bust and waist below XS, hips in it. Princess Polly: all in US 0.
    open(inches(30.8, 23.8, 33.8));
    await checkLink('https://edikted.com/products/lace-dress-1');
    expect(card().getByText(/^Your hips are in their XS, /)).toBeTruthy();
    expect(within(better()!).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringContaining('Polly Dress 1')]);
    pick('L');

    fireEvent.click(card().getByRole('button', { name: 'Not a dress?' }));
    fireEvent.click(card().getByRole('button', { name: 'Top' }));
    expect(pressed()).toMatch(/^XS/);
    expect(card().getByText(/^Your bust is below their smallest size\./)).toBeTruthy();
    expect(card().getByText('XS is their smallest size, so it may be loose.')).toBeTruthy();
    expect(within(better()!).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringContaining('Polly Top')]);
    expect(within(better()!).getByText('Similar tops where your measurements land in one size')).toBeTruthy();
  });
});

describe('Similar for less', () => {
  const usd = (amount: number) => ({ price: { amount, currency: 'USD' } });
  const DRESS = 'https://edikted.com/products/old-lace-dress';
  const pasted = edikted(9, { handle: 'old-lace-dress', title: 'Old Lace Mini Dress', ...usd(100) });
  const mini = (n: number, amount: number) => polly(n, { title: `Polly Mini Dress ${n}`, ...usd(amount) });
  const names = () => within(forLess()!).getAllByRole<HTMLImageElement>('img').map((i) => i.alt);

  it('a link we know the price of: cheaper ones under the ones that fit better, none in both', async () => {
    feed.products = [pasted, mini(1, 50), mini(2, 50), mini(3, 50), mini(4, 50), mini(5, 45)];
    open(SPLIT);
    await checkLink(DRESS);
    expect(within(better()!).getAllByRole('button')).toHaveLength(4);
    expect(names()).toEqual([expect.stringContaining('Polly Mini Dress 5')]);
    expect(better()!.compareDocumentPosition(forLess()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a link we don’t know the price of: no section', async () => {
    feed.products = [mini(1, 50)];
    open(ALL_M);
    await checkLink(DRESS);
    expect(forLess()).toBeNull();
  });

  it('a suggestion’s own page, over the results, labels its section with its own id', async () => {
    feed.products = [pasted, mini(1, 70), mini(2, 50)];
    open(ALL_M);
    await checkLink(DRESS);
    fireEvent.click(within(forLess()!).getAllByRole('button')[0]!);
    const ids = [...document.querySelectorAll('.for-less h2')].map((h) => h.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('follows a corrected kind', async () => {
    feed.products = [pasted, edikted(2, { title: 'Lace Mini Dress', ...usd(50) }), edikted(3, { kind: 'top', title: 'Lace Top', ...usd(50) })];
    open(ALL_M);
    await checkLink(DRESS);
    expect(names()).toEqual([expect.stringContaining('Lace Mini Dress')]);
    fireEvent.click(card().getByRole('button', { name: 'Not a dress?' }));
    fireEvent.click(card().getByRole('button', { name: 'Top' }));
    expect(names()).toEqual([expect.stringContaining('Lace Top')]);
  });
});

it('the measuring tape, in Test mode only', async () => {
  open();
  await checkLink(PP_DRESS);
  expect(screen.queryByRole('group', { name: /^Where your/ })).toBeNull();
  cleanup();
  localStorage.setItem(STORAGE_KEYS.testMode, 'true');
  open();
  await checkLink(PP_DRESS);
  expect(screen.getByRole('group', { name: 'Where your bust, waist and hips fall on Princess Polly’s sizes' })).toBeTruthy();
});
