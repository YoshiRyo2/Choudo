import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BodyModel } from '@choudo/core/domain/body';
import { fitAllSizes, measurementHint, type PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer, brandChartAnswer, brandTrust, priceText, soldOutNote } from '@choudo/core/ui-logic/brandText';
import { TRUST_WORD } from '@choudo/core/ui-logic/feedCard';
import { brandSizeLine, shopSize, tapeMarks } from '@choudo/core/ui-logic/itemText';
import { alsoFits } from '@choudo/core/ui-logic/state/feed';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { suggestedFit } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import { BrandPhoto } from '../components/BrandPhoto';
import { FitReadout } from '../components/FitReadout';
import { OddsNote, tryInFittingRoom } from '../components/FitSheet';
import { GarmentIcon } from '../components/GarmentIcon';
import { HangTag } from '../components/HangTag';
import { ShopLink } from '../components/ShopLink';
import { SizeTabs } from '../components/SizeTabs';
import { SizeTape } from '../components/SizeTape';
import { refocus } from '../focus';
import './ItemPage.css';

interface ItemPageProps {
  item: Garment | BrandProduct;
  model: BodyModel;
  preference: PreferenceSpec;
  units: UnitSystem;
  /** The brand products "Also fits you" picks from. */
  candidates: readonly BrandProduct[];
  saved: boolean;
  onToggleSave: (size: string) => void;
  onBack: () => void;
  onOpen: (item: BrandProduct) => void;
  onTryOn: (garment: Garment, size: string) => void;
  onEditBody: () => void;
  /** Test mode: each zone's chances. */
  showOdds: boolean;
  /** Test mode: the measuring tape, until users have tried it. */
  showTape: boolean;
}

/** One piece: its photo, its sizes, and how the picked one fits you. Give it a `key` per item. */
export function ItemPage({ item, ...props }: ItemPageProps) {
  useEffect(() => track('item-opened'), []);
  return 'chartKey' in item ? <BrandItem product={item} {...props} /> : <GarmentItem garment={item} {...props} />;
}

type ItemProps = Omit<ItemPageProps, 'item'>;

