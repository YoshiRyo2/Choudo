// @vitest-environment jsdom
// Brand products (Princess Polly, Edikted) in For you and the Closet.
import './ui/test/dom';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BodyInput } from '@choudo/core/domain/body';
import { AFFILIATE_PROGRAMS, type BrandProduct } from '@choudo/core/domain/links';
import { COMMISSION_LINE } from '@choudo/core/ui-logic/brandText';
import { STORAGE_KEYS, type Swipe } from '@choudo/core/ui-logic/state/stored';
import { App } from './App';
import { arriveAtApp, browserBack, hasLeftTheSite, historySettled } from './ui/test/browserHistory';

const { product, products, devTools, flag } = vi.hoisted(() => {
  /** FAKE: a made-up product. */
  const product = {
    id: 'edikted:1',
    chartKey: 'edikted',
    handle: 'lace-top',
    title: 'Lace Top',
    url: 'https://edikted.com/products/lace-top',
    photos: ['https://cdn.shopify.com/a.jpg'],
    price: null,
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    sizesInStock: ['XS', 'S', 'M', 'L', 'XL'],
    kind: 'top',
    publishedAt: '2026-11-28T18:00:00.000Z',
  } satisfies BrandProduct;
  return { product, products: [product] as BrandProduct[], devTools: { on: true, testing: false }, flag: { on: false } };
});
vi.mock('./links/brandFeed', () => ({ BRAND_PRODUCTS: products }));
/** The public site with the brand feed on: no dev tools, no Test mode. */
vi.mock('./links/service', async (original) => ({
  ...(await original<typeof import('./links/service')>()),
  get BRAND_FEED_ON_WEB() {
    return flag.on;
  },
}));
vi.mock('./ui/devTools', () => ({
  get DEV_TOOLS() {
    return devTools.on;
  },
  devToolsOn: () => devTools.testing,
}));

const WOMENS: BodyInput = { heightCm: 165, weightKg: 58, bodyType: 'womens', overrides: { chestCm: 88 } };
const liked: Swipe = { garmentId: 'edikted:1', sizeShown: 'M', liked: true, at: '2026-12-01T00:00:00.000Z' };

function open(tab: 'For you' | 'Saved', body = WOMENS, more: Record<string, unknown> = {}) {
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(body));
  for (const [key, value] of Object.entries(more)) localStorage.setItem(key, JSON.stringify(value));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: new RegExp(tab) }));
}
/** Every card's text, in order. */
function cards(): string[] {
  for (let more; (more = screen.queryByRole('button', { name: 'Show more' })); ) fireEvent.click(more);
  return within(screen.getByRole('list', { name: 'Clothes' }))
    .queryAllByRole('listitem')
    .map((card) => card.textContent!);
}
const isLaceTop = (card: string) => card.includes('Lace Top');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  devTools.on = true;
  devTools.testing = false;
  flag.on = false;
  products.splice(0, products.length, product);
});
afterEach(cleanup);

it('a women’s body: the second card is the brand’s, with a size; saved, it’s in the Closet', () => {
  open('For you');
  expect(cards()[1]).toContain('M for youEdikted');

  fireEvent.click(screen.getByRole('button', { name: 'Save Edikted Lace Top' }));
  const swipes = JSON.parse(localStorage.getItem(STORAGE_KEYS.swipes)!) as Swipe[];
  expect(swipes.at(-1)).toMatchObject({ garmentId: 'edikted:1', sizeShown: 'M', liked: true });

  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(screen.getByText('Lace Top')).toBeTruthy();
});

it('a men’s body sees brand cards with "all" only', () => {
  const body: BodyInput = { heightCm: 176, weightKg: 80, bodyType: 'mens' };
  open('For you', body);
  expect(cards().some(isLaceTop)).toBe(false);
  cleanup();
  localStorage.clear();
  open('For you', body, { [STORAGE_KEYS.catalogue]: 'all' });
  expect(cards().some(isLaceTop)).toBe(true);
});

it('the public site shows no brand card, not even a liked one', () => {
  devTools.on = false;
  open('For you');
  expect(cards().some(isLaceTop)).toBe(false);
  cleanup();
  open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
});

it('a liked product shows as a small card with your size and no folder button', () => {
  open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
  expect(screen.getByRole('img', { name: 'Lace Top' })).toBeTruthy();
  expect(screen.getByText('By Edikted’s chart, you’re an M')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Shop at Edikted' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /folder/i })).toBeNull();
  // Shop here is kept too (no size named), so the piece's item page can ask later.
  fireEvent.click(screen.getByRole('link', { name: 'Shop at Edikted' }));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.fitFeedback)!)).toEqual([expect.objectContaining({ size: null })]);
  fireEvent.click(screen.getByRole('button', { name: 'Unlike Edikted Lace Top' }));
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
});

