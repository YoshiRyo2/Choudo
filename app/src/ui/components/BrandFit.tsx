import type { BodyModel } from '@choudo/core/domain/body';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import { brandAnswer, brandChartAnswer, brandTrust, soldOutNote } from '@choudo/core/ui-logic/brandText';
import { TRUST_WORD } from '@choudo/core/ui-logic/feedCard';
import { brandSizeLine, tapeMarks } from '@choudo/core/ui-logic/itemText';
import { SizeTabs } from './SizeTabs';
import { SizeTape } from './SizeTape';
import './BrandFit.css';

interface BrandFitProps {
  product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes' | 'sizesInStock'>;
  model: BodyModel;
  /** Your size, when it's one the piece is made in. */
  yours: string | null;
  /** Your size is pinned to the photo, so it isn't said again. */
  tagged: boolean;
  size: string;
  onSelect: (size: string) => void;
  showTape: boolean;
  onEditBody: () => void;
}

/** A brand's piece, size by size: its tabs, how the picked one fits by the brand's chart, and how far to trust that. */
export function BrandFit({ product, model, yours, tagged, size, onSelect, showTape, onEditBody }: BrandFitProps) {
  const answer = brandAnswer(product, model);
  // Without a size of yours, why not comes first.
  const first = [...(tagged ? [] : [answer.headline]), ...(yours === null ? answer.notes : [])];
  // The sentence already says when one is sold out.
  const notes = size === yours ? answer.notes.filter((n) => n !== soldOutNote(size)) : [];
  const trust = brandTrust(product, model);
  const [trustLead, trustWhy] = trust.line.split(/(?=:)/);

  return (
    <>
      {first.length > 0 && (
        <div className="brand-fit__first">
          {first.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      <SizeTabs sizes={product.sizes} selected={size} soldOut={product.sizes.filter((s) => !product.sizesInStock.includes(s))} onSelect={onSelect} />
      {showTape && (
        <SizeTape
          brand={BODY_CHARTS[product.chartKey].name}
          sizes={product.sizes}
          selected={size}
          marks={tapeMarks(brandChartAnswer(product, model), product, model.measurements.bodyType)}
          onSelect={onSelect}
        />
      )}
      <div className="brand-fit__answer" aria-live="polite">
        <p className="brand-fit__sentence">{brandSizeLine(product, model, size)}</p>
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </div>
      <p className="brand-fit__trust">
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
    </>
  );
}
