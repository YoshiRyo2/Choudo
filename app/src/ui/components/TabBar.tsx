import './TabBar.css';

/** The app's sections. The Fitting room opens from a garment, so it isn't in the bar. */
export type Tab = 'check' | 'fitting' | 'discover' | 'closet' | 'size';

/** Where the app opens: Your size, or For you once she has sizes and there are brand products to show them on. */
export const openingTab = ({ hasSizes, hasBrandFeed }: { hasSizes: boolean; hasBrandFeed: boolean }): Tab =>
  hasSizes && hasBrandFeed ? 'discover' : 'size';

const TABS: { id: Tab; label: string; icon: string }[] = [
  // A staggered grid, a chain link, a heart, a measuring tape.
  { id: 'discover', label: 'For you', icon: 'M3 3h7.5v10H3zM13.5 3H21v6h-7.5zM3 16h7.5v5H3zM13.5 12H21v9h-7.5z' },
  { id: 'check', label: 'Check a link', icon: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1' },
  { id: 'closet', label: 'Saved', icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z' },
  { id: 'size', label: 'Your size', icon: 'M6 3h12M6 3v18M18 3v18M6 9h4M6 15h4' },
];

interface TabBarProps {
  current: Tab;
  onChange: (tab: Tab) => void;
}

/** The app's sections, pinned to the bottom of the screen. */
export function TabBar({ current, onChange }: TabBarProps) {
  return (
    <nav className="tabbar" aria-label="Sections">
      {TABS.map((t) => (
        <Item key={t.id} label={t.label} icon={t.icon} current={t.id === current} onClick={() => onChange(t.id)} />
      ))}
    </nav>
  );
}

function Item({ label, icon, current, onClick }: { label: string; icon: string; current: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`tabbar__tab${current ? ' is-current' : ''}`} aria-current={current ? 'page' : undefined} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d={icon} />
      </svg>
      <span>{label}</span>
    </button>
  );
}
