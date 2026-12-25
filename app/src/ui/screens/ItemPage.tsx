import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BodyModel } from '@choudo/core/domain/body';
import { fitAllSizes, measurementHint, type PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { BODY_CHARTS, earnsCommission, type BrandProduct } from '@choudo/core/domain/links';
import { modelNeeds, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, brandChartAnswer, COMMISSION_LINE, shownPrice, UNLISTED_NOTE } from '@choudo/core/ui-logic/brandText';
import { yourSize } from '@choudo/core/ui-logic/fitText';
import { ALSO_FITS_YOU, forYouLine, MEASUREMENTS_STAY, photoCredit, shopButtonSize } from '@choudo/core/ui-logic/itemText';
import { alsoFits, similarForLess } from '@choudo/core/ui-logic/state/feed';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { defaultSize } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import { AskHeight } from '../components/AskHeight';
import { AskMissing } from '../components/AskMissing';
import { BrandFit } from '../components/BrandFit';
import { BrandPhoto } from '../components/BrandPhoto';
import { FitFeedback } from '../components/FitFeedback';
import { FitReadout } from '../components/FitReadout';
import { OddsNote, tryInFittingRoom } from '../components/FitSheet';
import { ForLess } from '../components/ForLess';
import { GarmentIcon } from '../components/GarmentIcon';
import { SizeTag } from '../components/HangTag';
import { ShopLink } from '../components/ShopLink';
import { SizeTabs } from '../components/SizeTabs';
import { refocus } from '../focus';
import './ItemPage.css';

interface ItemPageProps {
  item: Garment | BrandProduct;
  /** What a garment is fitted to; null until there's a height, which its page asks for. */
  model: BodyModel | null;
  record: BodyRecord;
  /** She answered what the piece needs. */
  onRecordChange: (record: BodyRecord) => void;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  units: UnitSystem;
  /** The brand products "Similar for less" and "Also fits you" pick from. */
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
function BrandItem({ product, record, onRecordChange, units, shop, candidates, saved, onToggleSave, onBack, onOpen, onEditBody, showTape }: ItemProps & { product: BrandProduct }) {
  const { size: suggested, need } = brandAnswer(product, shop);
  // Your size, when it's one the piece is made in.
  const yours = product.sizes.includes(suggested) ? suggested : null;
  const places = brandChartAnswer(product, shop);
  const [picked, setPicked] = useState<string | null>(null);
  // Too big for every size: the largest is the closest.
  const size = picked ?? yours ?? (places.kind === 'too-big' ? places.largest : (product.sizesInStock[0] ?? product.sizes[0]!));
  const { name: brand, brand: from } = BODY_CHARTS[product.chartKey];
  const cheaper = similarForLess(product, candidates, shop);
  const others = alsoFits(product, candidates.filter((p) => !cheaper.includes(p)), shop);

  return (
    <ItemFrame
      brand={brand}
      name={product.title}
      price={shownPrice(product)}
      photo={
        <>
          <BrandPhoto product={product} className="item-page__img" sizes="(min-width: 768px) 50vw, 100vw" />
          <span className="item-page__credit">{photoCredit(brand)}</span>
          {yours !== null && <SizeTag size={size} yours={yours} />}
        </>
      }
      saved={saved}
      onToggleSave={() => onToggleSave(need ? '' : size)}
      onBack={onBack}
    >
      <AskMissing kind={product.kind} need={need} from={from} record={record} units={units} onChange={onRecordChange}>
        <BrandFit product={product} shop={shop} yours={yours} tagged={yours !== null} size={size} onSelect={setPicked} showTape={showTape} onEditBody={onEditBody} where="item" />
      </AskMissing>
      <div className="item-page__shop">
        <ShopLink product={product} className="button button--primary" size={yours === null ? undefined : shopButtonSize(size, product.sizesInStock)} />
        {product.unlisted && <p>{UNLISTED_NOTE}</p>}
        <p>{MEASUREMENTS_STAY}</p>
        {earnsCommission(product) && <p>{COMMISSION_LINE}</p>}
        <FitFeedback productId={product.id} />
      </div>
      <ForLess from={product} items={cheaper} shop={shop} onOpenItem={onOpen} />
      {others.length > 0 && (
        <section className="item-page__also" aria-labelledby="also-fits">
          <h2 id="also-fits">{ALSO_FITS_YOU}</h2>
          <ul>
            {others.map((other) => (
              <li key={other.id}>
                <button type="button" onClick={() => onOpen(other)}>
                  <BrandPhoto product={other} className="item-page__also-img" sizes="(min-width: 768px) 17vw, 33vw" />
                  <span className="item-page__also-brand">{BODY_CHARTS[other.chartKey].name}</span> <span>{forYouLine(brandAnswer(other, shop).size)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </ItemFrame>
  );
}

/** A catalogue garment, sized by the fit engine once there's a height. */
function GarmentItem({ garment, model, record, onRecordChange, preference, units, saved, onToggleSave, onBack, onTryOn, onEditBody, showOdds }: ItemProps & { garment: Garment }) {
  const [picked, setPicked] = useState<string | null>(null);
  const size = model && (picked ?? defaultSize(model, garment, preference));
  const yours = model && yourSize(garmentOdds(model, garment, preference));

  return (
    <ItemFrame
      brand={garment.brand}
      name={garment.name}
      price={null}
      photo={
        <>
          <GarmentIcon garment={garment} />
          {size && yours && <SizeTag size={size} yours={yours} />}
        </>
      }
      saved={saved}
      onToggleSave={() => onToggleSave(size ?? '')}
      onBack={onBack}
    >
      <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} />
      {model && size && (
        <GarmentSizes
          garment={garment}
          model={model}
          preference={preference}
          units={units}
          size={size}
          onSelect={setPicked}
          onTryOn={onTryOn}
          onEditBody={onEditBody}
          showOdds={showOdds}
        />
      )}
    </ItemFrame>
  );
}

type GarmentSizesProps = Pick<ItemProps, 'preference' | 'units' | 'onTryOn' | 'onEditBody' | 'showOdds'> & {
  garment: Garment;
  model: BodyModel;
  size: string;
  onSelect: (size: string) => void;
};

/** A garment's sizes, the whole fit of the picked one, and the way to try it on. */
function GarmentSizes({ garment, model, preference, units, size, onSelect, onTryOn, onEditBody, showOdds }: GarmentSizesProps) {
  const fits = useMemo(() => fitAllSizes(model, garment), [model, garment]);
  const odds = useMemo(() => garmentOdds(model, garment, preference), [model, garment, preference]);
  const hint = useMemo(() => measurementHint(model, garment, preference, { current: odds.recommended }), [model, garment, preference, odds]);

  return (
    <>
      <SizeTabs sizes={fits.map((f) => f.sizeLabel)} selected={size} soldOut={[]} onSelect={onSelect} />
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
    </>
  );
}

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
