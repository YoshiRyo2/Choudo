import { useState } from 'react';
import type { BodyModel } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import { catalogueFor, type CatalogueScope, type Garment, type GarmentCategory } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { modelNeeds, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, sizeToFind } from '@choudo/core/ui-logic/brandText';
import { catalogueToggle, endOfMatchingFeedText } from '@choudo/core/ui-logic/catalogueText';
import { brandFeedCard, garmentFeedCard, sizedFromText } from '@choudo/core/ui-logic/feedCard';
import { shownLikes } from '@choudo/core/ui-logic/state/closet';
import { brandProductsFor, buildFeed, categoryOf, mixFeed, outOfSizeLast } from '@choudo/core/ui-logic/state/feed';
import { suggestedFit } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { AskHeight } from '../components/AskHeight';
import { FeedCard } from '../components/FeedCard';
import { SegmentedControl } from '../components/SegmentedControl';
import { Wordmark } from '../components/Wordmark';
import type { Closet } from '../state/useCloset';
import './ForYou.css';

interface ForYouProps {
  /** Show garments for the user's body type (plus unisex), or all of them. The feed is built once per scope. */
  catalogue: CatalogueScope;
  onCatalogueChange: (scope: CatalogueScope) => void;
  /** What the garments are fitted to; null until there's a height, which is asked for over them. */
  model: BodyModel | null;
  /** Everything she gave, for the line that says what the sizes rest on. */
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  units: UnitSystem;
  /** Every garment the app may show (`publicGarments`: no samples on the public site). */
  garments: readonly Garment[];
  /** Brands' own products (empty where they aren't shown): mixed into the feed, sized by the brand's body chart. */
  brandProducts: readonly BrandProduct[];
  /** Those, plus saved ones that are no longer listed: only counted, as Saved shows them. */
  savedProducts: readonly BrandProduct[];
  closet: Closet;
  onOpenItem: (item: Garment | BrandProduct) => void;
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
  model,
  record,
  onRecordChange,
  shop,
  preference,
  units,
  garments,
  brandProducts,
  savedProducts,
  closet,
  onOpenItem,
  onEditBody,
  onOpenCheck,
  onOpenCloset,
}: ForYouProps) {
  // The feed is fixed when the screen opens, so saving something doesn't reshuffle it.
  const [swipes] = useState(closet.swipes);
  const newFeed = () => {
    const brands = brandProductsFor(brandProducts, record.bodyType, catalogue);
    const mixed = buildFeed<Garment | BrandProduct>(mixFeed(catalogueFor(garments, record.bodyType, catalogue), brands), swipes);
    return outOfSizeLast<Garment, BrandProduct>(mixed, (product) => sizeToFind(product, shop));
  };
  const [feed, setFeed] = useState(newFeed);
  // Her height, told here, may change what she can buy in her size.
  const fitted = model !== null;
  const [wasFitted, setWasFitted] = useState(fitted);
  if (fitted !== wasFitted) {
    setWasFitted(fitted);
    if (fitted) setFeed(newFeed());
  }
  const [filter, setFilter] = useState<Filter>('all');
  const [count, setCount] = useState(PAGE);

  const filters = FILTERS.filter((f) => f.value === 'all' || feed.some((item) => categoryOf(item) === f.value));
  const matching = filter === 'all' ? feed : feed.filter((item) => categoryOf(item) === filter);
  const shown = matching.slice(0, count);
  const likedCount = shownLikes(closet.liked, [...garments, ...savedProducts]).length;
  /** The size kept with a saved piece: '' while we can't size it. */
  const sizeOf = (item: Garment | BrandProduct) => {
    if ('chartKey' in item) return brandAnswer(item, shop).size;
    return model ? suggestedFit(model, item, preference).fit.sizeLabel : '';
  };
  const scope = catalogueToggle(record.bodyType, catalogue);

  return (
    <main className="for-you">
      <h1 className="visually-hidden">For you</h1>
      <header className="for-you__head">
        <div className="for-you__bar">
          <Wordmark />
          <button type="button" className="for-you__body" onClick={onEditBody}>
            {sizedFromText(shop, record, units)}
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

      {feed.some((item) => !('chartKey' in item)) && (
        <div className="for-you__ask">
          <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} />
        </div>
      )}

      <ul className="for-you__grid" aria-label="Clothes" data-answer tabIndex={-1}>
        {shown.map((item) => {
          const card = 'chartKey' in item ? brandFeedCard(item, shop) : garmentFeedCard(item, model, preference);
          return (
            <FeedCard
              key={item.id}
              item={item}
              card={card}
              saved={closet.liked.includes(item.id)}
              onOpen={() => onOpenItem(item)}
              onSave={() => closet.toggle(item.id, sizeOf(item))}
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
                <p>{endOfMatchingFeedText(record.bodyType)}</p>
                <button type="button" className="button button--outline" onClick={() => onCatalogueChange('all')}>
                  Show all garments
                </button>
              </>
            ) : (
              <p>You’ve seen everything we have for now. New garments will show up here as we add them.</p>
            )}
            {likedCount > 0 && (
              <button type="button" className="button button--primary" onClick={onOpenCloset}>
                See your {likedCount} saved
              </button>
            )}
          </section>
        )
      )}
    </main>
  );
}
