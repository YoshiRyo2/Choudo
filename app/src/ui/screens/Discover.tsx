import { useEffect, useMemo, useState } from 'react';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import { catalogueFor, type CatalogueScope, type Garment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { catalogueOptions, endOfMatchingFeedText } from '@choudo/core/ui-logic/catalogueText';
import { BrandCard } from '../components/BrandCard';
import { SegmentedControl } from '../components/SegmentedControl';
import { FitSheet } from '../components/FitSheet';
import { ShopLink } from '../components/ShopLink';
import { SwipeCard } from '../components/SwipeCard/SwipeCard';
import type { SwipeOutcome } from '@choudo/core/ui-logic/components/SwipeCard/swipe';
import { shownLikes } from '@choudo/core/ui-logic/state/closet';
import { brandProductsFor, buildFeed, mixFeed, outOfSizeLast } from '@choudo/core/ui-logic/state/feed';
import { verdictLine } from '@choudo/core/ui-logic/fitText';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { suggestedFit } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import type { Closet } from '../state/useCloset';
import './Discover.css';

interface DiscoverProps {
  /** Show garments for the user's body type (plus unisex), or all of them. The feed is built once per scope. */
  catalogue: CatalogueScope;
  onCatalogueChange: (scope: CatalogueScope) => void;
  body: BodyInput;
  preference: PreferenceSpec;
  units: UnitSystem;
  /** Every garment the app may show (`publicGarments`: no samples on the public site). */
  garments: readonly Garment[];
  /** Brands' own products (empty where they aren't shown): mixed into the feed, sized by the brand's body chart. */
  brandProducts: readonly BrandProduct[];
  /** Test mode: the fit sheet shows each zone's chances. */
  showOdds?: boolean;
  closet: Closet;
  onTryOn: (garment: Garment, size: string) => void;
  onEditBody: () => void;
  onOpenCloset: () => void;
}

/** How long the card takes to fly off before the next one is shown (ms). */
const LEAVE_MS = 220;

/** A feed of garments on your mannequin, and brands' own products, one card at a time. */
export function Discover({
  catalogue,
  onCatalogueChange,
  body,
  preference,
  units,
  garments,
  brandProducts,
  showOdds,
  closet,
  onTryOn,
  onEditBody,
  onOpenCloset,
}: DiscoverProps) {
  const model = useMemo(() => estimateBody(body), [body]);
  // The feed is fixed when the screen opens, so swiping doesn't reshuffle it.
  const [feed] = useState(() => {
    const brands = brandProductsFor(brandProducts, body.bodyType, catalogue);
    const mixed = buildFeed<Garment | BrandProduct>(mixFeed(catalogueFor(garments, body.bodyType, catalogue), brands), closet.swipes);
    return outOfSizeLast<Garment, BrandProduct>(mixed, (product) => brandAnswer(product, model).size);
  });
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState<SwipeOutcome>(null);
  const [details, setDetails] = useState<Garment | null>(null);

  const card = (item: Garment | BrandProduct | undefined) => {
    if (!item) return null;
    if ('chartKey' in item) {
      const answer = brandAnswer(item, model);
      return { id: item.id, sizeShown: answer.size, product: item, answer };
    }
    const suggested = suggestedFit(model, item, preference);
    const verdict = verdictLine(garmentOdds(model, item, preference), suggested.fit.sizeLabel, item);
    return { id: item.id, sizeShown: suggested.fit.sizeLabel, garment: item, ...suggested, verdict };
  };
  const current = card(feed[index]);
  const next = card(feed[index + 1]);

  function decide(outcome: 'like' | 'pass') {
    if (!current || leaving) return;
    setLeaving(outcome);
    closet.swipe(current.id, current.sizeShown, outcome === 'like');
    if (outcome === 'like') track('garment-saved');
    window.setTimeout(() => {
      setLeaving(null);
      setIndex((i) => i + 1);
    }, LEAVE_MS);
  }

  // Arrow keys like and pass, while no details sheet is open.
  useEffect(() => {
    if (!current || details) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') decide('like');
      else if (e.key === 'ArrowLeft') decide('pass');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const left = feed.length - index;
  const likedCount = shownLikes(closet.liked, [...garments, ...brandProducts]).length;

  return (
    <main className="discover">
      <header className="screen-head">
        <h1>Discover</h1>
        {current && <span className="screen-head__meta num">{left} to go</span>}
      </header>
      <div className="discover__scope">
        <SegmentedControl
          label="Show"
          hideLabel
          value={catalogue}
          options={catalogueOptions(body.bodyType)}
          onChange={onCatalogueChange}
        />
      </div>

      {current ? (
        <>
          <section className="discover__deck" aria-label="Garment cards">
            {next && (
              <div className="swipe-card is-next" aria-hidden="true" key={`next-${next.id}`}>
                {/* A plain stand-in keeps the second mannequin from rendering twice per swipe. */}
              </div>
            )}
            {current.product ? (
              <BrandCard key={current.id} product={current.product} answer={current.answer} leaving={leaving} interactive onDecide={decide} />
            ) : (
              <SwipeCard
                key={current.id}
                garment={current.garment}
                body={model.measurements}
                fit={current.fit}
                recommended={current.recommended}
                verdict={current.verdict}
                leaving={leaving}
                interactive={!details}
                onDecide={decide}
                onOpen={() => setDetails(current.garment)}
              />
            )}
          </section>

          <div className="discover__actions">
            <button type="button" className="discover__action is-pass" onClick={() => decide('pass')} aria-label="Pass">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            {current.product ? (
              <ShopLink product={current.product} className="button button--outline button--small" />
            ) : (
              <button type="button" className="button button--outline button--small" onClick={() => !leaving && setDetails(current.garment)}>
                Fit details
              </button>
            )}
            <button type="button" className="discover__action is-like" onClick={() => decide('like')} aria-label="Like">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
              </svg>
            </button>
          </div>
        </>
      ) : (
        <section className="empty-state discover__end">
          <h2>No more garments</h2>
          {catalogue === 'matching' ? (
            <>
              <p>{endOfMatchingFeedText(body.bodyType)}</p>
              <button type="button" className="button button--outline" onClick={() => onCatalogueChange('all')}>
                Show all garments
              </button>
            </>
          ) : (
            <p>You’ve seen everything we have for now. New garments will show up here as we add them.</p>
          )}
          {likedCount > 0 && (
            <button type="button" className="button button--primary" onClick={onOpenCloset}>
              See your {likedCount} liked in the Closet
            </button>
          )}
        </section>
      )}

      {details && current && !current.product && (
        <FitSheet
          garment={details}
          model={model}
          preference={preference}
          size={current.fit.sizeLabel}
          units={units}
          onClose={() => setDetails(null)}
          onTryOn={(size) => onTryOn(details, size)}
          onEditBody={onEditBody}
          showOdds={showOdds}
        />
      )}
    </main>
  );
}
