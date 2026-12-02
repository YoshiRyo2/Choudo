/**
 * Opens a product link in Chromium on this laptop (Playwright) and captures what a
 * reader needs: the page's text, screenshots, the size guide if a control opens
 * one (and which controls it tried), every product image URL, and the data code reads: every table (the page's
 * and the size guide's), the JSON-LD and, on a Shopify shop, its product JSON. Cookie banners get the privacy-preserving
 * answer (reject / necessary only) when one is offered. Loaded only by the dev
 * server's handlers; Playwright is imported inside the function.
 */

import type { BrowserContext, Locator, Page } from 'playwright';
import { productImages } from '../../src/dev/linkFit/pageImages';
import { blockedError, hasProductData, looksBlocked } from '../../src/dev/linkFit/readerPrompt';
import { sectionsToOpen, type SectionControl } from '../../src/dev/linkFit/sections';
import { looksLikeSizeGuide, rankSizeGuideControls } from '../../src/dev/linkFit/sizeGuide';
import type { CodeCapture, SizeGuideTry } from '../../src/dev/linkFit/readLinkOrder';
import type { PageTable } from '../../src/dev/linkFit/tableChart';

export interface PageCapture extends CodeCapture {
  finalUrl: string;
  status: number;
  title: string;
  text: string;
  screenshots: Buffer[];
  sizeGuide: { text: string; screenshots: Buffer[] } | null;
  imageUrls: string[];
  sizeGuideTried: SizeGuideTry[];
}

const VIEWPORT = { width: 1366, height: 900 };
const MAX_SLICES = 4;
const SIZE_GUIDE = /size (guide|chart)|sizing|size (&|and) fit|fit guide|measurements/i;
/** Controls offered at most, and the best-ranked ones clicked at most, looking for the guide. */
const MAX_CONTROLS = 20;
const MAX_GUIDE_TRIES = 3;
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

/**
 * Open the page's closed sections ("Details", "Size & Fit") so their measurements are
 * in its text: sectionsToOpen picks closed <summary>s and aria-expanded="false" controls
 * with a section's label, never one in a link or one that submits a form. Element
 * handles, not locators: opening one section can add controls, and a locator's index
 * would then click a control never checked. A click that fails is ignored.
 */
async function openSections(page: Page) {
  const candidates = await page.locator('summary, button[aria-expanded], [role="button"][aria-expanded]').elementHandles();
  const controls = await Promise.all(
    candidates.map((el) =>
      el
        .evaluate((node): SectionControl => {
          const n = node as Element;
          const details = n.tagName === 'SUMMARY' && n.parentElement?.tagName === 'DETAILS' ? n.parentElement : null;
          return {
            tag: n.tagName,
            text: (n as HTMLElement).innerText ?? n.textContent ?? '',
            // A <summary> has no aria-expanded: its <details>' open says whether it's open.
            expanded: details ? String(details.hasAttribute('open')) : n.getAttribute('aria-expanded'),
            href: n.closest('a[href]')?.getAttribute('href') ?? null,
            submits: n instanceof HTMLButtonElement && n.type === 'submit' && n.form !== null,
          };
        })
        .catch((): SectionControl => ({ tag: '', text: '', expanded: null, href: null, submits: false })),
    ),
  );
  const chosen = sectionsToOpen(controls);
  for (const i of chosen) await candidates[i]!.click({ timeout: 3000 }).catch(() => {});
  if (chosen.length) await page.waitForTimeout(500);
  await Promise.all(candidates.map((el) => el.dispose().catch(() => {})));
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

/** Product image URLs: each img's largest source, and JSON-LD `image`, sorted and trimmed by productImages. https only. */
async function imageUrls(page: Page): Promise<string[]> {
  const found = await page.evaluate(() => {
    const out: { url: string; width: number; height: number; fromJsonLd: boolean }[] = [];
    const add = (u: unknown, width: number, height: number, fromJsonLd: boolean) => {
      if (typeof u !== 'string' || !u) return;
      try {
        const abs = new URL(u, location.href);
        if (abs.protocol === 'https:') out.push({ url: abs.href, width, height, fromJsonLd });
      } catch {
        /* not a URL */
      }
    };
    for (const img of Array.from(document.images)) {
      const [w, h] = [img.naturalWidth, img.naturalHeight];
      const set = img.getAttribute('srcset') ?? img.getAttribute('data-srcset');
      if (set) {
        const best = set
          .split(',')
          .map((s) => s.trim().split(/\s+/))
          .map(([u, w]) => ({ u, w: parseFloat(w ?? '1') || 1 }))
          .sort((a, b) => b.w - a.w)[0];
        add(best?.u, w, h, false);
      } else add(img.currentSrc || img.src || img.getAttribute('data-src'), w, h, false);
    }
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      const n = node as Record<string, unknown>;
      const image = n.image;
      if (typeof image === 'string') add(image, 0, 0, true);
      else if (Array.isArray(image)) image.forEach((i) => add(typeof i === 'string' ? i : ((i as Record<string, unknown>)?.url ?? (i as Record<string, unknown>)?.contentUrl), 0, 0, true));
      else if (image && typeof image === 'object') add((image as Record<string, unknown>).url ?? (image as Record<string, unknown>).contentUrl, 0, 0, true);
      Object.values(n).forEach((v) => (Array.isArray(v) ? v.forEach(walk) : typeof v === 'object' && walk(v)));
    };
    for (const s of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
      try {
        walk(JSON.parse(s.textContent ?? ''));
      } catch {
        /* bad JSON-LD */
      }
    }
    return out;
  });
  return productImages(found);
}

