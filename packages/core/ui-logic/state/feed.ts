/**
 * Discover's likes and passes, and the order of the card feed. Pure: takes the
 * stored swipes and returns new arrays.
 *
 * We keep one swipe per garment — swiping it again replaces the old one — so the
 * stored list stays as long as the catalogue at most.
 */

import type { BodyType } from '../../domain/body';
import type { CatalogueScope, Garment, GarmentCategory } from '../../domain/garments';
import { BODY_CHARTS, pieceType, type BrandProduct, type PieceKind } from '../../domain/links';
import type { ShopBody } from '../../domain/sizes';
import { brandChartAnswer } from '../brandText';
import { needsBetterFit } from '../itemText';
import type { Swipe } from './stored';

/** Add a swipe, replacing any earlier swipe on the same garment. */
export function recordSwipe(swipes: Swipe[], swipe: Swipe): Swipe[] {
  return [...swipes.filter((s) => s.garmentId !== swipe.garmentId), swipe];
}

/** Turn a like into a pass. Does nothing if the garment isn't liked. */
export function unlike(swipes: Swipe[], garmentId: string, at: string): Swipe[] {
  const current = swipes.find((s) => s.garmentId === garmentId);
  if (!current?.liked) return swipes;
  return recordSwipe(swipes, { ...current, liked: false, at });
}

/** Ids of liked garments, most recently liked first. */
export function likedIds(swipes: Swipe[]): string[] {
  return swipes
    .filter((s) => s.liked)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((s) => s.garmentId);
}

/**
 * The cards to show: garments never swiped first (catalogue order), then passed
 * ones (oldest pass first). Liked garments live in the Closet, not the feed.
 */
export function buildFeed<G extends { id: string }>(garments: readonly G[], swipes: Swipe[]): G[] {
  const byId = new Map(swipes.map((s) => [s.garmentId, s]));
  const unseen = garments.filter((g) => !byId.has(g.id));
  const passed = garments
    .filter((g) => byId.get(g.id)?.liked === false)
    .sort((a, b) => byId.get(a.id)!.at.localeCompare(byId.get(b.id)!.at));
  return [...unseen, ...passed];
}

/** The brand products a body sees: every brand's chart is women's, so a men's body gets them only with "all". */
export function brandProductsFor<P>(products: readonly P[], bodyType: BodyType, scope: CatalogueScope): readonly P[] {
  return scope === 'all' || bodyType === 'womens' ? products : [];
}

/** The catalogue and the brands' products taking turns: a garment, then one of each brand's, newest first. */
export function mixFeed<G, P extends Pick<BrandProduct, 'chartKey' | 'publishedAt'>>(garments: readonly G[], products: readonly P[]): (G | P)[] {
  const brandOf = (p: P) => BODY_CHARTS[p.chartKey].brand;
  const brands = [...new Set(products.map(brandOf))];
  const newest = [...products].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const queues: (readonly (G | P)[])[] = [garments, ...brands.map((brand) => newest.filter((p) => brandOf(p) === brand))];
  const longest = Math.max(...queues.map((q) => q.length));
  return Array.from({ length: longest }, (_, i) => queues.flatMap((q) => q.slice(i, i + 1))).flat();
}

/**
 * The feed with the brand products you can't get in your size (sold out, or not made in it) after every other
 * card. `sizeFor` gives null for one we can't size yet: nobody knows, so it keeps its place.
 */
export function outOfSizeLast<G extends object, P extends Pick<BrandProduct, 'sizesInStock'>>(
  feed: readonly (G | P)[],
  sizeFor: (product: P) => string | null,
): (G | P)[] {
  const outOfSize = (item: G | P) => {
    if (!('sizesInStock' in item)) return false;
    const size = sizeFor(item as P);
    return size !== null && !(item as P).sizesInStock.includes(size);
  };
  return [...feed.filter((item) => !outOfSize(item)), ...feed.filter(outOfSize)];
}

const KIND_CATEGORY: Record<PieceKind, GarmentCategory> = { top: 'top', dress: 'onepiece', bottoms: 'bottom' };

/** A garment's category, or the one a brand product's kind belongs to. */
export const categoryOf = (item: Garment | BrandProduct): GarmentCategory => ('chartKey' in item ? KIND_CATEGORY[item.kind] : item.category);

/** The closest size is the one she wears there and called loose: a piece like that is never suggested. */
const calledLoose = ({ size, own }: Extract<ReturnType<typeof brandChartAnswer>, { kind: 'size' }>) => own?.fit === 'loose' && own.size === size;

/** Whether you can buy a product in your size (and it isn't one that may be loose). */
function inYourSize(product: BrandProduct, body: ShopBody): boolean {
  const answer = brandChartAnswer(product, body);
  return answer.kind === 'size' && !answer.loose && !calledLoose(answer) && product.sizesInStock.includes(answer.size);
}

/** Other products of the same kind you can buy in your size (none that may be loose), in the candidates' order. */
export function alsoFits(item: BrandProduct, candidates: readonly BrandProduct[], body: ShopBody, n = 3): BrandProduct[] {
  return candidates.filter((p) => p.id !== item.id && p.kind === item.kind && inYourSize(p, body)).slice(0, n);
}

const cents = (price: { amount: number }) => Math.round(price.amount * 100);

/** Products of the same type at least 20% cheaper that you can buy in your size, the closest in price first. */
export function similarForLess(item: BrandProduct, candidates: readonly BrandProduct[], body: ShopBody, n = 3): BrandProduct[] {
  const { price } = item;
  if (!price) return [];
  const type = pieceType(item);
  // Many tops are just "top"; an unnamed dress or bottoms could be anything (overalls, a satin dress).
  if (type === item.kind && type !== 'top') return [];
  return candidates
    .flatMap((p) => (p.price && p.price.currency === price.currency ? [{ p, cents: cents(p.price) }] : []))
    .filter((c) => c.p.id !== item.id && c.cents * 10 <= cents(price) * 8 && c.p.kind === item.kind && pieceType(c.p) === type && inYourSize(c.p, body))
    .sort((a, b) => b.cents - a.cents)
    .slice(0, n)
    .map((c) => c.p);
}

/** A pasted link's piece: what the link says, and its kind. */
type LinkedPiece = Pick<BrandProduct, 'chartKey' | 'handle' | 'kind'>;

/** The same piece: the same brand (a pasted link is read with the brand's main chart, its product maybe with another) and handle. */
const isPiece = (product: BrandProduct, piece: Pick<LinkedPiece, 'chartKey' | 'handle'>) =>
  BODY_CHARTS[product.chartKey].brand === BODY_CHARTS[piece.chartKey].brand && product.handle === piece.handle;

/** The catalogue's product for a pasted link, if it has it. */
export const catalogueMatch = (piece: Pick<LinkedPiece, 'chartKey' | 'handle'>, candidates: readonly BrandProduct[]): BrandProduct | null =>
  candidates.find((p) => isPiece(p, piece)) ?? null;

/** Other products of the same kind where every measurement lands in one size you can buy, in the candidates' order. */
export function betterFits(piece: LinkedPiece, candidates: readonly BrandProduct[], body: ShopBody, n = 4): BrandProduct[] {
  const fits = (p: BrandProduct) => {
    const answer = brandChartAnswer(p, body);
    return answer.kind === 'size' && !needsBetterFit(answer) && !calledLoose(answer) && p.sizesInStock.includes(answer.size);
  };
  return candidates.filter((p) => p.kind === piece.kind && !isPiece(p, piece) && fits(p)).slice(0, n);
}
