import { useEffect, useRef, type MouseEvent } from 'react';
import type { PieceKind } from '@choudo/core/domain/links';
import type { WornFit } from '@choudo/core/domain/sizes';
import type { ShopRowText } from '@choudo/core/ui-logic/screens/yourSize';
import { clickedByPointer, refocus } from '../../focus';

const FITS: readonly { fit: WornFit; label: string }[] = [
  { fit: 'right', label: 'Just right' },
  { fit: 'tight', label: 'A bit tight' },
  { fit: 'loose', label: 'A bit loose' },
];

/** Whole rows of sizes, each at least 44 px wide on a phone. */
export const columns = (sizes: number): number => (sizes <= 5 ? 5 : sizes <= 8 ? 4 : 6);

interface ShopRowProps {
  row: ShopRowText;
  /** The kind on show: a change of it fills every row in again. */
  kind: PieceKind;
  onToggle: () => void;
  /** A size was tapped; `picked` when it was already hers, which takes it back. */
  onSize: (size: string, picked: boolean) => void;
  onFit: (fit: WornFit) => void;
}

/** One shop: its name with her size there, opening to the sizes it sells. */
export function ShopRow({ row, kind, onToggle, onSize, onFit }: ShopRowProps) {
  const section = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  // A shop low on a short phone scrolls up just enough to show its sizes.
  useEffect(() => {
    if (row.open) section.current!.scrollIntoView({ block: 'nearest' });
  }, [row.open]);
  /** The row closes under what was tapped, so focus goes to the row. */
  const back = (e: MouseEvent) => refocus(toggle.current!, clickedByPointer(e));

  return (
    <section ref={section} className={`shop-row${row.dim ? ' is-dim' : ''}`}>
      <button ref={toggle} type="button" className="shop-row__toggle" aria-expanded={row.open} aria-label={row.says} onClick={onToggle}>
        <span>
          <span className="shop-row__name">{row.name}</span>
          {row.measures && (
            <span className="shop-row__measures">
              {row.measures}
              {row.fitLine && (
                <>
                  , <span className="shop-row__fit">{row.fitLine}</span>
                </>
              )}
            </span>
          )}
        </span>
        {row.size && (
          <span key={`${kind} ${row.size}`} className={`${row.tag ? 'shop-row__tag' : 'shop-row__size'} your-size__fill`}>
            {row.size}
          </span>
        )}
        {row.stops && (
          <span key={kind} className="shop-row__aside your-size__fill">
            {row.stops}
          </span>
        )}
        {row.question && <span className="shop-row__aside">{row.question}</span>}
      </button>
      {row.open && (
        <div className="shop-row__panel your-size__fill">
          <div
            role="group"
            aria-label={row.question!}
            className="shop-row__sizes"
            style={{ gridTemplateColumns: `repeat(${columns(row.sizes.length)}, minmax(0, 1fr))` }}
          >
            {row.sizes.map(({ size, label, picked }) => (
              <button
                key={size}
                type="button"
                aria-pressed={picked}
                onClick={(e) => {
                  onSize(size, picked);
                  if (!picked) back(e);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {row.fit && (
            <div role="group" aria-label="How does it fit?" className="shop-row__fits">
              {FITS.map(({ fit, label }) => (
                <button
                  key={fit}
                  type="button"
                  className="your-size__choice"
                  aria-pressed={fit === row.fit}
                  onClick={(e) => {
                    onFit(fit);
                    back(e);
                  }}
                >
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
