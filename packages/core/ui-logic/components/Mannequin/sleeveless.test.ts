import { describe, expect, it } from 'vitest';
import { estimateBody } from '../../../domain/body';
import { findGarment, SLEEVELESS_NECKLINES, type Garment, type SleevelessNeckline } from '../../../domain/garments';
import { bodyGeometry } from './geometry';
import { topShape } from './topShape';

/** Gildan 5000 (a short-sleeve tee) made sleeveless with each style: everything below the armpit stays the tee's. */
const tee = findGarment('gildan-5000')!;
const as = (neckline: SleevelessNeckline): Garment => ({ ...tee, sleeve: 'none', neckline });
const body = estimateBody({ heightCm: 163, weightKg: 60, bodyType: 'womens' }).measurements;
const g = bodyGeometry(body);
const size = tee.sizes.find((s) => s.label === 'S')!.measurements;
const draw = (garment: Garment, view: 'front' | 'back' = 'front') => topShape(g, garment, size, body.chestCm, body, { view });
const short = draw(tee);

describe('sleeveless tops', () => {
  for (const n of SLEEVELESS_NECKLINES) {
    it(`${n}: no sleeves, the whole arm in front, the tee's body below the armpit`, () => {
      const s = draw(as(n));
      // Only a cami's straps are drawn over the arms.
      if (n === 'cami') expect(s.sleeves.every((d) => d.length > 0)).toBe(true);
      else expect(s.sleeves).toEqual(['', '']);
      expect(s.arms).toEqual(g.paths.arms);
      expect(s.markers.sleeve).toBeUndefined();
      expect(s.markers.length).toEqual(short.markers.length);
      expect(s.markers.waist).toEqual(short.markers.waist);
      expect(s.right.hem).toEqual(short.right.hem);
      expect(s.right.sleeveEndT).toBe(0);
      // Nothing of the top reaches past the side of the body onto the arm.
      expect(s.landmarks.shoulderRight.x).toBeLessThanOrEqual(Math.max(g.half.shoulder, s.right.underarm.x));
    });

    it(`${n}: snapshot`, () => {
      const s = draw(as(n));
      expect(JSON.stringify({ body: s.body, neck: s.neck ?? null, landmarks: s.landmarks })).toMatchSnapshot();
    });
  }

  it('each one is the shape it says', () => {
    const at = (n: SleevelessNeckline) => draw(as(n)).landmarks;
    // Cami: straps on the shoulders between the neck and the shoulder point, the edge above the bust.
    const cami = at('cami');
    expect(cami.collarRight.x).toBeGreaterThan(g.half.neck);
    expect(cami.shoulderRight.x).toBeLessThan(g.half.shoulder);
    expect(cami.shoulderRight.y).toBeLessThan(g.y.shoulder + 1);
    expect(cami.neckFront.y).toBeGreaterThan(g.y.neckBase);
    expect(cami.neckFront.y).toBeLessThan(g.y.chest);
    // Halter: a band up the neck (clear of the chin); its armholes cut in from the neck.
    const halter = at('halter');
    expect(halter.neckFront.y).toBeLessThan(g.y.neckBase);
    expect(halter.neckFront.y).toBeGreaterThanOrEqual(g.y.chin + 2);
    expect(halter.shoulderRight.x).toBeLessThan(cami.shoulderRight.x);
    expect(draw(as('halter')).neck?.lines).toHaveLength(1);
    // Strapless: nothing above the armpit, straight across.
    const strapless = at('strapless');
    expect(strapless.collarRight.y).toBeGreaterThan(g.y.armpit);
    expect(strapless.neckFront.y).toBeGreaterThan(g.y.armpit);
    expect(strapless.neckFront.y).toBeLessThan(g.y.chest);
  });

  it('the back has the same edge', () => {
    for (const n of SLEEVELESS_NECKLINES) expect(draw(as(n), 'back').body, n).toEqual(draw(as(n)).body);
  });

  it("tees and long sleeves don't change", () => {
    expect(draw({ ...tee, sleeve: 'short' })).toEqual(short);
    expect(draw({ ...tee, neckline: 'v' }).sleeves).toEqual(short.sleeves);
  });
});
