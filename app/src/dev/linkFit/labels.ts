/** Every fixed line the link-fit page shows. */

import type { SeedGarment } from '@choudo/core/domain/garments/types';
import type { DropReason, ReadBy } from './types';

export function shapeLabel(garment: Pick<SeedGarment, 'brand' | 'source'>): string {
  return garment.source.tier === 'F' ? `Estimated from ${garment.brand}'s body chart` : `Measured by ${garment.brand}`;
}

/** What the garment is drawn as: "Tee, short sleeves", "Tee, halter, no sleeves". */
export function cutLabel(garment: Pick<SeedGarment, 'type' | 'sleeve' | 'neckline'>): string {
  const type = garment.type[0]!.toUpperCase() + garment.type.slice(1).replace(/-/g, ' ');
  if (garment.sleeve === 'none') return `${type}, ${garment.neckline ?? 'cami'}, no sleeves`;
  return `${type}, ${garment.sleeve ?? 'short'} sleeves${garment.neckline ? `, ${garment.neckline} neck` : ''}`;
}

export const NO_SLEEVELESS_PHOTO = "Sleeveless tops are drawn in colour for now: the photo's points assume sleeves.";

export const photoCredit = (brand: string) => `Photo: ${brand}, shown unchanged`;
/** A brand's own measurements of one size, shown beside its body chart. */
export const sampleLabel = (brand: string, size: string) => `Measured by ${brand} (size ${size} only)`;
export const blockedText = (brand: string) => `Blocked by ${brand}`;

export const NO_FLAT_PHOTO = 'No shirt-alone photo for this colour (step b will redraw one).';
export const NO_PHOTO_LENGTH = 'Length estimated without a photo; no sleeve estimate.';
export const NOT_A_PRODUCT = "Couldn't find a product on this page";
export const RATIO_WARNING = "The photo's proportions don't match any size: check the points or the photo.";

const READ_BY_LABEL: Record<ReadBy, string> = {
  code: 'Read by code',
  uniqlo: "Read by Choudo's Uniqlo reader",
  zara: "Read by Choudo's Zara reader",
  'local-model': 'Read by the local model (numbers not used)',
  'claude-saved': 'Read by Claude (saved before the free reader)',
};
export const readByLabel = (by: ReadBy) => READ_BY_LABEL[by];

const DROPPED_REASON_LABEL: Record<DropReason, string> = {
  'no-source': 'no source given',
  'not-in-page': 'not found in the page',
  'not-a-number': 'not a number',
  'read-by-model': 'Dropped: read by the local model, not checked against the page',
};
/** Why a value was left out, in words (the dropped list on the page). */
export const droppedReasonLabel = (reason: DropReason) => DROPPED_REASON_LABEL[reason];

export const NOT_RUNNING = "The link-fit reader isn't running on this dev server. Stop every npm run dev, start one, and reload.";
export const noReply = (status: number) => `The dev server answered ${status} without a reply.`;
export const readingFor = (seconds: number) => `Reading… ${seconds} s`;
export const LOCAL_MODEL_OFF = "Local model off (Ollama isn't running)";
export const taggingLeft = (n: number) => `Tagging photos… ${n} left`;
export const PHOTOS_TAGGED = 'Photos tagged';
/** Tagging stopped early: how many were left (when known), and why (when a call failed). */
export const taggingStopped = (left: number | null, why: string | null) => `Tagging stopped${left !== null ? `, ${left} left` : ''}${why ? `: ${why}` : ''}`;
export const localModelFailed = (why: string | undefined) => `Local model failed${why ? ` (${why})` : ''}, so this is what code read alone.`;
export const COLOUR_UNCONFIRMED = 'Shirt by itself, colour not confirmed';
export const NOT_ALONE_PHOTO = "This photo isn't the shirt by itself, so it isn't warped (step b will redraw one).";
export const NO_CHART = 'No size chart found on this page.';
export const tooHidden = (pct: number) => `Too much of the top is hidden in this photo (${Math.round(pct)}% would be filled in). Pick another photo.`;
export const NO_TOP = 'No top found in this photo.';
export const CUT_TOP_BUTTON = 'Cut the top out of this photo';
export const CUTTING_TOP = 'Cutting out the top… (first time: downloading two models, ~320 MB)';
/** How much of a model photo's top was filled in, as a whole %. */
export const filledLine = (pct: number) => (Math.round(pct) === 0 ? 'Filled in: none' : `Filled in: ${Math.round(pct)}% (hidden by hair or hands)`);
/** The controls clicked looking for a size guide, and whether what each opened read like one. */
export const sizeGuideTriedLine = (tries: { text: string; kept: boolean }[]) =>
  `Size-guide buttons tried: ${tries.map((t) => `${t.text} (${t.kept ? 'size guide' : 'not a size guide'})`).join(', ')}`;
