import './HangTag.css';

/** The peach size label pinned to a product photo. */
export function HangTag({ size }: { size: string }) {
  return (
    <span className="hang-tag">
      <span className="hang-tag__size">{size}</span> <span className="hang-tag__for">for you</span>
    </span>
  );
}
