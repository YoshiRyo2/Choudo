import { listWords } from '@choudo/core/ui-logic/checkText';
import './SizeTape.css';

interface SizeTapeProps {
  brand: string;
  sizes: readonly string[];
  selected: string;
  /** Where each measurement falls: 0 the tape's start, 1 its end (tapeMarks). */
  marks: { label: string; at: number }[];
  onSelect: (size: string) => void;
}

/** Labels closer than this (a share of the tape) would touch on a phone. */
const LABEL_ROOM = 0.16;

/** A measuring tape of a brand's sizes, marked where you fall on it. */
export function SizeTape({ brand, sizes, selected, marks, onSelect }: SizeTapeProps) {
  const names = marks.map((m) => m.label);
  const verb = names.length > 1 || names[0] === 'hips' ? 'fall' : 'falls';

  // Each label takes the first row with room for it.
  const rows: number[][] = [];
  const labels = marks.map(({ label, at }) => {
    const free = rows.findIndex((taken) => taken.every((other) => Math.abs(other - at) >= LABEL_ROOM));
    const row = free === -1 ? rows.length : free;
    rows[row] = [...(rows[row] ?? []), at];
    return { label, at: `${Number((at * 100).toFixed(2))}%`, row: row + 1 };
  });

  return (
    <div className="size-tape" role="group" aria-label={`Where your ${listWords(names, 'and')} ${verb} on ${brand}’s sizes`}>
      <div className="size-tape__strip">
        {sizes.map((size) => (
          <button key={size} type="button" className="size-tape__size" aria-pressed={size === selected} onClick={() => onSelect(size)}>
            <span>{size}</span>
          </button>
        ))}
        {labels.map(({ label, at }) => (
          <span key={label} className="size-tape__mark" style={{ left: at }} aria-hidden="true" />
        ))}
      </div>
      <div className="size-tape__labels" aria-hidden="true">
        {labels.map(({ label, at, row }) => (
          <span key={label} className="size-tape__label" style={{ gridRow: row, left: at, transform: `translateX(-${at})` }}>
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
