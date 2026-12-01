/**
 * The top edge of a sleeveless top (`sleeve: 'none'`): where its outline runs
 * above the side seams, for each sleeveless neckline. Pure; no React.
 *
 *  - cami: thin straps over the shoulders, halfway between the neck and the
 *    shoulder point, holding a nearly straight edge above the bust.
 *  - halter: a band round the base of the neck, the armholes cut in from the
 *    neck down to the underarm.
 *  - strapless: straight across, just under the armpits.
 *
 * Every height is a share of the body's own (neck base to armpit), so it scales
 * with the body. Drawing choices, assumed; the fit engine never reads them. The
 * back is drawn with the same edge (a cami's straps, a halter's band).
 */

import type { SleevelessNeckline } from '../../../domain/garments';
import { lerp, smoothPath, type BodyGeometry, type Pt } from './geometry';

export const SLEEVELESS = {
  /** A cami strap sits this share of the way from the neck to the shoulder point. */
  strapAt: 0.4,
  strapWidthCm: 1.2,
  /** A cami's front edge: this share of the way from the neck base down to the armpit. */
  camiEdge: 0.75,
  /** The armhole ends this far under the armpit (cami and halter). */
  armholeDropCm: 1.5,
  /** A strapless edge sits this far under the armpit. */
  straplessDropCm: 0.5,
  /** A halter's neck band: how far up the neck it stands (never closer than 2 cm to the chin). */
  halterBandCm: 1.5,
} as const;

export interface SleevelessTop {
  /** The right side of the outline, from the top down to the underarm (where the side seam starts). */
  top: Pt[];
  /** The top edge across the middle, left to right: closes the outline back to `top[0]`. */
  across: Pt[];
  /** Outline points for the top's landmarks (right side). */
  collar: Pt;
  shoulder: Pt;
  underarm: Pt;
  /** The centre of the top edge (the neckFront landmark). */
  centre: Pt;
  /** A halter's band seam (stroke only). */
  lines: string[];
  /** A cami's right strap (closed path), drawn again over the arm, whose top would hide it. */
  strap?: string;
}

/** The top edge for one style, on a body whose top hangs `sideHalf` cm out from the centre. */
export function sleevelessTop(g: BodyGeometry, style: SleevelessNeckline, sideHalf: number): SleevelessTop {
  const down = (share: number) => g.y.neckBase + share * (g.y.armpit - g.y.neckBase);
  /** The shoulder line's height at x (straight from the high point by the neck to the shoulder point). */
  const shoulderY = (x: number) => lerp(g.y.hps, g.y.shoulder, (x - g.half.neck) / (g.half.shoulder - g.half.neck));
  const underarm: Pt = { x: sideHalf, y: g.y.armpit + SLEEVELESS.armholeDropCm, corner: true };

  switch (style) {
    case 'cami': {
      const mid = lerp(g.half.neck, g.half.shoulder, SLEEVELESS.strapAt);
      const w = SLEEVELESS.strapWidthCm / 2;
      const edgeY = down(SLEEVELESS.camiEdge);
      // Tucked just under the shoulder's outline, which curves up above the straight shoulder line.
      const innerTop: Pt = { x: mid - w, y: shoulderY(mid - w) - 0.3, corner: true };
      const outerTop: Pt = { x: mid + w, y: shoulderY(mid + w) - 0.3, corner: true };
      const outerFoot: Pt = { x: mid + w + 0.3, y: edgeY, corner: true };
      const innerFoot: Pt = { x: mid - w, y: edgeY, corner: true };
      const armhole: Pt = { x: lerp(outerFoot.x, sideHalf, 0.65), y: lerp(edgeY, underarm.y, 0.35) };
      const centre: Pt = { x: 0, y: edgeY + 0.6 };
      return {
        top: [innerTop, outerTop, outerFoot, armhole, underarm],
        across: [{ ...innerFoot, x: -innerFoot.x }, centre, innerFoot],
        collar: innerTop,
        shoulder: outerTop,
        underarm,
        centre,
        lines: [],
        strap: smoothPath([innerTop, outerTop, outerFoot, innerFoot], true),
      };
    }
    case 'halter': {
      const bandTop = Math.max(g.y.neckBase - SLEEVELESS.halterBandCm, g.y.chin + 2);
      const collar: Pt = { x: g.half.neck + 0.3, y: bandTop, corner: true };
      const bandFoot: Pt = { x: g.half.neck + 1.5, y: g.y.neckBase + 1 };
      const armhole: Pt = { x: lerp(bandFoot.x, sideHalf, 0.55), y: lerp(bandFoot.y, underarm.y, 0.7) };
      const centre: Pt = { x: 0, y: bandTop };
      const seamY = g.y.neckBase + 0.3;
      const seam = smoothPath(
        [
          { x: -collar.x - 0.4, y: seamY, corner: true },
          { x: 0, y: seamY + 0.6 },
          { x: collar.x + 0.4, y: seamY, corner: true },
        ],
        false,
      );
      return {
        top: [collar, bandFoot, armhole, underarm],
        across: [centre],
        collar,
        shoulder: bandFoot,
        underarm,
        centre,
        lines: [seam],
      };
    }
    case 'strapless': {
      const edgeY = g.y.armpit + SLEEVELESS.straplessDropCm;
      const corner: Pt = { x: sideHalf, y: edgeY, corner: true };
      const centre: Pt = { x: 0, y: edgeY + 0.3 };
      return { top: [corner], across: [centre], collar: corner, shoulder: corner, underarm: corner, centre, lines: [] };
    }
  }
}
