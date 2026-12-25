import { useCallback, useEffect, useRef, useState } from 'react';
import type { BodyType } from '@choudo/core/domain/body';
import {
  linkBrand,
  parseBodyChartLink,
  parseProductLink,
  shopKey,
  uniqloGarmentId,
  zaraGarmentId,
  type BodyChartKey,
  type BodyChartLink,
  type ShopKey,
  type UniqloLink,
  type ZaraLink,
} from '@choudo/core/domain/links';
import { linkError, type CheckError, type LinkBrand } from '@choudo/core/ui-logic/checkText';
import { addFetched, addUnsupportedHost, findFetched, readyFetched, type ReadyFetched } from '@choudo/core/ui-logic/state/fetched';
import type { StoredFetched } from '@choudo/core/ui-logic/state/stored';
import { checkUniqloLink, type FetchOptions } from './fetchUniqlo';
import { checkZaraLink } from './fetchZara';
import { ZARA_ON_WEB } from './service';

/** What the Check tab shows under the field. `brand` names the brand in the wording. */
export type CheckState =
  | { kind: 'idle' }
  | { kind: 'loading'; brand: LinkBrand }
  | { kind: 'result'; fetched: ReadyFetched }
  /**
   * A body-chart brand's product: answered from its body chart, nothing fetched. `told`: whose piece it is, once someone
   * has said; kept here because Your size and the other tabs take the card's place.
   */
  | { kind: 'body-chart'; link: BodyChartLink; told: BodyType | null }
  /** `chart`: a page on a body-chart brand's store that isn't a product. */
  | { kind: 'error'; error: CheckError; brand?: LinkBrand; chart?: BodyChartKey };

type ReadableLink = UniqloLink | ZaraLink;

/** The stored lists the check reads and writes (App keeps them, so every screen sees the same). */
export interface LinkStorage {
  list: readonly StoredFetched[];
  setList: (next: StoredFetched[]) => void;
  hosts: readonly string[];
  setHosts: (next: string[]) => void;
}

export interface LinkCheckEvents {
  /** A check gave a size chart (fetched or stored). Called with nothing about the product. */
  onChecked?: () => void;
  /**
   * A pasted link was from a brand or region Choudo can't read yet (also a Uniqlo page that isn't
   * a US product). Called with the shop's key from a fixed list, never the host or the link.
   */
  onUnsupported?: (shop: ShopKey) => void;
  /** A body-chart brand's product link (after onChecked). Called with nothing about the product. */
  onBodyChart?: () => void;
}

export interface LinkCheck {
  state: CheckState;
  /**
   * Read the pasted text: a link Choudo can't read says why at once; a body-chart brand's product is
   * answered from its chart; a Uniqlo US one (and a Zara US one with ZARA_ON_WEB) is fetched (or read
   * from the cache).
   */
  check: (text: string) => void;
  /** Try the last link again (after a network error). */
  retry: () => void;
  /** Show a stored product's result again, from the cache. */
  showStored: (garmentId: string) => void;
  /** Whose piece the checked link is, when the link doesn't say (BodyChartCard asks). */
  tell: (sizing: BodyType) => void;
}

/**
 * The Check tab's flow (the phone's useLinkCheck): parse, fetch through the fetch service,
 * store. The fetched list is the cache and the "From your link" garments; the hosts it
 * couldn't read are kept for Test mode. Only the product code (Zara: its number and colour id) is sent.
 */
export function useLinkCheck(storage: LinkStorage, events: LinkCheckEvents = {}, options: FetchOptions = {}): LinkCheck {
  const [state, setState] = useState<CheckState>({ kind: 'idle' });
  // The latest stored values for callbacks that finish after a re-render.
  const latest = useRef({ storage, events, options });
  latest.current = { storage, events, options };
  const lastLink = useRef<ReadableLink | null>(null);
  // Each check gets a number: an older one that finishes late is ignored.
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current += 1;
    },
    [],
  );

  const show = useCallback((entry: StoredFetched, brand?: LinkBrand) => {
    const ready = readyFetched([entry])[0];
    setState(ready ? { kind: 'result', fetched: ready } : { kind: 'error', error: 'unreadable-chart', ...(brand ? { brand } : {}) });
  }, []);

  const run = useCallback(
    async (link: ReadableLink) => {
      const id = ++request.current;
      lastLink.current = link;
      setState({ kind: 'loading', brand: link.brand });
      const { storage: stored, options: fetchOptions } = latest.current;
      const outcome =
        link.brand === 'zara'
          ? await checkZaraLink(link, { ...fetchOptions, cached: findFetched(stored.list, zaraGarmentId(link.seoId)) })
          : await checkUniqloLink(link, { ...fetchOptions, cached: findFetched(stored.list, uniqloGarmentId(link.productCode)) });
      if (id !== request.current) return;
      if (outcome.kind === 'error') {
        setState({ kind: 'error', error: outcome.error, brand: link.brand });
        return;
      }
      if (!outcome.fromCache) latest.current.storage.setList(addFetched(latest.current.storage.list, outcome.entry));
      latest.current.events.onChecked?.();
      show(outcome.entry, link.brand);
    },
    [show],
  );

  const check = useCallback(
    (text: string) => {
      // Body-chart brands first: nothing is fetched, and they never count as unsupported.
      const chartLink = parseBodyChartLink(text);
      if (chartLink !== null) {
        request.current += 1;
        if ('notAProduct' in chartLink) {
          setState({ kind: 'error', error: 'no-link', chart: chartLink.chart });
          return;
        }
        latest.current.events.onChecked?.();
        latest.current.events.onBodyChart?.();
        // The same piece checked again keeps its answer.
        setState((was) => ({ kind: 'body-chart', link: chartLink, told: was.kind === 'body-chart' && was.link.url === chartLink.url ? was.told : null }));
        return;
      }
      const link = parseProductLink(text);
      // Without Zara on the website (ZARA_ON_WEB), any zara.com link is "app-only" and nothing is asked.
      const error = linkError(link, { zara: ZARA_ON_WEB });
      if (error !== null || link === null || link.brand === 'unknown') {
        request.current += 1;
        const unsupported =
          error === 'unknown-brand' || error === 'other-region' || error === 'app-only' || (link?.brand === 'unknown' && link.uniqlo !== undefined);
        // Only a Zara link reaches here with its brand set (app-only); any other is unknown, with its host.
        if (unsupported && link) latest.current.events.onUnsupported?.(link.brand === 'unknown' ? shopKey(link.host) : 'zara');
        if (link?.brand === 'unknown' && error === 'unknown-brand') {
          const { hosts, setHosts } = latest.current.storage;
          setHosts(addUnsupportedHost(hosts, link.host));
        }
        const brand = linkBrand(link);
        setState({ kind: 'error', error: error ?? 'no-link', ...(brand ? { brand } : {}) });
        return;
      }
      void run(link);
    },
    [run],
  );

  const retry = useCallback(() => {
    if (lastLink.current) void run(lastLink.current);
  }, [run]);

  const showStored = useCallback(
    (garmentId: string) => {
      const entry = findFetched(latest.current.storage.list, garmentId);
      if (!entry) return;
      request.current += 1;
      show(entry);
    },
    [show],
  );

  const tell = useCallback((told: BodyType) => setState((was) => (was.kind === 'body-chart' ? { ...was, told } : was)), []);

  return { state, check, retry, showStored, tell };
}
