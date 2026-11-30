/**
 * Opens a product link in Chromium on this laptop (Playwright) and captures what a
 * reader needs: the page's text, screenshots, the size guide if a control opens
 * one, and every product image URL. Cookie banners get the privacy-preserving
 * answer (reject / necessary only) when one is offered. Loaded only by the dev
 * server's handlers; Playwright is imported inside the function.
 */

import type { BrowserContext, Page } from 'playwright';

export interface PageCapture {
  finalUrl: string;
  status: number;
  title: string;
  text: string;
  screenshots: Buffer[];
  sizeGuide: { text: string; screenshots: Buffer[] } | null;
  imageUrls: string[];
}

const VIEWPORT = { width: 1366, height: 900 };
const MAX_SLICES = 4;
const SIZE_GUIDE = /size (guide|chart)|sizing|fit guide|measurements/i;
const GARMENT_TAB = /^\s*(product|garment) (size|sizes|measurements)\s*$/i;
const REJECT = /^(reject( all)?( cookies)?|decline( all)?|(use )?(only )?(strictly )?necessary( cookies)?( only)?|refuse( all)?)$/i;

async function settle(page: Page, ms = 20_000) {
  await page.waitForLoadState('networkidle', { timeout: ms }).catch(() => {});
}

/** Click a visible "reject" / "necessary only" button; else a banner's close button. */
async function dismissCookies(page: Page) {
  const reject = page.getByRole('button', { name: REJECT });
  for (const el of await reject.all()) {
    if (await el.isVisible().catch(() => false)) {
      await el.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(500);
      return;
    }
  }
  const close = page.locator(
    '[id*="cookie" i] [aria-label*="close" i], [class*="cookie" i] [aria-label*="close" i], [id*="consent" i] [aria-label*="close" i], [class*="consent" i] [aria-label*="close" i]',
  );
  for (const el of await close.all()) {
    if (await el.isVisible().catch(() => false)) {
      await el.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(500);
      return;
    }
  }
}

/** The page, top to bottom, in up to MAX_SLICES viewport-sized PNGs. */
async function slices(page: Page): Promise<Buffer[]> {
  const height = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => VIEWPORT.height);
  const shots: Buffer[] = [];
  for (let i = 0; i < MAX_SLICES && i * VIEWPORT.height < height; i++) {
    const clip = { x: 0, y: i * VIEWPORT.height, width: VIEWPORT.width, height: Math.min(VIEWPORT.height, height - i * VIEWPORT.height) };
    shots.push(await page.screenshot({ type: 'png', fullPage: true, clip }));
  }
  return shots;
}

/** Product image URLs: each img's largest source, and JSON-LD `image`. https only, deduplicated. */
async function imageUrls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out = new Set<string>();
    const add = (u: unknown) => {
      if (typeof u !== 'string' || !u) return;
      try {
        const abs = new URL(u, location.href);
        if (abs.protocol === 'https:') out.add(abs.href);
      } catch {
        /* not a URL */
      }
    };
    for (const img of Array.from(document.images)) {
      const set = img.getAttribute('srcset') ?? img.getAttribute('data-srcset');
      if (set) {
        const best = set
          .split(',')
          .map((s) => s.trim().split(/\s+/))
          .map(([u, w]) => ({ u, w: parseFloat(w ?? '1') || 1 }))
          .sort((a, b) => b.w - a.w)[0];
        add(best?.u);
      } else add(img.currentSrc || img.src || img.getAttribute('data-src'));
    }
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      const n = node as Record<string, unknown>;
      const image = n.image;
      if (typeof image === 'string') add(image);
      else if (Array.isArray(image)) image.forEach((i) => add(typeof i === 'string' ? i : (i as Record<string, unknown>)?.url));
      else if (image && typeof image === 'object') add((image as Record<string, unknown>).url);
      Object.values(n).forEach((v) => (Array.isArray(v) ? v.forEach(walk) : typeof v === 'object' && walk(v)));
    };
    for (const s of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
      try {
        walk(JSON.parse(s.textContent ?? ''));
      } catch {
        /* bad JSON-LD */
      }
    }
    return [...out].slice(0, 80);
  });
}

