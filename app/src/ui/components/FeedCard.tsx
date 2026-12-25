import type { Garment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { TRUST_WORD, type FeedCard as Card } from '@choudo/core/ui-logic/feedCard';
import { BrandPhoto } from './BrandPhoto';
import { GarmentIcon } from './GarmentIcon';
import { HangTag } from './HangTag';
import './FeedCard.css';

interface FeedCardProps {
  item: Garment | BrandProduct;
  card: Card;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
}

/** One product in For you: its photo with your size pinned to it, one fit line and how far to trust it. */
export function FeedCard({ item, card, saved, onOpen, onSave }: FeedCardProps) {
  const trust = card.trust && TRUST_WORD[card.trust];
  return (
    <li className="feed-card">
      <button type="button" className="feed-card__open" onClick={onOpen}>
        <span className="feed-card__photo">
          {'chartKey' in item ? <BrandPhoto product={item} className="feed-card__img" sizes="(min-width: 768px) 25vw, 50vw" /> : <GarmentIcon garment={item} />}
          {card.tag && <HangTag size={card.tag} />}
        </span>
        <span className="feed-card__brand">
          <span>{card.brand}</span> {card.price && <span className="num">{card.price}</span>}
        </span>
        <span className="feed-card__name">{card.name}</span>
        {card.line && <span className="feed-card__line">{card.line}</span>}
        {trust && <span className={`feed-card__trust tone-${trust.tone}`}>{trust.word}</span>}
      </button>
      <button type="button" className="feed-card__save" aria-pressed={saved} data-tip={saved ? 'Remove' : 'Save'} aria-label={`Save ${card.brand} ${card.name}`} onClick={onSave}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
        </svg>
      </button>
    </li>
  );
}