/** A brand's own product, sized by the brand's body chart. */
function BrandItem({ product, model, candidates, saved, onToggleSave, onBack, onOpen, onEditBody, showTape }: ItemProps & { product: BrandProduct }) {
  const answer = brandAnswer(product, model);
  // Your size, when it's one the piece is made in.
  const yours = product.sizes.includes(answer.size) ? answer.size : null;
  const [size, setSize] = useState(yours ?? product.sizesInStock[0] ?? product.sizes[0]!);
  const brand = BODY_CHARTS[product.chartKey].name;
  const others = alsoFits(product, candidates, model);

  // Without a size of yours, why not goes with every size. The sentence already says when one is sold out.
  const notes = yours === null ? [answer.headline, ...answer.notes] : size === yours ? answer.notes.filter((n) => n !== soldOutNote(size)) : [];
  const trust = brandTrust(product, model);
  const [trustLead, trustWhy] = trust.line.split(/(?=:)/);

  return (
    <ItemFrame
      brand={brand}
      name={product.title}
      price={priceText(product.price)}
      photo={
        <>
          <BrandPhoto product={product} className="item-page__img" sizes="(min-width: 768px) 50vw, 100vw" />
          <span className="item-page__credit">Photo: {brand}, shown unchanged</span>
          {yours !== null && <SizeTag size={size} yours={yours} />}
        </>
      }
      saved={saved}
      onToggleSave={() => onToggleSave(size)}
      onBack={onBack}
    >
      <SizeTabs sizes={product.sizes} selected={size} soldOut={product.sizes.filter((s) => !product.sizesInStock.includes(s))} onSelect={setSize} />
      {showTape && (
        <SizeTape
          brand={brand}
          sizes={product.sizes}
          selected={size}
          marks={tapeMarks(brandChartAnswer(product, model), product, model.measurements.bodyType)}
          onSelect={setSize}
        />
      )}
      <div className="item-page__answer" aria-live="polite">
        <p className="item-page__sentence">{brandSizeLine(product, model, size)}</p>
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </div>
      <p className="item-page__trust">
        <strong className={`tone-${TRUST_WORD[trust.level].tone}`}>{trustLead}</strong>
        {trustWhy}
        {trust.action && (
          <>
            {' '}
            <button type="button" className="link-button" onClick={onEditBody}>
              {trust.action}
            </button>
          </>
        )}
      </p>
      <div className="item-page__shop">
        <ShopLink product={product} className="button button--primary" size={yours === null ? undefined : shopSize(size, product.sizesInStock)} />
        <p>Your measurements never leave your phone.</p>
      </div>
      {others.length > 0 && (
        <section className="item-page__also" aria-labelledby="also-fits">
          <h2 id="also-fits">Also fits you</h2>
          <ul>
            {others.map((other) => (
              <li key={other.id}>
                <button type="button" onClick={() => onOpen(other)}>
                  <BrandPhoto product={other} className="item-page__also-img" sizes="(min-width: 768px) 17vw, 33vw" />
                  <span className="item-page__also-brand">{BODY_CHARTS[other.chartKey].name}</span> <span>{brandAnswer(other, model).size} for you</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </ItemFrame>
  );
}

/** A catalogue garment, sized by the fit engine. */
function GarmentItem({ garment, model, preference, units, saved, onToggleSave, onBack, onTryOn, onEditBody, showOdds }: ItemProps & { garment: Garment }) {
  const suggested = useMemo(() => suggestedFit(model, garment, preference), [model, garment, preference]);
  const [size, setSize] = useState(suggested.fit.sizeLabel);
  const fits = useMemo(() => fitAllSizes(model, garment), [model, garment]);
  const odds = useMemo(() => garmentOdds(model, garment, preference), [model, garment, preference]);
  const hint = useMemo(() => measurementHint(model, garment, preference, { current: odds.recommended }), [model, garment, preference, odds]);

  return (
    <ItemFrame
      brand={garment.brand}
      name={garment.name}
      price={null}
      photo={
        <>
          <GarmentIcon garment={garment} />
          {suggested.recommended && <SizeTag size={size} yours={suggested.fit.sizeLabel} />}
        </>
      }
      saved={saved}
      onToggleSave={() => onToggleSave(size)}
      onBack={onBack}
    >
      <SizeTabs sizes={fits.map((f) => f.sizeLabel)} selected={size} soldOut={[]} onSelect={setSize} />
      <FitReadout
        garment={garment}
        fit={fits.find((f) => f.sizeLabel === size)!}
        units={units}
        odds={odds}
        preference={preference}
        hint={hint}
        showOdds={showOdds}
        bustFromBra={model.bra?.setsBust === true}
        onEditBody={onEditBody}
      />
      {showOdds && <OddsNote odds={odds} />}
      <div className="item-page__try">
        <button type="button" className="button button--primary" onClick={() => onTryOn(garment, size)}>
          {tryInFittingRoom(size)}
        </button>
      </div>
    </ItemFrame>
  );
}

const SizeTag = ({ size, yours }: { size: string; yours: string }) => <HangTag size={size} note={size === yours ? 'your size' : 'trying on'} />;

interface ItemFrameProps {
  brand: string;
  name: string;
  price: string | null;
  photo: ReactNode;
  saved: boolean;
  onToggleSave: () => void;
  onBack: () => void;
  children: ReactNode;
}

/** What every item page shares: the photo with Back and Save on it, then the piece's name over its sizes. */
function ItemFrame({ brand, name, price, photo, saved, onToggleSave, onBack, children }: ItemFrameProps) {
  const title = useRef<HTMLHeadingElement>(null);
  // The tapped card is gone: start from the name (no ring, it isn't a control).
  useEffect(() => refocus(title.current!, true), []);
  return (
    <main className="item-page">
      <div className="item-page__photo">
        <button type="button" className="item-page__icon item-page__back" aria-label="Back" data-tip="Back" onClick={onBack}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        {photo}
        <button
          type="button"
          className="item-page__icon item-page__save"
          aria-pressed={saved}
          aria-label={`Save ${brand} ${name}`}
          data-tip={saved ? 'Remove' : 'Save'}
          onClick={onToggleSave}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
          </svg>
        </button>
      </div>
      <div className="item-page__details">
        <header>
          <p className="item-page__brand">
            <span>{brand}</span> {price && <span className="num">{price}</span>}
          </p>
          <h1 ref={title} tabIndex={-1}>
            {name}
          </h1>
        </header>
        {children}
      </div>
    </main>
  );
}