it('Saved says Choudo may earn a commission under a tagged Shop link, and only there', () => {
  const polly: BrandProduct = { ...product, id: 'princesspolly:2', chartKey: 'princesspolly-letters', title: 'Polly Top', url: 'https://us.princesspolly.com/products/polly-top' };
  products.push(polly);
  const swipes = { [STORAGE_KEYS.swipes]: [liked, { ...liked, garmentId: polly.id }] };
  open('Saved', WOMENS, swipes);
  expect(screen.getAllByRole('link', { name: /^Shop at/ })).toHaveLength(2);
  expect(screen.queryByText(COMMISSION_LINE)).toBeNull();
  cleanup();

  // FAKE: made-up ids.
  AFFILIATE_PROGRAMS.edikted = { network: 'awin', publisherId: '1', advertiserId: '2' };
  try {
    open('Saved', WOMENS, swipes);
    const line = screen.getByText(COMMISSION_LINE);
    const tile = within(line.closest('li')!);
    expect(tile.getByRole('link', { name: 'Shop at Edikted' }).getAttribute('href')).toContain('awin1.com');
  } finally {
    AFFILIATE_PROGRAMS.edikted = null;
  }
});

it('a piece we can’t size yet still shops through its tagged link: the commission line, and nothing she told us in it', () => {
  // She told Edikted’s own M and a bust; bottoms need more.
  const her = { bodyType: 'womens', overrides: { chestCm: 88.4 }, worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
  const jeans: BrandProduct = { ...product, id: 'edikted:3', handle: 'low-rise-jeans', title: 'Low Rise Jeans', url: 'https://edikted.com/products/low-rise-jeans', kind: 'bottoms' };
  products.push(jeans);
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(her));
  localStorage.setItem(STORAGE_KEYS.swipes, JSON.stringify([{ ...liked, garmentId: jeans.id, sizeShown: '' }]));
  // FAKE: made-up ids.
  AFFILIATE_PROGRAMS.edikted = { network: 'awin', publisherId: '1', advertiserId: '2' };
  const tagged = 'https://www.awin1.com/cread.php?awinmid=2&awinaffid=1&ued=https%3A%2F%2Fedikted.com%2Fproducts%2Flow-rise-jeans';
  const check = (where: HTMLElement) => {
    // No size to name, so the button names none.
    expect(within(where).getByRole('link', { name: 'Shop at Edikted' }).getAttribute('href')).toBe(tagged);
    expect(within(where).getAllByText(COMMISSION_LINE)).toHaveLength(1);
  };
  try {
    render(<App />);
    const tab = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
    tab(/Saved/);
    const tile = screen.getByText('Low Rise Jeans').closest('li')!;
    expect(tile.textContent).toContain('Add your waist or hips');
    check(tile);
    fireEvent.click(within(tile).getByRole('button', { name: /Add your waist or hips/ }));
    expect(screen.getByRole('group', { name: /^What size bottoms/ })).toBeTruthy();
    check(screen.getByRole('main'));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    tab(/Check a link/);
    fireEvent.change(screen.getByLabelText('Product link'), { target: { value: jeans.url } });
    fireEvent.click(screen.getByRole('button', { name: 'Check size' }));
    expect(screen.getByRole('group', { name: /^What size bottoms/ })).toBeTruthy();
    check(screen.getByTestId('body-chart-result'));
  } finally {
    AFFILIATE_PROGRAMS.edikted = null;
  }
});

it('a liked product gone before it was ever copied is skipped, never deleted', () => {
  products.length = 0;
  open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
  expect(screen.getByText('Nothing liked yet')).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.swipes)!)).toEqual([liked]);
});

