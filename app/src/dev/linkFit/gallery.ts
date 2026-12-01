/** Which product photo to start from, which thumbnails to offer, and points when none were guessed. */

import { TOP_LANDMARKS } from '@choudo/core/domain/garments/types';
import type { Landmarks, XY } from '../landmarks/suggest';
import type { CheckedRead } from './types';

const same = (a: string | null, b: string | null) => a === null || b === null || a.trim().toLowerCase() === b.trim().toLowerCase();

/** Ryo's own marks: photo URL → the shirt by itself or worn. Kept in localStorage (alone.v1). */
export type PhotoMarks = Record<string, 'shirt-alone' | 'worn'>;
export const MARKS_KEY = 'choudo.linkfit.alone.v1';

/** What a photo shows: Ryo's mark first (either way), then the read's tag; untagged is "other". */
export function photoTag(read: CheckedRead, url: string, marks: PhotoMarks): 'shirt-alone' | 'worn' | 'other' {
  return marks[url] ?? read.photos.find((p) => p.url === url)?.shows ?? 'other';
}

/**
 * Whether a photo can stand for this colour. A photo with no colour counts only when
 * the product comes in one colour: Uniqlo's flat photos are of colours a country
 * doesn't sell, so with several colours a colourless one is likely another colour's.
 */
function photoOfColour(read: CheckedRead, photoColour: string | null, colour: string | null): boolean {
  if (colour === null) return true;
  if (photoColour === null) return read.colours.length <= 1;
  return same(photoColour, colour);
}

/** A shirt-alone photo of this colour (by mark or tag), front first; null when there's none. Never a worn or untagged one. */
export function pickPhoto(read: CheckedRead, colour: string | null, marks: PhotoMarks = {}): string | null {
  const byColour = new Map<string, { url: string; view: string; colour: string | null }>();
  for (const p of read.photos) if (photoOfColour(read, p.colour, colour)) byColour.set(p.url, p);
  for (const c of read.colours) if (colour === null || same(c.name, colour)) for (const url of c.photoUrls) if (!byColour.has(url)) byColour.set(url, { url, view: 'other', colour: c.name });
  const alone = [...byColour.values()].filter((p) => photoTag(read, p.url, marks) === 'shirt-alone');
  return (alone.find((p) => p.view === 'front') ?? alone[0])?.url ?? null;
}

/**
 * Shirt-alone photos (by mark or tag) that name no colour, on a product sold in
 * several colours: likely the shirt by itself, but maybe of another colour (Uniqlo's
 * flat photos). Offered under a colour's thumbnails, never picked by pickPhoto.
 */
export function unconfirmedPhotos(read: CheckedRead, colour: string | null, marks: PhotoMarks): string[] {
  if (read.colours.length <= 1 || colour === null) return [];
  const ofColour = new Set(read.colours.filter((c) => same(c.name, colour)).flatMap((c) => c.photoUrls));
  return read.photos.filter((p) => p.colour === null && !ofColour.has(p.url) && photoTag(read, p.url, marks) === 'shirt-alone').map((p) => p.url);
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
