import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TOP_LANDMARKS, type TopLandmarkName } from '@choudo/core/domain/garments/types';
import type { Landmarks } from '../landmarks/suggest';

interface Props {
  src: string;
  w: number;
  h: number;
  points: Landmarks;
  onChange: (points: Landmarks) => void;
  onReset: () => void;
}

/** The cut-out with its 13 points: drag one to move it; its name shows on hover. */
export function PointEditor({ src, w, h, points, onChange, onReset }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<TopLandmarkName | null>(null);
  const r = Math.max(w, h) / 90;

  const toImage = (e: ReactPointerEvent) => {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: Math.round(Math.min(w, Math.max(0, p.x))), y: Math.round(Math.min(h, Math.max(0, p.y))) };
  };

  return (
    <div className="linkfit-points">
      <svg
        ref={svg}
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label="Cut-out with its points"
        onPointerMove={(e) => {
          if (!dragging) return;
          const at = toImage(e);
          if (at) onChange({ ...points, [dragging]: at });
        }}
        onPointerUp={() => setDragging(null)}
        onPointerLeave={() => setDragging(null)}
      >
        <image href={src} width={w} height={h} />
        {TOP_LANDMARKS.map((name) => (
          <circle
            key={name}
            className={`linkfit-point${dragging === name ? ' linkfit-point--active' : ''}`}
            cx={points[name].x}
            cy={points[name].y}
            r={r}
            onPointerDown={(e) => {
              (e.target as Element).setPointerCapture?.(e.pointerId);
              setDragging(name);
            }}
          >
            <title>{name}</title>
          </circle>
        ))}
      </svg>
      <button type="button" onClick={onReset}>
        Reset to guesses
      </button>
    </div>
  );
}
