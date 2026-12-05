import { sizeTagNote } from '@choudo/core/ui-logic/itemText';
import './HangTag.css';

/** The peach size label pinned to a product photo (and, with a "?", to the first-run screen). */
export function HangTag({ size, note = 'for you' }: { size: string; note?: string }) {
  return (
    <span className="hang-tag">
      <span className="hang-tag__size">{size}</span> <span className="hang-tag__for">{note}</span>
    </span>
  );
}

/** The tag on one piece's photo: your size, or the one you're looking at. */
export const SizeTag = ({ size, yours }: { size: string; yours: string }) => <HangTag size={size} note={sizeTagNote(size, yours)} />;
