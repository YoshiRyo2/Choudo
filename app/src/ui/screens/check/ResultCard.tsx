import { useState } from 'react';
import type { BodyModel } from '@choudo/core/domain/body';
import { fitAllSizes, type PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { modelNeeds, type BodyRecord } from '@choudo/core/domain/sizes';
import { brandText, CHECK_TEXT, colourLabel, garmentShopText, productBrand } from '@choudo/core/ui-logic/checkText';
import { yourSize } from '@choudo/core/ui-logic/fitText';
import type { ReadyFetched } from '@choudo/core/ui-logic/state/fetched';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { middleSize } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { productPhoto } from '../../../links/fetchUniqlo';
import { AskHeight } from '../../components/AskHeight';
import { FitAnswer } from '../../components/FitAnswer';
import { FollowUpLink } from '../../components/FollowUpLink';
import { GarmentIcon } from '../../components/GarmentIcon';
import { SizeTag } from '../../components/HangTag';
import { SizeTabs } from '../../components/SizeTabs';

export interface ResultCardProps {
  fetched: ReadyFetched;
  /** Null until there's a height, which is asked for where the sizes go. */
  model: BodyModel | null;
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  preference: PreferenceSpec;
  units: UnitSystem;
  hasFitReference: boolean;
  onTryOn: (garment: Garment, size: string) => void;
  onEditBody: () => void;
  /** Another of the product's colours: stored with the entry, so the photo and "Try it on" use it. */
  onColor: (colorCode: string) => void;
}

/**
 * One checked product: the brand's photo with your size pinned to it, its sizes, how the picked one fits
 * (the fit engine's answer), its colours, and where to buy it or try it on. Give it a `key` per garment
 * so a new product starts on its own suggested size.
 */
export function ResultCard({ fetched, model, record, onRecordChange, preference, units, hasFitReference, onTryOn, onEditBody, onColor }: ResultCardProps) {
  const { garment, product } = fetched;
  const [picked, setPicked] = useState<string | null>(null);
  const odds = model && garmentOdds(model, garment, preference);
  const size = picked ?? odds?.recommended ?? middleSize(garment);
  const yours = odds && yourSize(odds);
  const colorName = product.colorName ? colourLabel(product.colorName) : null;
  const credit = brandText(productBrand(garment)).photoCredit;

  return (
    <section className="check-result" aria-labelledby="check-result-name" data-testid="check-result">
      <div className="check-result__hero is-garment">
        <ProductPhoto key={product.imageUrl} garment={garment} url={product.imageUrl} name={garment.name} credit={credit} />
        {yours !== null && <SizeTag size={size} yours={yours} />}
      </div>

      <header>
        <p className="check-result__brand">{garment.brand}</p>
        <h2 id="check-result-name">{garment.name}</h2>
        <p className="check-result__meta">{[product.priceText, colorName, product.cutText].filter(Boolean).join(' · ')}</p>
      </header>

      <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} />
      {model && odds && (
        <>
          <SizeTabs sizes={garment.sizes.map((s) => s.label)} selected={size} soldOut={[]} onSelect={setPicked} />
          <FitAnswer
            garment={garment}
            size={size}
            odds={odds}
            fits={fitAllSizes(model, garment)}
            units={units}
            hasFitReference={hasFitReference}
            bustFromBra={model.bra?.setsBust === true}
            onEditBody={onEditBody}
          />
        </>
      )}

      {product.colors && product.colors.length > 1 && (
        <div className="check-result__colours">
          <p className="check-result__meta" id="check-colour-label">
            {colorName ? `${CHECK_TEXT.colour}: ${colorName}` : CHECK_TEXT.colour}
          </p>
          <div className="check-result__swatches" role="group" aria-labelledby="check-colour-label">
            {product.colors.map((c) => (
              <button
                key={c.code}
                type="button"
                className="check-result__swatch"
                aria-label={colourLabel(c.name)}
                aria-pressed={c.code === product.colorCode}
                data-testid={`colour-${c.code}`}
                onClick={() => onColor(c.code)}
              >
                <span style={{ background: c.hex }} />
              </button>
            ))}
          </div>
        </div>
      )}

      {product.otherSleeve && (
        <p className="check-result__meta" data-testid="other-sleeve">
          {CHECK_TEXT.otherSleeve}
        </p>
      )}

      <div className="check-result__actions">
        <a className="button button--primary" href={product.productUrl} target="_blank" rel="noopener noreferrer">
          {garmentShopText(garment.brand, yours === null ? undefined : size)}
        </a>
        {model && (
          <button type="button" className="button button--ink-outline" onClick={() => onTryOn(garment, size)}>
            {CHECK_TEXT.tryOn}
          </button>
        )}
        <FollowUpLink productUrl={product.productUrl} suggestedSize={odds?.recommended ?? null} />
      </div>
    </section>
  );
}

/** The brand's photo, only from Uniqlo's or Zara's image host, credited; the flat drawing without one or on an error. */
function ProductPhoto({ garment, url, name, credit }: { garment: Garment; url: string | null; name: string; credit: string }) {
  const [failed, setFailed] = useState(false);
  const src = productPhoto(url);
  if (!src || failed) return <GarmentIcon garment={garment} />;
  return (
    <>
      <img
        className="check-result__img"
        data-testid="check-photo"
        src={src}
        alt={`${name}, ${credit}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
      <span className="check-result__credit">{credit}</span>
    </>
  );
}