/**
 * Mark the overlay a size-guide click opened: a visible dialog, drawer, modal,
 * flyout or pop-up with numbers in it (the one with the most text, short of the
 * whole page). Shops rarely use role="dialog" (Uniqlo's is a drawer).
 */
async function markOverlay(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const SEL =
      '[role="dialog"], [aria-modal="true"], [class*="drawer" i], [class*="modal" i], [class*="dialog" i], [class*="flyout" i], [class*="popup" i], [class*="size-guide" i], [class*="sizeguide" i], [class*="size-chart" i]';
    const pageLength = document.body.innerText.length;
    let best: Element | null = null;
    let bestLength = 0;
    for (const n of Array.from(document.querySelectorAll(SEL))) {
      const r = n.getBoundingClientRect();
      const s = getComputedStyle(n);
      if (r.width < 100 || r.height < 100 || s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.1) continue;
      const text = (n as HTMLElement).innerText ?? '';
      if (!/\d/.test(text) || text.length >= pageLength * 0.9) continue;
      if (text.length > bestLength) {
        best = n;
        bestLength = text.length;
      }
    }
    best?.setAttribute('data-linkfit-guide', '1');
    return best !== null;
  });
}

/** Click the first visible size-guide control and capture what it opens: a pop-up page, a dialog, or the page itself. */
async function openSizeGuide(page: Page, context: BrowserContext): Promise<PageCapture['sizeGuide']> {
  const controls = page.locator('a, button, [role="button"], summary').filter({ hasText: SIZE_GUIDE });
  for (const el of (await controls.all()).slice(0, 12)) {
    if (!(await el.isVisible().catch(() => false))) continue;
    const popup = context.waitForEvent('page', { timeout: 4000 }).catch(() => null);
    const before = page.url();
    if (!(await el.click({ timeout: 5000 }).then(() => true).catch(() => false))) continue;
    const opened = await popup;
    if (opened) {
      await settle(opened, 10_000);
      const text = await opened.innerText('body').catch(() => '');
      const shots = await slices(opened);
      await opened.close().catch(() => {});
      return { text, screenshots: shots };
    }
    await page.waitForTimeout(2500);
    if (await markOverlay(page)) {
      const guide = page.locator('[data-linkfit-guide]').first();
      const shot = () => guide.screenshot({ type: 'png' }).catch(() => page.screenshot({ type: 'png' }));
      const text = await guide.innerText().catch(() => '');
      const screenshots = [await shot()];
      // Many guides open on the body chart; the garment's own measurements are a tab away.
      const tab = guide.getByText(GARMENT_TAB).first();
      if (await tab.isVisible().catch(() => false)) {
        await tab.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(1500);
        const garmentText = await guide.innerText().catch(() => '');
        if (garmentText !== text) return { text: `${text}\n\n${garmentText}`, screenshots: [...screenshots, await shot()] };
      }
      return { text, screenshots };
    }
    if (page.url() !== before) await settle(page, 10_000);
    return { text: await page.innerText('body').catch(() => ''), screenshots: [await page.screenshot({ type: 'png' })] };
  }
  return null;
}

/**
 * Open `url` with a persistent profile (cookies and a check passed once are kept),
 * wait for the network to go quiet (at most 20 s), and capture it. Headless unless
 * LINKFIT_HEADED=1, which shows the window (a check the shop asks a person to pass
 * is Ryo's to pass, by hand).
 */
export async function openProductPage(url: string, profileDir: string): Promise<PageCapture> {
  const { chromium } = await import('playwright');
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: process.env.LINKFIT_HEADED !== '1',
    viewport: VIEWPORT,
    locale: 'en-US',
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await settle(page);
    await dismissCookies(page);
    const status = response?.status() ?? 0;
    const title = await page.title().catch(() => '');
    const text = await page.innerText('body').catch(() => '');
    const images = await imageUrls(page).catch(() => []);
    const screenshots = await slices(page);
    const sizeGuide = status < 400 ? await openSizeGuide(page, context).catch(() => null) : null;
    return { finalUrl: page.url(), status, title, text, screenshots, sizeGuide, imageUrls: images };
  } finally {
    await context.close().catch(() => {});
  }
}
