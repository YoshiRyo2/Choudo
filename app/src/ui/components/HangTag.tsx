import './HangTag.css';

/** The peach size label pinned to a product photo (and, with a "?", to the first-run screen). */
export function HangTag({ size, note = 'for you' }: { size: string; note?: string }) {
  return (
    <span className="hang-tag">
      <span className="hang-tag__size">{size}</span> <span className="hang-tag__for">{note}</span>
    </span>
  );
}
