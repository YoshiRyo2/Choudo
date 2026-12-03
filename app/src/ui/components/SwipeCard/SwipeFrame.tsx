import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { DISTANCE_SHARE, swipeOutcome, tilt, type SwipeOutcome } from '@choudo/core/ui-logic/components/SwipeCard/swipe';
import './SwipeCard.css';

interface SwipeFrameProps {
  label: string;
  /** Set while the card flies off after a decision. */
  leaving: SwipeOutcome;
  /** Only the top card can be dragged. */
  interactive: boolean;
  onDecide: (outcome: 'like' | 'pass') => void;
  /** A tap on the card. */
  onOpen?: () => void;
  /** The picture. */
  stage: ReactNode;
  /** The words under it. */
  info: ReactNode;
}

/** Movement under this (px) is a tap, not a drag. */
const TAP_SLOP = 6;

/** A card in Discover: drag right to like, left to pass, tap to open. */
export function SwipeFrame({ label, leaving, interactive, onDecide, onOpen, stage, info }: SwipeFrameProps) {
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{ startX: number; lastX: number; lastT: number; velocity: number } | null>(null);
  const [dx, setDx] = useState(0);

  function down(e: PointerEvent) {
    if (!interactive || leaving || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, lastX: e.clientX, lastT: e.timeStamp, velocity: 0 };
  }

  function move(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) d.velocity = (e.clientX - d.lastX) / dt;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    setDx(e.clientX - d.startX);
  }

  function up(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const moved = e.clientX - d.startX;
    if (Math.abs(moved) < TAP_SLOP) {
      setDx(0);
      onOpen?.();
      return;
    }
    const outcome = swipeOutcome(moved, d.velocity, ref.current?.offsetWidth ?? 320);
    if (outcome) onDecide(outcome);
    else setDx(0);
  }

  function cancel() {
    drag.current = null;
    setDx(0);
  }

  const width = ref.current?.offsetWidth ?? 320;
  const dragging = drag.current !== null;
  const offset = leaving === 'like' ? width * 1.4 : leaving === 'pass' ? -width * 1.4 : dx;
  const lean = leaving ? Math.sign(offset) * 14 : tilt(dx, width);
  // How sure the drag looks so far, 0..1, for the Like / Pass stamps.
  const intent = leaving ? 1 : Math.min(1, Math.abs(dx) / (width * DISTANCE_SHARE));

  return (
    <article
      ref={ref}
      className={`swipe-card${dragging ? ' is-dragging' : ''}${leaving ? ' is-leaving' : ''}`}
      style={{ transform: `translateX(${offset}px) rotate(${lean}deg)` }}
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
    >
      <div className="swipe-card__stage">
        {stage}
        <span className="swipe-card__stamp is-like" style={{ opacity: offset > 0 ? intent : 0 }} aria-hidden="true">
          Like
        </span>
        <span className="swipe-card__stamp is-pass" style={{ opacity: offset < 0 ? intent : 0 }} aria-hidden="true">
          Pass
        </span>
      </div>
      <div className="swipe-card__info">{info}</div>
    </article>
  );
}
