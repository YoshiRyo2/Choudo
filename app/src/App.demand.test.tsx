// @vitest-environment jsdom
// The website's demand-test pieces: the Beta tag, the waitlist and fit follow-up forms (each hidden
// without its address), and what the follow-up link carries (only the product link and the suggested size).
import './ui/test/dom';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { parseProductLink, readyFetchedGarment, uniqloToSeedGarment, type UniqloLink } from '@choudo/core/domain/links';
import sizeChart from '@choudo/core/domain/links/__fixtures__/uniqlo-size-charts-E424873-000.json';
import product from '@choudo/core/domain/links/__fixtures__/uniqlo-details-E424873-000.json';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { App } from './App';
import { serviceUrls } from './links/fetchUniqlo';
import { AboutSheet } from './ui/components/AboutSheet';
import { track } from './ui/analytics';

const forms = vi.hoisted(() => ({ waitlist: true, followUp: true }));
vi.mock('./links/service', async (original) => {
  const real = await original<typeof import('./links/service')>();
  return {
    ...real,
    get WAITLIST_FORM() {
      return forms.waitlist ? real.WAITLIST_FORM : null;
    },
    get FIT_FOLLOWUP_FORM() {
      return forms.followUp ? real.FIT_FOLLOWUP_FORM : null;
    },
  };
});
// As on the public site today: no brand products.
vi.mock('./links/brandFeed', () => ({ BRAND_PRODUCTS: [] }));
vi.mock('./ui/analytics', async (original) => ({ ...(await original<typeof import('./ui/analytics')>()), track: vi.fn() }));

const TEE_URL = 'https://www.uniqlo.com/us/en/products/E424873-000/00';
const WOMENS: BodyInput = { heightCm: 163, weightKg: 56, bodyType: 'womens', overrides: { chestCm: 88 } };
const WAITLIST = 'https://docs.google.com/forms/d/e/1FAIpQLSeS28r09ZoLRyMM4NJfgyrVXhnba_7fodaCuitgXx4s3mqgRQ/viewform';
const FOLLOW_UP = 'https://docs.google.com/forms/d/e/1FAIpQLSe6UpHMOQGxb-Blj1xNX1ESswD7WW7W2rUI3lq0MraRgy1xqw/viewform';

const converted = uniqloToSeedGarment(sizeChart, product, parseProductLink(TEE_URL) as UniqloLink, '2026-11-28');
if (!converted.ok) throw new Error(converted.reason);
const suggested = garmentOdds(estimateBody(WOMENS), readyFetchedGarment(converted.garment)!, preferenceSpec(null, null)).recommended!;

const urls = serviceUrls('E424873-000');
const reply = (body: unknown) => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)) } as Response);

function open() {
  localStorage.setItem(STORAGE_KEYS.body, JSON.stringify(WOMENS));
  render(<App />);
  // The site opens on Your size.
  fireEvent.click(screen.getByRole('button', { name: 'Check a link' }));
  // Opening Check counts check-opened; the tests below look at what comes after.
  vi.mocked(track).mockClear();
}

async function checkTee() {
  fireEvent.change(screen.getByRole('textbox', { name: 'Product link' }), { target: { value: `${TEE_URL}?utm_source=share` } });
  fireEvent.click(screen.getByRole('button', { name: 'Check size' }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(track).mockClear();
  forms.waitlist = true;
  forms.followUp = true;
  globalThis.fetch = vi.fn((url: string) => {
    if (url === urls.sizeChart) return reply(sizeChart);
    if (url === urls.details) return reply(product);
    return Promise.reject(new TypeError(`unexpected ${url}`));
  }) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
});

describe('the Check tab', () => {
  it('shows the Beta tag in its header', () => {
    open();
    const header = screen.getByRole('heading', { level: 1, name: 'What size should I buy?' }).closest('header')!;
    expect(within(header as HTMLElement).getByTestId('beta-tag').textContent).toBe('Beta');
  });

  it('links to the waitlist in a new tab, and counts the tap', () => {
    open();
    const link = screen.getByRole('link', { name: 'Get the iPhone app when it’s out' }) as HTMLAnchorElement;
    expect(link.href).toBe(WAITLIST);
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith('waitlist-opened');
  });

  it('has no waitlist link without the form’s address', () => {
    forms.waitlist = false;
    open();
    expect(screen.queryByRole('link', { name: 'Get the iPhone app when it’s out' })).toBeNull();
  });

  it('the result links to the fit follow-up with only the product link and the suggested size', async () => {
    open();
    await checkTee();
    const link = screen.getByTestId('fit-followup') as HTMLAnchorElement;
    expect(link.textContent).toBe('Buying this? We’ll ask how it fits');
    expect(link.target).toBe('_blank');
    const url = new URL(link.href);
    expect(`${url.origin}${url.pathname}`).toBe(FOLLOW_UP);
    expect([...url.searchParams]).toEqual([
      ['usp', 'pp_url'],
      ['entry.1646612076', TEE_URL],
      ['entry.448297407', suggested],
    ]);
    // Never the body: no height, weight or chest anywhere in it.
    for (const n of ['163', '56', '88']) expect(link.href).not.toContain(n);
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith('fit-followup-opened');
  });

  it('keeps the suggested size when another size is picked', async () => {
    open();
    await checkTee();
    fireEvent.click(within(screen.getByRole('group', { name: 'Sizes' })).getAllByRole('button', { pressed: false })[0]!);
    expect(new URL((screen.getByTestId('fit-followup') as HTMLAnchorElement).href).searchParams.get('entry.448297407')).toBe(suggested);
  });

  it('has no follow-up link without the form', async () => {
    forms.followUp = false;
    open();
    await checkTee();
    expect(screen.getByTestId('check-result')).toBeTruthy();
    expect(screen.queryByTestId('fit-followup')).toBeNull();
  });
});

describe('the About sheet', () => {
  it('says Choudo is in beta and links to the waitlist', () => {
    render(<AboutSheet onClose={() => {}} />);
    expect(screen.getByText('Choudo is in beta. Sizes are still being tested against real purchases.')).toBeTruthy();
    expect((screen.getByRole('link', { name: 'Get the iPhone app when it’s out' }) as HTMLAnchorElement).href).toBe(WAITLIST);
  });

  it('has no waitlist link without the form’s address', () => {
    forms.waitlist = false;
    render(<AboutSheet onClose={() => {}} />);
    expect(screen.queryByRole('link', { name: 'Get the iPhone app when it’s out' })).toBeNull();
  });
});
