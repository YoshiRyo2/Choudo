/**
 * Anonymous step counts with GoatCounter, so we can see how far people get. The production
 * build loads GoatCounter's script (build/goatCounter.ts), which counts the page view by
 * itself; `track` adds one of the fixed events below. It never sends anything else: no
 * body numbers, sizes, garments or stored data, and the names never carry any of them.
 *
 * Each event counts at most once per session (sessionStorage, in memory when that's
 * blocked). Where GoatCounter isn't loaded (dev server, tests, an ad blocker) `track`
 * does nothing; one called while the script is still loading is sent when it arrives.
 */

import { SHOP_KEYS, type ShopKey } from '@choudo/core/domain/links/shopKey';

/** A pasted link from this shop couldn't be read: the shop's key from a fixed list, never the host or the link. */
export type UnsupportedShopEvent = `unsupported-${ShopKey}`;

export const unsupportedEvent = (shop: ShopKey): UnsupportedShopEvent => `unsupported-${shop}`;

const STEP_EVENTS = [
  'fitting-room-opened',
  'fit-details-opened',
  'discover-opened',
  'check-opened',
  'closet-opened',
  'garment-saved',
  /** A pasted link gave a size chart. Never the link, the product or a size. */
  'link-checked',
  /** A pasted link was from a brand or region Choudo can't read yet. Never the link or its host. */
  'link-unsupported',
  /** A pasted link was a body-chart brand's product (Princess Polly, Edikted), answered from its chart. Never the link. */
  'body-chart-checked',
  /** "Get the iPhone app when it's out" (the waitlist form) was tapped. Nothing typed there is counted. */
  'waitlist-opened',
  /** "Buying this? We'll ask how it fits" (the fit follow-up form) was tapped. */
  'fit-followup-opened',
  /** "Shop at …" on a brand product (For you or the Closet) was tapped. Never the product, brand or size. */
  'brand-shop-opened',
  /** A piece's item page was opened (For you or Saved). Never the product, brand or size. */
  'item-opened',
  /** A piece in "Similar for less" was opened. Never the product, brand, price or size. */
  'for-less-opened',
  /** Your size showed a size at the shops. Never which size, shop or measurement. */
  'sizes-shown',
  /** A size she wears was picked, on Your size or where a piece asked for one. Never the shop or the size. */
  'worn-size-added',
  /** A typed bust, waist or hips was saved, on Your size or where a piece asked for one. Never which one or the number. */
  'measurement-typed',
] as const;

/** The step events, then one `unsupported-<shop>` per shop key (the total stays `link-unsupported`). */
export const TRACK_EVENTS: readonly TrackEvent[] = [...STEP_EVENTS, ...SHOP_KEYS.map(unsupportedEvent)];

export type TrackEvent = (typeof STEP_EVENTS)[number] | UnsupportedShopEvent;

export const TRACKED_SESSION_KEY = 'choudo.tracked.v1';

/** The part of count.js's `window.goatcounter` we use. */
export type GoatCounter = { count?: (vars: { path: string; event: boolean }) => void };

/** What a tracker needs from the page: replaced in tests. */
export type TrackerEnv = {
  /** `window.goatcounter`, once count.js has run. */
  goatcounter(): GoatCounter | undefined;
  /** count.js's <script>, while it may still be loading; null when the page has none. */
  script(): Pick<HTMLScriptElement, 'addEventListener'> | null;
  session: { getItem(key: string): string | null; setItem(key: string, value: string): void } | null;
};

export function createTracker(env: TrackerEnv) {
  const memory = new Set<string>();
  const waiting = new Set<TrackEvent>();
  let listening = false;

  const sent = (event: TrackEvent): boolean => {
    try {
      if (!env.session) throw new Error('No session storage');
      const raw: unknown = JSON.parse(env.session.getItem(TRACKED_SESSION_KEY) ?? '[]');
      return Array.isArray(raw) && raw.includes(event);
    } catch {
      return memory.has(event);
    }
  };
  const markSent = (event: TrackEvent) => {
    memory.add(event);
    try {
      if (!env.session) return;
      const raw: unknown = JSON.parse(env.session.getItem(TRACKED_SESSION_KEY) ?? '[]');
      const list = Array.isArray(raw) ? raw.filter((e) => typeof e === 'string') : [];
      env.session.setItem(TRACKED_SESSION_KEY, JSON.stringify([...list, event]));
    } catch {
      // kept in memory
    }
  };

  /** Sends now if count.js is ready; false when it isn't (or it threw). */
  const send = (event: TrackEvent): boolean => {
    try {
      const count = env.goatcounter()?.count;
      if (typeof count !== 'function') return false;
      count({ path: event, event: true });
      markSent(event);
      return true;
    } catch {
      return false;
    }
  };

  const flush = () => {
    for (const event of waiting) if (!sent(event)) send(event);
    waiting.clear();
  };

  return function track(event: TrackEvent): void {
    try {
      if (!TRACK_EVENTS.includes(event) || sent(event) || send(event)) return;
      const script = env.script();
      if (!script) return; // no GoatCounter on this page
      waiting.add(event);
      if (!listening) {
        listening = true;
        script.addEventListener('load', flush, { once: true });
      }
    } catch {
      // counting must never break the app
    }
  };
}

const browserEnv: TrackerEnv = {
  goatcounter: () => (globalThis as { goatcounter?: GoatCounter }).goatcounter,
  script: () => globalThis.document?.querySelector<HTMLScriptElement>('script[data-goatcounter]') ?? null,
  session: (() => {
    try {
      return globalThis.sessionStorage ?? null;
    } catch {
      return null;
    }
  })(),
};

/** Counts one of the fixed steps, at most once per session. Never throws. */
export const track = createTracker(browserEnv);
