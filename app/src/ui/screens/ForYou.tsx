import { useMemo, useState } from 'react';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import { catalogueFor, type CatalogueScope, type Garment, type GarmentCategory } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer } from '@choudo/core/ui-logic/brandText';
import { catalogueToggle, endOfMatchingFeedText } from '@choudo/core/ui-logic/catalogueText';
import { brandFeedCard, garmentFeedCard, sizedForText } from '@choudo/core/ui-logic/feedCard';
import { shownLikes } from '@choudo/core/ui-logic/state/closet';
import { brandProductsFor, buildFeed, categoryOf, mixFeed, outOfSizeLast } from '@choudo/core/ui-logic/state/feed';
import { suggestedFit } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import { BrandSheet } from '../components/BrandSheet';
import { FeedCard } from '../components/FeedCard';
import { FitSheet } from '../components/FitSheet';
import { SegmentedControl } from '../components/SegmentedControl';
import { Wordmark } from '../components/Wordmark';
import type { Closet } from '../state/useCloset';
import './ForYou.css';

interface ForYouProps {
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
  onOpenCheck: () => void;
  onOpenCloset: () => void;
}

type Filter = 'all' | GarmentCategory;
const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'top', label: 'Tops' },
  { value: 'onepiece', label: 'Dresses' },
  { value: 'bottom', label: 'Bottoms' },
  { value: 'outer', label: 'Jackets' },
];

/** Cards shown at first, and added by each "Show more". */
const PAGE = 24;

/** A grid of clothes, each with your size pinned to its photo. */
export function ForYou({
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
  onOpenCheck,
  onOpenCloset,
}: ForYouProps) {
  const model = useMemo(() => estimateBody(body), [body]);
  // The feed is fixed when the screen opens, so saving something doesn't reshuffle it.
  const [feed] = useState(() => {
    const brands = brandProductsFor(brandProducts, body.bodyType, catalogue);
    const mixed = buildFeed<Garment | BrandProduct>(mixFeed(catalogueFor(garments, body.bodyType, catalogue), brands), closet.swipes);
    return outOfSizeLast<Garment, BrandProduct>(mixed, (product) => brandAnswer(product, model).size);
  });
  const [filter, setFilter] = useState<Filter>('all');
  const [count, setCount] = useState(PAGE);
  const [open, setOpen] = useState<Garment | BrandProduct | null>(null);

  const filters = FILTERS.filter((f) => f.value === 'all' || feed.some((item) => categoryOf(item) === f.value));
  const matching = filter === 'all' ? feed : feed.filter((item) => categoryOf(item) === filter);
  const shown = matching.slice(0, count);
  const likedCount = shownLikes(closet.liked, [...garments, ...brandProducts]).length;
  const scope = catalogueToggle(body.bodyType, catalogue);

  function toggleSaved(id: string, size: string) {
    if (closet.liked.includes(id)) {
      closet.unlike(id);
      return;
    }
    closet.swipe(id, size, true);
    track('garment-saved');
  }

  return (
    <main className="for-you">
      <h1 className="visually-hidden">For you</h1>
      <header className="for-you__head">
        <div className="for-you__bar">
          <Wordmark />
          <button type="button" className="for-you__body" onClick={onEditBody}>
            {sizedForText(body, units)}
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M4 20h4L19 9l-4-4L4 16z" />
            </svg>
          </button>
        </div>
        <button type="button" className="for-you__link" onClick={onOpenCheck}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
          </svg>
          Paste a link you found on TikTok or IG
        </button>
        <SegmentedControl
          label="Filter"
          hideLabel
          value={filter}
          options={filters}
          onChange={(next) => {
            setFilter(next);
            setCount(PAGE);
          }}
        />
        <button type="button" className="for-you__scope" aria-label={scope.accessibleName} onClick={() => onCatalogueChange(scope.next)}>
          Show: <span>{scope.label}</span>
        </button>
      </header>

      <ul className="for-you__grid" aria-label="Clothes">
        {shown.map((item) => {
          const card = 'chartKey' in item ? brandFeedCard(item, model) : garmentFeedCard(item, model, preference);
          const size = 'chartKey' in item ? brandAnswer(item, model).size : suggestedFit(model, item, preference).fit.sizeLabel;
          return (
            <FeedCard
              key={item.id}
              item={item}
              card={card}
              saved={closet.liked.includes(item.id)}
              onOpen={() => setOpen(item)}
              onSave={() => toggleSaved(item.id, size)}
            />
          );
        })}
      </ul>

      {shown.length < matching.length ? (
        <button type="button" className="button button--ink-outline for-you__more" onClick={() => setCount(count + PAGE)}>
          Show more
        </button>
      ) : (
        filter === 'all' && (
          <section className="empty-state">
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
        )
      )}

      {open && 'chartKey' in open && <BrandSheet product={open} model={model} onClose={() => setOpen(null)} />}
      {open && !('chartKey' in open) && (
        <FitSheet
          garment={open}
          model={model}
          preference={preference}
          size={suggestedFit(model, open, preference).fit.sizeLabel}
          units={units}
          onClose={() => setOpen(null)}
          onTryOn={(size) => onTryOn(open, size)}
          onEditBody={onEditBody}
          showOdds={showOdds}
        />
      )}
    </main>
  );
}