describe('a saved product the weekly update drops', () => {
  const priced: BrandProduct = { ...product, price: { amount: 52, currency: 'USD' }, checkedOn: '2025-12-03' };
  const copies = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.savedProducts) ?? '[]') as { id: string }[];
  /** The next visit, once the update has replaced the list. */
  const comeBack = (list: BrandProduct[]) => {
    cleanup();
    products.splice(0, products.length, ...list);
    open('Saved');
  };
  const other: BrandProduct = { ...product, id: 'edikted:2', title: 'Mesh Top', handle: 'mesh-top' };

  it('stays in Saved, saying how old its price is and nothing about stock', () => {
    products.splice(0, 1, priced);
    open('For you');
    fireEvent.click(screen.getByRole('button', { name: 'Save Edikted Lace Top' }));
    comeBack([other]);
    const tile = screen.getByRole('listitem');
    expect(within(tile).getByRole('img', { name: 'Lace Top' })).toBeTruthy();
    expect(within(tile).getByText('$52 when checked Dec 3, 2025')).toBeTruthy();
    expect(within(tile).getByText('No longer in our list. Check the shop for sizes.')).toBeTruthy();
    expect(within(tile).getByText('By Edikted’s chart, you’re an M')).toBeTruthy();
    expect(tile.textContent).not.toMatch(/sold out|in stock/i);
    expect(within(tile).getByRole<HTMLAnchorElement>('link', { name: 'Shop at Edikted' }).href).toBe(product.url);
  });

  it('one saved before copies were kept is copied on the next visit, without a tap', () => {
    products.splice(0, 1, priced);
    open('For you', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
    expect(copies().map((c) => c.id)).toEqual(['edikted:1']);
    comeBack([]);
    expect(screen.getByText('Lace Top')).toBeTruthy();
  });

  it('opens its item page; unsaved and saved again there, it’s still in Saved', () => {
    products.splice(0, 1, priced);
    open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
    comeBack([other]);
    fireEvent.click(screen.getByRole('button', { name: /^Edikted ?Lace Top|Lace Top By/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Lace Top' })).toBeTruthy();
    const heart = screen.getByRole('button', { name: 'Save Edikted Lace Top' });
    fireEvent.click(heart);
    expect(copies()).toEqual([]);
    fireEvent.click(heart);
    expect(copies()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Lace Top')).toBeTruthy();
    comeBack([other]);
    expect(screen.getByText('Lace Top')).toBeTruthy();
  });

  it('unliked, it’s gone, and so is its copy', () => {
    open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
    comeBack([]);
    fireEvent.click(screen.getByRole('button', { name: 'Unlike Edikted Lace Top' }));
    expect(screen.getByText('Nothing liked yet')).toBeTruthy();
    expect(copies()).toEqual([]);
  });

  it('is never a card in For you', () => {
    open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
    comeBack([other]);
    fireEvent.click(screen.getByRole('button', { name: 'Unlike Edikted Lace Top' }));
    fireEvent.click(screen.getByRole('button', { name: 'For you' }));
    expect(cards().some(isLaceTop)).toBe(false);
  });

  it('back in the list, it shows once, as listed', () => {
    products.splice(0, 1, priced);
    open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
    comeBack([other]);
    comeBack([priced]);
    expect(screen.getAllByText('Lace Top')).toHaveLength(1);
    expect(screen.queryByText(/No longer in our list/)).toBeNull();
  });

  it('the public site shows no copy and keeps it as it is, until the brand feed is on', () => {
    open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
    const kept = copies();
    devTools.on = false;
    comeBack([]);
    expect(screen.getByText('Nothing liked yet')).toBeTruthy();
    expect(copies()).toEqual(kept);
    flag.on = true;
    comeBack([other]);
    expect(screen.getByText('Lace Top')).toBeTruthy();
  });

  it('the public site copies nothing while the brand feed is off', () => {
    devTools.on = false;
    open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
    expect(localStorage.getItem(STORAGE_KEYS.savedProducts)).toBeNull();
  });
});

it('a product sold out in your size is the last card', () => {
  products.splice(0, 1, { ...product, sizesInStock: ['S'] });
  open('For you');
  expect(cards().at(-1)).toContain('Lace Top');
});

it('tapping a card opens its item page; one it suggests opens too, each at its top, and Back returns to For you', () => {
  products.push({ ...product, id: 'edikted:2', title: 'Mesh Top', publishedAt: '2026-11-27T18:00:00.000Z' });
  open('For you');
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
  expect(screen.getByRole('heading', { level: 1, name: 'Lace Top' })).toBeTruthy();
  expect(screen.queryByRole('navigation')).toBeNull();

  const scrollTo = vi.spyOn(window, 'scrollTo');
  fireEvent.click(screen.getByRole('button', { name: /Mesh Top/ }));
  expect(screen.getByRole('heading', { level: 1, name: 'Mesh Top' })).toBeTruthy();
  expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
  expect(scrollTo).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('For you');
  expect(scrollTo).toHaveBeenCalledTimes(2);
  scrollTo.mockRestore();
});

it('saving on the item page keeps it in Saved', () => {
  open('For you');
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Save Edikted Lace Top' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(screen.getByText('Lace Top')).toBeTruthy();
});

it('Saved: a liked product opens its item page, and Back returns to Liked', () => {
  open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
  fireEvent.click(screen.getByRole('button', { name: /Lace Top By Edikted/ }));
  expect(screen.getByRole('heading', { level: 1, name: 'Lace Top' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Saved');
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Liked' }).checked).toBe(true);
});

it('the measuring tape shows in Test mode only', () => {
  const openLaceTop = () => {
    open('For you');
    fireEvent.click(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Lace Top' })).toBeTruthy();
    const tape = screen.queryByRole('group', { name: /^Where your bust falls/ });
    cleanup();
    return tape;
  };
  devTools.testing = true;
  expect(openLaceTop()).toBeTruthy();
  devTools.testing = false;
  expect(openLaceTop()).toBeNull();
  // The public site, with the brand feed on.
  devTools.on = false;
  flag.on = true;
  expect(openLaceTop()).toBeNull();
});

it('Back finds For you as it was: the same filter, and a card saved meanwhile still there', () => {
  open('For you');
  fireEvent.click(screen.getByRole('radio', { name: 'Tops' }));
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Save Edikted Lace Top' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Tops' }).checked).toBe(true);
  expect(cards().some(isLaceTop)).toBe(true);
});

it('Back returns to where For you was, on the card that opened the item, even from a piece it suggested', () => {
  products.push({ ...product, id: 'edikted:2', title: 'Mesh Top', publishedAt: '2026-11-27T18:00:00.000Z' });
  open('For you');
  window.scrollTo(0, 800);
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
  expect(window.scrollY).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: /Mesh Top/ }));
  expect(window.scrollY).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(window.scrollY).toBe(800);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
});

it('the browser’s own Back returns to where Saved was, on the tile that opened the item', async () => {
  await arriveAtApp();
  open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked] });
  window.scrollTo(0, 800);
  fireEvent.click(screen.getByRole('button', { name: /Lace Top By Edikted/ }));
  expect(window.scrollY).toBe(0);
  await browserBack();
  expect(window.scrollY).toBe(800);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /Lace Top By Edikted/ }));
});

