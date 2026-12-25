import { useEffect, useRef, type ReactNode } from 'react';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import type { ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, brandChartAnswer, brandTrust, soldOutNote, soldOutSizes } from '@choudo/core/ui-logic/brandText';
import { TRUST_WORD } from '@choudo/core/ui-logic/feedCard';
import { brandSizeLine, tapeMarks } from '@choudo/core/ui-logic/itemText';
import { SizeTabs } from './SizeTabs';
import { SizeTape } from './SizeTape';
import './BrandFit.css';

interface BrandFitProps {
  product: Pick<BrandProduct, 'chartKey' | 'handle' | 'kind' | 'sizes' | 'sizesInStock' | 'unlisted'>;
  shop: ShopBody;
  /** Your size, when it's one the piece is made in. */
  yours: string | null;
  /** Your size is pinned to the photo, so it isn't said again. */
  tagged: boolean;
  /** In place of the chart's headline: a shop with two kinds of sizes (`bothSystems`). */
  headline?: string | null;
  size: string;
  onSelect: (size: string) => void;
  showTape: boolean;
  onEditBody: () => void;
  /** Says her own size in Check's words, or the item page's. */
  where: 'check' | 'item';
  /** The question to answer, while a measurement is missing. */
  ask?: ReactNode;
}

/** A brand's piece, size by size: its tabs, how the picked one fits by the brand's chart, how far to trust that, and whose chart it is. */
export function BrandFit({ product, shop, yours, tagged, headline, size, onSelect, showTape, onEditBody, where, ask }: BrandFitProps) {
  const answer = brandAnswer(product, shop);
  // Without a size of yours, why not comes first.
  const first = [...(tagged ? [] : [headline ?? answer.headline]), ...(yours === null ? answer.notes : [])];
  // The sentence already says when one is sold out.
  const notes = size === yours ? answer.notes.filter((n) => n !== soldOutNote(size)) : [];
  const places = brandChartAnswer(product, shop);
  const trust = brandTrust(product, shop);
  const missing = answer.need !== null;
  const answerEl = useRef<HTMLDivElement>(null);
  const wasMissing = useRef(missing);
  useEffect(() => {
    // The question she answered is gone, and the focus with it: on to the answer in its place.
    if (wasMissing.current && !missing && document.activeElement === document.body) answerEl.current!.focus();
    wasMissing.current = missing;
  }, [missing]);
  // Nothing to say size by size until we know enough: just what to add.
  if (places.kind === 'missing' || !trust) return ask ?? <p>{answer.headline}</p>;

  return (
    <>
      {first.length > 0 && (
        <div className="brand-fit__first" ref={answerEl} tabIndex={-1}>
          {first.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      <SizeTabs sizes={product.sizes} selected={size} soldOut={soldOutSizes(product)} onSelect={onSelect} />
      {showTape && (
        <SizeTape
          brand={BODY_CHARTS[product.chartKey].name}
          sizes={product.sizes}
          selected={size}
          marks={tapeMarks(places, product, shop.bodyType)}
          onSelect={onSelect}
        />
      )}
      <div className="brand-fit__answer" aria-live="polite" ref={first.length > 0 ? undefined : answerEl} tabIndex={-1}>
        <p className="brand-fit__sentence">{brandSizeLine(product, shop, size, where)}</p>
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </div>
      <p className="brand-fit__trust">
        <strong className={`tone-${TRUST_WORD[trust.level].tone}`}>{trust.lead}</strong>
        {trust.rest}
        {trust.action && (
          <>
            {' '}
            <button type="button" className="link-button" onClick={onEditBody}>
              {trust.action}
            </button>
          </>
        )}
      </p>
      <p className="brand-fit__basis">{trust.basis}</p>
    </>
  );
}
