/** Which product photo to start from, which thumbnails to offer, and points when none were guessed. */

import { TOP_LANDMARKS } from '@choudo/core/domain/garments/types';
import type { Landmarks, XY } from '../landmarks/suggest';
import type { CheckedRead } from './types';

const same = (a: string | null, b: string | null) => a === null || b === null || a.trim().toLowerCase() === b.trim().toLowerCase();

/** The reader's shirt-alone photo of this colour, front first; null when there's none. */
export function pickPhoto(read: CheckedRead, colour: string | null): string | null {
  const alone = read.photos.filter((p) => p.shows === 'shirt-alone' && same(p.colour, colour));
  return (alone.find((p) => p.view === 'front') ?? alone[0])?.url ?? null;
}

/** Thumbnails for a colour: its photos, then the reader's photos of it; every photo on the page when it has none. */
export function galleryFor(read: CheckedRead, pagePhotos: string[], colour: string | null): string[] {
  const own = read.colours.find((c) => same(c.name, colour) && colour !== null)?.photoUrls ?? [];
  const tagged = read.photos.filter((p) => colour !== null && p.colour !== null && same(p.colour, colour)).map((p) => p.url);
  const list = [...new Set([...own, ...tagged])];
  return list.length ? list : [...new Set([...read.photos.map((p) => p.url), ...pagePhotos])];
}

/** A plain tee's points, scaled into a w × h photo: a start to drag from when the outline gave no guesses. */
export function fallbackPoints(w: number, h: number): Landmarks {
  const at = (fx: number, fy: number): XY => ({ x: Math.round(fx * w), y: Math.round(fy * h) });
  return {
    collarLeft: at(0.4, 0.06),
    collarRight: at(0.6, 0.06),
    neckFront: at(0.5, 0.14),
    shoulderLeft: at(0.25, 0.12),
    shoulderRight: at(0.75, 0.12),
    armpitLeft: at(0.27, 0.38),
    armpitRight: at(0.73, 0.38),
    hemLeft: at(0.26, 0.94),
    hemRight: at(0.74, 0.94),
    sleeveOuterLeft: at(0.06, 0.3),
    sleeveInnerLeft: at(0.16, 0.42),
    sleeveOuterRight: at(0.94, 0.3),
    sleeveInnerRight: at(0.84, 0.42),
  };
}

export function completePoints(p: Partial<Landmarks> | null | undefined): p is Landmarks {
  return !!p && TOP_LANDMARKS.every((n) => p[n] && Number.isFinite(p[n]!.x) && Number.isFinite(p[n]!.y));
}
