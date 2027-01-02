import { BODY_CHARTS, type BrandKey, type BrandProduct } from '@choudo/core/domain/links';
import { bodyModel, shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { brandProductsFor } from '@choudo/core/ui-logic/state/feed';
import { herFeed } from '@choudo/core/ui-logic/state/herFeed';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Rect } from '@/components/wall';
import { useAppActive } from '@/hooks/use-app-active';
import { useCatalogue } from '@/hooks/use-catalogue';
import { useCloset } from '@/hooks/use-closet';
import { useGarments } from '@/hooks/use-garments';
import { useMyShops } from '@/hooks/use-my-shops';
import { usePreference } from '@/hooks/use-preference';
import { useRecord } from '@/hooks/use-record';
import { useSeen } from '@/hooks/use-seen';
import { useWayIn } from '@/hooks/use-started';
import { useUnits } from '@/hooks/use-units';
import { useBrandProducts } from '@/links/brand-feed';
import { ForYou, type ForYouView } from '@/screens/for-you';
import type { FeedHandle } from '@/screens/for-you/feed';

/** A feed, and what it was built from: when one of these has changed, it's out of date. */
interface BuiltFeed {
  key: number;
  pieces: readonly BrandProduct[];
  products: readonly BrandProduct[];
  record: BodyRecord;
  shops: readonly BrandKey[] | null;
}

/**
 * For you: her feed of the brands' clothes, with Explore's wall beside it, or only the drawings where there are none of theirs.
 * `?piece=<id>` opens it on that piece, once.
 */
export default function ForYouRoute() {
  const wayIn = useWayIn();
  // Only what For you reads (not useWardrobe: picks in the Fitting room don't concern it).
  const [record, setRecord] = useRecord();
  const model = useMemo(() => bodyModel(record), [record]);
  const shop = useMemo(() => shopBody(record), [record]);
  const [shops] = useMyShops();
  const [seen, saw] = useSeen();
  const preference = usePreference();
  const [units] = useUnits();
  const [catalogue, setCatalogue] = useCatalogue();
  const closet = useCloset();
  const garments = useGarments();
  const brandProducts = useBrandProducts();
  const products = useMemo(() => brandProductsFor(brandProducts, record.bodyType, catalogue), [brandProducts, record.bodyType, catalogue]);

  const [view, setView] = useState<ForYouView>('feed');
  const [exploreKey, setExploreKey] = useState(0);
  // Null until the tab is first opened: native tabs all render at launch and stay mounted.
  const [feed, setFeed] = useState<BuiltFeed | null>(null);
  const feedRef = useRef<FeedHandle>(null);

  /** A fresh feed from the top, or with `first` in front. */
  function rebuild(first?: BrandProduct | null) {
    const pieces = herFeed(products, { shops: shops ?? [], swipes: closet.swipes, seen: seen(), body: shop });
    setFeed((old) => ({
      key: (old?.key ?? 0) + 1,
      pieces: first ? [first, ...pieces.filter((p) => p.id !== first.id)] : pieces,
      products,
      record,
      shops,
    }));
  }
  const outOfDate = !feed || feed.record !== record || feed.shops !== shops;
  // The products themselves changed (Show all for a men's body, Test mode).
  if (feed && feed.products !== products) rebuild();

  // What the listeners below read: they outlive a render.
  const now = useRef({ rebuild, outOfDate, swipes: closet.swipes });
  now.current = { rebuild, outOfDate, swipes: closet.swipes };

  const atBlur = useRef(closet.swipes);
  const covered = useRef(false);
  const onScreen = useRef(false);
  /** The piece a sheet was opened from: after it, she's still on that one. */
  const asked = useRef<BrandProduct | null>(null);
  const navigation = useNavigation();
  // The tabs themselves lose focus when a screen is pushed over them (not when another tab is
  // chosen); the tabs hear it before this screen's own blur, so it's only noted while For you shows.
  useEffect(() => {
    const tabs = navigation.getParent();
    const blur = tabs?.addListener('blur', () => {
      if (onScreen.current) covered.current = true;
    });
    // That screen closed onto another tab. (isFocused() isn't up to date yet here.)
    const focus = tabs?.addListener('focus', () => {
      const state = navigation.getState();
      if (state?.routes[state.index]?.name !== 'discover') covered.current = false;
    });
    return () => {
      blur?.();
      focus?.();
    };
  }, [navigation]);
  // Back on screen. After another tab, a changed body, shop or save starts a fresh feed from the top. After
  // a screen over this one, saves only fill hearts, and a changed body keeps the piece she asked about.
  useFocusEffect(
    useCallback(() => {
      const saves = !covered.current && now.current.swipes !== atBlur.current;
      if (now.current.outOfDate || saves) now.current.rebuild(covered.current ? asked.current : null);
      if (saves) setExploreKey((key) => key + 1);
      covered.current = false;
      asked.current = null;
      onScreen.current = true;
      return () => {
        onScreen.current = false;
        atBlur.current = now.current.swipes;
      };
    }, []),
  );

  // Her height, given over the drawings. One still in its field when she picks All is kept a moment later.
  useEffect(() => {
    if (feed && onScreen.current && outOfDate) rebuild();
  }, [record]);
  // Her tab, pressed while she's on it: back to the feed.
  useEffect(
    () =>
      navigation.addListener('tabPress' as never, () => {
        if (onScreen.current) setView('feed');
      }),
    [navigation],
  );

  /** Go to the feed, on this piece; `from` is its photo's place on the wall, when she tapped it there. */
  function openPiece(product: BrandProduct, from?: Rect | null) {
    setView('feed');
    feedRef.current?.show(product, from);
  }
  const { piece } = useLocalSearchParams<{ piece?: string }>();
  const opened = feed !== null;
  useEffect(() => {
    if (!piece || !opened) return;
    router.setParams({ piece: undefined });
    const product = products.find((p) => p.id === piece);
    if (!product) return;
    asked.current = product;
    openPiece(product);
  }, [piece, opened]);

  const focused = useIsFocused();
  const appActive = useAppActive();
  if (wayIn || !feed) return wayIn;
  return (
    <ForYou
      feed={products.length > 0 ? feed : null}
      feedRef={feedRef}
      view={view}
      onView={setView}
      catalogue={catalogue}
      onCatalogueChange={(scope) => {
        // Where she is, though the feed may only now have something in it.
        setView('explore');
        setCatalogue(scope);
      }}
      model={model}
      shop={shop}
      record={record}
      onRecordChange={setRecord}
      preference={preference}
      units={units}
      closet={closet}
      garments={garments}
      brandProducts={brandProducts}
      exploreKey={exploreKey}
      onSeen={saw}
      onOpenPiece={(product, from) => {
        // Not from a sheet: a later fresh feed puts nothing in front.
        asked.current = null;
        openPiece(product, from);
      }}
      onWhy={(product) => {
        asked.current = product;
        router.push({ pathname: '/why/[id]', params: { id: product.id } });
      }}
      onAskSize={(product) => {
        asked.current = product;
        router.push({ pathname: '/shop/[key]', params: { key: BODY_CHARTS[product.chartKey].brand, kind: product.kind } });
      }}
      onOpenItem={(item) => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
      onOpenCheck={() => router.navigate('/check')}
      onOpenYourSize={() => router.navigate('/your-size')}
      onOpenSaved={() => router.navigate('/closet')}
      active={focused && appActive}
    />
  );
}
