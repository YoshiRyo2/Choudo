/**
 * For you on the phone, one piece at a time: which pieces, and in what order. Her shops come first, with
 * one from another shop after every three, so she still finds new ones. Pure.
 */

import { BODY_CHARTS, type BrandKey, type BrandProduct } from '../../domain/links';
import type { ShopBody } from '../../domain/sizes';
import { brandChartAnswer } from '../brandText';
import { mixFeed } from './feed';
import type { Swipe } from './stored';

/** From her own shops before one from another. */
export const HERS_IN_A_ROW = 3;
/** The most pieces remembered as seen: about two catalogues' worth. */
export const SEEN_MAX = 2000;

export interface HerFeedOptions {
  /** The shops she picked; none is fine. */
  shops: readonly BrandKey[];
  swipes: readonly Swipe[];
  /** Pieces she has scrolled past, oldest first. */
  seen: readonly string[];
  body: ShopBody;
}

/** New pieces: her shops taking turns, and after every three of them one from the other shops. */
function newPieces(products: readonly BrandProduct[], shops: readonly BrandKey[]): BrandProduct[] {
  const isHers = (p: BrandProduct) => shops.includes(BODY_CHARTS[p.chartKey].brand);
  const hers = mixFeed<never, BrandProduct>([], products.filter(isHers));
  const others = mixFeed<never, BrandProduct>([], products.filter((p) => !isHers(p)));
  const turns = Math.max(Math.ceil(hers.length / HERS_IN_A_ROW), others.length);
  return Array.from({ length: turns }, (_, i) => [...hers.slice(i * HERS_IN_A_ROW, (i + 1) * HERS_IN_A_ROW), ...others.slice(i, i + 1)]).flat();
}

/**
 * The pieces she can buy in her size (none that only start above it) and hasn't saved: new ones, then ones she has seen, the longest ago first.
 * Then the kinds we can't size yet, in the same order.
 */
export function herFeed(products: readonly BrandProduct[], { shops, swipes, seen, body }: HerFeedOptions): BrandProduct[] {
  const saved = new Set(swipes.filter((s) => s.liked).map((s) => s.garmentId));
  // Passes are from before pieces were only seen, so they're the longest ago.
  const passed = swipes.filter((s) => !s.liked).sort((a, b) => a.at.localeCompare(b.at));
  const seenAt = new Map([...passed.map((s) => s.garmentId), ...seen].map((id, i) => [id, i]));

  const inOrder = (pieces: readonly BrandProduct[]) => [
    ...newPieces(pieces.filter((p) => !seenAt.has(p.id)), shops),
    ...pieces.filter((p) => seenAt.has(p.id)).sort((a, b) => seenAt.get(a.id)! - seenAt.get(b.id)!),
  ];
  const sized: BrandProduct[] = [];
  const unsized: BrandProduct[] = [];
  for (const piece of products) {
    if (saved.has(piece.id)) continue;
    const answer = brandChartAnswer(piece, body);
    if (answer.kind === 'missing') unsized.push(piece);
    else if (answer.kind === 'size' && !answer.loose && piece.sizesInStock.includes(answer.size)) sized.push(piece);
  }
  return [...inOrder(sized), ...inOrder(unsized)];
}

/** The seen list with `id` at its end, the oldest dropped past SEEN_MAX. */
export function sawPiece(seen: readonly string[], id: string): string[] {
  return [...seen.filter((s) => s !== id), id].slice(-SEEN_MAX);
}
