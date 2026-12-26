import { useState, type ReactNode } from 'react';
import type { BodyModel } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import { categoriesIn, type Garment, type GarmentCategory } from '@choudo/core/domain/garments';
import { BODY_CHARTS, earnsCommission, type BrandProduct } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, COMMISSION_LINE, shownPrice, UNLISTED_NOTE } from '@choudo/core/ui-logic/brandText';
import { BrandPhoto } from '../../components/BrandPhoto';
import { GarmentBadge } from '../../components/GarmentBadge';
import { GarmentIcon } from '../../components/GarmentIcon';
import { SegmentedControl } from '../../components/SegmentedControl';
import { ShopLink } from '../../components/ShopLink';
import { sizeLine, verdictLine } from '@choudo/core/ui-logic/fitText';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { shownLikes } from '@choudo/core/ui-logic/state/closet';
import { categoryOf } from '@choudo/core/ui-logic/state/feed';
import { suggestedFit } from '@choudo/core/ui-logic/state/outfit';
import { FoldersButton } from './FolderPicker';

type Filter = 'all' | GarmentCategory;

interface LikedTabProps {
  /** "How tall are you?", while the garments wait for it. */
  askHeight: ReactNode;
  model: BodyModel | null;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  /** Every garment the app may show: likes for any other (a sample on the public site, or gone) are skipped. */
  garments: readonly Garment[];
  /** Brands' own products that may be shown, saved ones that are no longer listed too: liked ones get a small card, without folders (not supported yet). */
  brandProducts: readonly BrandProduct[];
  likedIds: string[];
  onOpen: (item: Garment | BrandProduct) => void;
  onUnlike: (garmentId: string) => void;
  /** How many folders a garment is in. */
  folderCount: (garmentId: string) => number;
  onFolders: (garment: Garment) => void;
  onOpenDiscover: () => void;
}

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'top', label: 'Tops' },
  { value: 'bottom', label: 'Bottoms' },
  { value: 'outer', label: 'Jackets' },
  { value: 'onepiece', label: 'Dresses' },
];

const FILTER_WORD: Record<Filter, string> = { all: 'garments', top: 'tops', bottom: 'bottoms', outer: 'jackets', onepiece: 'dresses' };

/** Everything you've liked, newest first, filterable by tops, bottoms, jackets and dresses. */
export function LikedTab({ askHeight, model, shop, preference, garments, brandProducts, likedIds, onOpen, onUnlike, folderCount, onFolders, onOpenDiscover }: LikedTabProps) {
  const [picked, setFilter] = useState<Filter>('all');
  // Likes for garments the catalogue doesn't show (gone, or a sample on the public site) are skipped; storage keeps them.
  const liked = shownLikes<Garment | BrandProduct>(likedIds, [...garments, ...brandProducts]);
  // A category with no garments at all gets no filter.
  const inCatalogue = new Set([...categoriesIn(garments), ...liked.map(categoryOf)]);
  const filters = FILTERS.filter((f) => f.value === 'all' || inCatalogue.has(f.value));
  const filter = filters.some((f) => f.value === picked) ? picked : 'all';
  const shown = filter === 'all' ? liked : liked.filter((g) => categoryOf(g) === filter);

  if (liked.length === 0) {
    return (
      <section className="empty-state">
        <h2>Nothing liked yet</h2>
        <p>Tap the heart on anything in For you to keep it here.</p>
        <button type="button" className="button button--primary" onClick={onOpenDiscover}>
          Browse For you
        </button>
      </section>
    );
  }

  return (
    <section className="closet__section" aria-label="Liked garments">
      {liked.some((g) => !('chartKey' in g)) && askHeight}
      <SegmentedControl
        label="Show"
        hideLabel
        value={filter}
        options={filters.map((f) => (f.value === 'all' ? { value: f.value, label: `All ${liked.length}` } : f))}
        onChange={setFilter}
      />
      {shown.length === 0 ? (
        <p className="closet__note">No liked {FILTER_WORD[filter]} yet.</p>
      ) : (
        <ul className="tile-grid" data-answer tabIndex={-1}>
          {shown.map((g) => {
            if ('chartKey' in g) return <BrandTile key={g.id} product={g} shop={shop} onOpen={() => onOpen(g)} onUnlike={onUnlike} />;
            return (
              <li key={g.id} className="tile">
                <button type="button" className="tile__main" onClick={() => onOpen(g)}>
                  <GarmentIcon garment={g} />
                  <span className="tile__brand">{g.brand}</span>
                  <span className="tile__name">{g.name}</span>
                  {model && <GarmentSize garment={g} model={model} preference={preference} />}
                  <GarmentBadge garment={g} />
                </button>
                <div className="tile__actions">
                  <FoldersButton count={folderCount(g.id)} onClick={() => onFolders(g)} />
                  <UnlikeButton name={`${g.brand} ${g.name}`} onClick={() => onUnlike(g.id)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** A liked garment's size for you, and how it fits. */
function GarmentSize({ garment, model, preference }: { garment: Garment; model: BodyModel; preference: PreferenceSpec }) {
  const { fit, recommended } = suggestedFit(model, garment, preference);
  const verdict = verdictLine(garmentOdds(model, garment, preference), fit.sizeLabel, garment);
  return (
    <>
      <span className="tile__size num">{sizeLine(fit.sizeLabel, recommended)}</span>
      <span className={`tile__verdict tone-${verdict.tone}`}>{verdict.headline}</span>
    </>
  );
}

/** A liked brand product: its photo, your size by the brand's chart, and where to buy it. */
function BrandTile({ product, shop, onOpen, onUnlike }: { product: BrandProduct; shop: ShopBody; onOpen: () => void; onUnlike: (id: string) => void }) {
  const brand = BODY_CHARTS[product.chartKey].name;
  const answer = brandAnswer(product, shop);
  return (
    <li className="tile">
      <button type="button" className="tile__main" onClick={onOpen}>
        <BrandPhoto product={product} className="tile__photo" sizes="50vw" />
        <span className="tile__brand">{brand}</span>
        <span className="tile__name">{product.title}</span>{' '}
        <span className="tile__size">{answer.headline}</span>
        {answer.notes.map((note) => (
          <span key={note} className="tile__size">
            {note}
          </span>
        ))}
        {product.unlisted && <UnlistedLines price={shownPrice(product)} />}
      </button>
      <div className="tile__actions">
        <ShopLink product={product} className="button button--outline button--small" />
        <UnlikeButton name={`${brand} ${product.title}`} onClick={() => onUnlike(product.id)} />
      </div>
      {earnsCommission(product) && <p className="tile__commission">{COMMISSION_LINE}</p>}
    </li>
  );
}

/** On a saved product that's no longer listed: how old its price is, and that we can't tell what's in stock. */
function UnlistedLines({ price }: { price: string | null }) {
  return (
    <>
      {price && <span className="tile__size num">{price}</span>}
      <span className="tile__size">{UNLISTED_NOTE}</span>
    </>
  );
}

function UnlikeButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" className="tile__unlike" aria-label={`Unlike ${name}`} title="Unlike" onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
      </svg>
    </button>
  );
}