/**
 * Every table under `rootSelector` (and every role="table" grid) as rows of cell
 * texts, a spanned cell repeated in each column it covers, with the nearest caption
 * or heading and the text around it (at most 300 characters).
 */
async function tablesIn(page: Page, rootSelector: string, where: PageTable['where']): Promise<PageTable[]> {
  const raw = await page.evaluate((selector) => {
    const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
    const textOf = (el: Element) => tidy((el as HTMLElement).innerText ?? el.textContent);
    const grids: { cells: string[][]; context: string }[] = [];
    const context = (table: Element) => {
      const parts: string[] = [];
      const caption = table.querySelector('caption');
      if (caption) parts.push(textOf(caption));
      let node: Element | null = table;
      for (let level = 0; node && level < 4 && parts.join(' ').length < 300; level++) {
        const before = node.previousElementSibling;
        const after = node.nextElementSibling;
        if (before) parts.push(textOf(before).slice(-200));
        if (after && !after.querySelector('table')) parts.push(textOf(after).slice(0, 100));
        node = node.parentElement;
      }
      return tidy(parts.filter(Boolean).join(' · ')).slice(0, 300);
    };
    for (const root of Array.from(document.querySelectorAll(selector))) {
      for (const table of Array.from(root.querySelectorAll('table'))) {
        const grid: string[][] = [];
        Array.from(table.rows).forEach((row, r) => {
          let c = 0;
          for (const cell of Array.from(row.cells)) {
            while (grid[r]?.[c] !== undefined) c++;
            for (let dr = 0; dr < Math.max(1, cell.rowSpan); dr++) {
              for (let dc = 0; dc < Math.max(1, cell.colSpan); dc++) {
                (grid[r + dr] ??= [])[c + dc] = textOf(cell);
              }
            }
            c += Math.max(1, cell.colSpan);
          }
        });
        grids.push({ cells: grid.map((row) => Array.from(row, (x) => x ?? '')), context: context(table) });
      }
      for (const table of Array.from(root.querySelectorAll('[role="table"], [role="grid"]'))) {
        if (table.tagName === 'TABLE') continue;
        const rows = Array.from(table.querySelectorAll('[role="row"]')).map((row) =>
          Array.from(row.querySelectorAll('[role="cell"], [role="gridcell"], [role="columnheader"], [role="rowheader"]')).map(textOf),
        );
        if (rows.length) grids.push({ cells: rows, context: context(table) });
      }
    }
    return grids.filter((g) => g.cells.some((row) => row.some(Boolean)));
  }, rootSelector);
  return raw.map((t) => ({ ...t, where }));
}

/** Every JSON-LD block on the page, parsed (a bad block is left out). */
async function jsonLdOf(page: Page): Promise<unknown[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('script[type="application/ld+json"]')).flatMap((s) => {
      try {
        return [JSON.parse(s.textContent ?? '') as unknown];
      } catch {
        return [];
      }
    }),
  );
}

/**
 * On a Shopify shop, the product's own JSON (<product path>.js), else null. Any
 * /products/ page is asked, window.Shopify or not (a headless storefront hides it);
 * a reply that isn't a product (no title and variants) is null.
 */