it('a piece unliked on its item page: Back still returns to where Saved was', () => {
  open('Saved', WOMENS, { [STORAGE_KEYS.swipes]: [liked, { ...liked, garmentId: 'gildan-5000' }] });
  window.scrollTo(0, 800);
  fireEvent.click(screen.getByRole('button', { name: /Lace Top By Edikted/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Save Edikted Lace Top' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.queryByText('Lace Top')).toBeNull();
  expect(window.scrollY).toBe(800);
});

it('another tab starts at its top after Back from an item', () => {
  open('For you');
  window.scrollTo(0, 800);
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(window.scrollY).toBe(0);
});

it('the browser’s own Back closes an item page, to the tab even from a piece it suggested', async () => {
  await arriveAtApp();
  products.push({ ...product, id: 'edikted:2', title: 'Mesh Top', publishedAt: '2026-11-27T18:00:00.000Z' });
  open('For you');
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
  fireEvent.click(screen.getByRole('button', { name: /Mesh Top/ }));
  await browserBack();
  expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('For you');
  expect(hasLeftTheSite()).toBe(false);
  await browserBack();
  expect(hasLeftTheSite()).toBe(true);
});

it('the browser’s own Back leaves the site after the item page’s Back', async () => {
  await arriveAtApp();
  open('For you');
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*Fair/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  await historySettled();
  await browserBack();
  expect(hasLeftTheSite()).toBe(true);
});

it('Your size opened from an item page goes back to it', async () => {
  await arriveAtApp();
  open('For you', { heightCm: 165, weightKg: 58, bodyType: 'womens' });
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*(Fair|Rough)/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Add your/ }));
  expect(screen.getByRole('heading', { level: 1, name: 'Your size, shop by shop.' })).toBeTruthy();
  expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Your size');
  await browserBack();
  expect(screen.getByRole('heading', { level: 1, name: 'Lace Top' })).toBeTruthy();
});

it('a tab picked on a Your size opened from an item page is a main tab: Back leaves', async () => {
  await arriveAtApp();
  open('For you', { heightCm: 165, weightKg: 58, bodyType: 'womens' });
  fireEvent.click(screen.getByRole('button', { name: /Lace Top.*(Fair|Rough)/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Add your/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  await historySettled();
  expect(screen.getByRole('button', { current: 'page' }).textContent).toBe('Saved');
  await browserBack();
  expect(hasLeftTheSite()).toBe(true);
});
