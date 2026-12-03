import type { BodyMeasurements } from '@choudo/core/domain/body';
import type { GarmentFit } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { sizeLine, type VerdictLine } from '@choudo/core/ui-logic/fitText';
import { GarmentBadge } from '../GarmentBadge';
import { Mannequin } from '../Mannequin/Mannequin';
import type { SwipeOutcome } from '@choudo/core/ui-logic/components/SwipeCard/swipe';
import { SwipeFrame } from './SwipeFrame';

interface SwipeCardProps {
  garment: Garment;
  body: BodyMeasurements;
  fit: GarmentFit;
  /** Whether `fit.sizeLabel` is the recommended size (false = fallback). */
  recommended: boolean;
  /** The personal verdict for the size shown. */
  verdict: VerdictLine;
  /** Set while the card flies off after a decision. */
  leaving: SwipeOutcome;
  /** Only the top card can be dragged. */
  interactive: boolean;
  onDecide: (outcome: 'like' | 'pass') => void;
  onOpen: () => void;
}

/** One garment on the user's mannequin. Drag right to like, left to pass, tap for details. */
export function SwipeCard({ garment, body, fit, recommended, verdict, ...frame }: SwipeCardProps) {
  const worn = { garment, sizeLabel: fit.sizeLabel, fit };
  return (
    <SwipeFrame
      {...frame}
      label={`${garment.brand} ${garment.name}`}
      stage={
        <Mannequin
          body={body}
          top={garment.category === 'top' ? worn : undefined}
          bottom={garment.category === 'bottom' ? worn : undefined}
          onepiece={garment.category === 'onepiece' ? worn : undefined}
          outer={garment.category === 'outer' ? worn : undefined}
          showFit={false}
          frame="body"
          face={verdict.tone}
        />
      }
      info={
        <>
          <p className="swipe-card__brand">
            {garment.brand}
            <GarmentBadge garment={garment} />
          </p>
          <h2 className="swipe-card__name">{garment.name}</h2>
          <p className="swipe-card__size num">{sizeLine(fit.sizeLabel, recommended)}</p>
          <p className={`swipe-card__verdict tone-${verdict.tone}`}>
            <span className="swipe-card__dot" aria-hidden="true" />
            {verdict.headline}
          </p>
        </>
      }
    />
  );
}
