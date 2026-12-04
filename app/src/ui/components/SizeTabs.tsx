import './SizeTabs.css';

interface SizeTabsProps {
  sizes: readonly string[];
  selected: string;
  /** Still worth a look, so they can be picked. */
  soldOut: readonly string[];
  onSelect: (size: string) => void;
}

/** A piece's sizes as text tabs. */
export function SizeTabs({ sizes, selected, soldOut, onSelect }: SizeTabsProps) {
  return (
    <div className="size-tabs" role="group" aria-label="Sizes">
      {sizes.map((size) => (
        <button
          key={size}
          type="button"
          className={`size-tabs__tab${soldOut.includes(size) ? ' is-sold-out' : ''}`}
          aria-pressed={size === selected}
          onClick={() => onSelect(size)}
        >
          <span className="size-tabs__label">{size}</span>
          {soldOut.includes(size) && <span className="visually-hidden">, sold out</span>}
        </button>
      ))}
    </div>
  );
}