async function shopifyProduct(page: Page): Promise<unknown | null> {
  return page.evaluate(async () => {
    if (!/\/products\//.test(location.pathname)) return null;
    try {
      const res = await fetch(`${location.pathname.replace(/\/$/, '')}.js`, { headers: { Accept: 'application/json' } });
      if (!res.ok || !/json|javascript/i.test(res.headers.get('content-type') ?? '')) return null;
      const json = (await res.json()) as { title?: unknown; variants?: unknown };
      return typeof json?.title === 'string' && Array.isArray(json.variants) ? json : null;
    } catch {
      return null;
    }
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
      // An overlay already opened and found not to be a guide (Escape may not close it) is never picked again.
      if (n.closest('[data-linkfit-not-guide]')) continue;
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

/** What a size-guide control opened: its text, screenshots and tables. */
type GuideCapture = { text: string; screenshots: Buffer[]; tables: PageTable[] };

/**
 * A guide printed in inches behind a "CM | IN" toggle (Zara US opens on IN, with no
 * unit on the values): click "CM" and take the tables that changed. tableChart's
 * twinUnits then reads the two as one chart, 2.54 apart, and picks the cm one.
 * Nothing when there's no such toggle or the guide was already in cm.
 */
async function cmTables(page: Page, scope: string, before: PageTable[]): Promise<PageTable[]> {
  const toggle = page.locator(scope).first().getByText(/^\s*cm\s*$/i).first();
  if (!(await toggle.isVisible().catch(() => false))) return [];
  if (!(await toggle.click({ timeout: 3000 }).then(() => true).catch(() => false))) return [];
  await page.waitForTimeout(1500);
  const seen = new Set(before.map((t) => JSON.stringify(t.cells)));
  return (await tablesIn(page, scope, 'size-guide').catch(() => [])).filter((t) => !seen.has(JSON.stringify(t.cells)));
}

/**
 * Click one size-guide control and capture what it opens: a pop-up page, an overlay
 * (a dialog, drawer or modal), or the page itself (it may navigate). Null when the
 * click didn't happen. `close` undoes the opening, for a capture that isn't a guide.
 */
async function openWith(page: Page, context: BrowserContext, el: Locator): Promise<{ capture: GuideCapture; close: () => Promise<void> } | null> {
  const popup = context.waitForEvent('page', { timeout: 4000 }).catch(() => null);
  const before = page.url();
  if (!(await el.click({ timeout: 5000 }).then(() => true).catch(() => false))) return null;
  const opened = await popup;
  if (opened) {
    await settle(opened, 10_000);
    const text = await opened.innerText('body').catch(() => '');
    const shots = await slices(opened);
    const tables = await tablesIn(opened, 'body', 'size-guide').catch(() => []);
    await opened.close().catch(() => {});
    return { capture: { text, screenshots: shots, tables }, close: async () => {} };
  }
  await page.waitForTimeout(2500);
  if (await markOverlay(page)) {
    const guide = page.locator('[data-linkfit-guide]').first();
    const shot = () => guide.screenshot({ type: 'png' }).catch(() => page.screenshot({ type: 'png' }));
    const text = await guide.innerText().catch(() => '');
    const screenshots = [await shot()];
    const tables = await tablesIn(page, '[data-linkfit-guide]', 'size-guide').catch(() => []);
    let capture: GuideCapture = { text, screenshots, tables };
    // Many guides open on the body chart; the garment's own measurements are a tab away.
    const tab = guide.getByText(GARMENT_TAB).first();
    if (await tab.isVisible().catch(() => false)) {
      await tab.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(1500);
      const garmentText = await guide.innerText().catch(() => '');
      if (garmentText !== text) {
        const garmentTables = await tablesIn(page, '[data-linkfit-guide]', 'size-guide').catch(() => []);
        capture = { text: `${text}\n\n${garmentText}`, screenshots: [...screenshots, await shot()], tables: [...tables, ...garmentTables] };
      }
    }
    capture = { ...capture, tables: [...capture.tables, ...(await cmTables(page, '[data-linkfit-guide]', capture.tables))] };
    const close = async () => {
      await page.keyboard.press('Escape').catch(() => {});
      await page
        .evaluate(() =>
          document.querySelectorAll('[data-linkfit-guide]').forEach((n) => {
            n.removeAttribute('data-linkfit-guide');
            n.setAttribute('data-linkfit-not-guide', '1');
          }),
        )
        .catch(() => {});
      await page.waitForTimeout(500);
    };
    return { capture, close };
  }
  const navigated = page.url() !== before;
  if (navigated) await settle(page, 10_000);
  const tables = await tablesIn(page, 'body', 'size-guide').catch(() => []);
  const capture = {
    text: await page.innerText('body').catch(() => ''),
    screenshots: [await page.screenshot({ type: 'png' })],
    tables: [...tables, ...(await cmTables(page, 'body', tables))],
  };
  const close = async () => {
    if (!navigated) return;
    await page.goBack({ timeout: 15_000 }).catch(() => {});
    await settle(page, 10_000);
  };
  return { capture, close };
}

/**
 * The size guide: the page's controls that may open one, best-named first
 * (rankSizeGuideControls), at most MAX_GUIDE_TRIES clicked. What a click opened is
 * kept only when it reads like a size guide; else it's closed and the next is tried.
 * `tried` lists every control that opened something, and whether it was kept.
 */
async function openSizeGuide(page: Page, context: BrowserContext, tried: SizeGuideTry[]): Promise<GuideCapture | null> {
  const controls = (await page.locator('a, button, [role="button"], summary').filter({ hasText: SIZE_GUIDE }).all()).slice(0, MAX_CONTROLS);
  const texts = await Promise.all(controls.map((el) => el.innerText({ timeout: 1000 }).catch(() => '')));
  let tries = 0;
  for (const i of rankSizeGuideControls(texts)) {
    if (tries >= MAX_GUIDE_TRIES) break;
    const el = controls[i]!;
    if (!(await el.isVisible().catch(() => false))) continue;
    tries++;
    const opened = await openWith(page, context, el);
    if (!opened) continue;
    const kept = looksLikeSizeGuide(opened.capture.text);
    tried.push({ text: texts[i]!.replace(/\s+/g, ' ').trim(), kept });
    if (kept) return opened.capture;
    await opened.close();
  }
  return null;
}

/**
 * Open `url` with a persistent profile (cookies and a check passed once are kept),
 * wait for the network to go quiet (at most 20 s), and capture it. Headless first;
 * a shop that blocks it (Zara's Akamai answers a headless browser 403) is opened
 * once more in a window, which most bot walls let through. LINKFIT_HEADED=1 always
 * shows the window (a check the shop asks a person to pass is Ryo's to pass, by
 * hand); LINKFIT_HEADED=0 never does.
 */
export async function openProductPage(url: string, profileDir: string): Promise<PageCapture> {
  const headed = process.env.LINKFIT_HEADED;
  if (headed === '1') return capturePage(url, profileDir, false);
  if (headed === '0') return capturePage(url, profileDir, true);
  try {
    const capture = await capturePage(url, profileDir, true);
    if (!looksBlocked({ ...capture, hasProductData: hasProductData(capture) })) return capture;
  } catch (e) {
    if (!blockedError(e instanceof Error ? e.message : String(e))) throw e;
  }
  return capturePage(url, profileDir, false);
}

async function capturePage(url: string, profileDir: string, headless: boolean): Promise<PageCapture> {
  const { chromium } = await import('playwright');
  const context = await chromium.launchPersistentContext(profileDir, {
    headless,
    viewport: VIEWPORT,
    locale: 'en-US',
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await settle(page);
    await dismissCookies(page);
    // Before the text: a garment's measurements are often in a closed "Details" or "Size & Fit".
    await openSections(page).catch(() => {});
    const status = response?.status() ?? 0;
    const title = await page.title().catch(() => '');
    const text = await page.innerText('body').catch(() => '');
    const images = await imageUrls(page).catch(() => []);
    const screenshots = await slices(page);
    const pageTables = await tablesIn(page, 'body', 'page').catch(() => []);
    const jsonLd = await jsonLdOf(page).catch(() => []);
    const shopify = await shopifyProduct(page).catch(() => null);
    // Before the size guide: opening it may leave for another page (Princess Polly's /pages/sizing).
    const finalUrl = page.url();
    const sizeGuideTried: SizeGuideTry[] = [];
    const guide = status < 400 ? await openSizeGuide(page, context, sizeGuideTried).catch(() => null) : null;
    return {
      finalUrl,
      status,
      title,
      text,
      screenshots,
      sizeGuide: guide ? { text: guide.text, screenshots: guide.screenshots } : null,
      imageUrls: images,
      sizeGuideTried,
      tables: [...pageTables, ...(guide?.tables ?? [])],
      jsonLd,
      shopify,
    };
  } finally {
    await context.close().catch(() => {});
  }
}
