/**
 * Explore's wall on the phone: which pieces are on it, and which of them a big word finds. Words are read
 * from product names and prices only, never guessed from the photo. Pure.
 */

import type { BrandProduct } from '../../domain/links';
import type { ShopBody } from '../../domain/sizes';
import { herFeed } from './herFeed';
import type { Swipe } from './stored';

export type ExploreWord = 'all' | 'top' | 'dress' | 'bottoms' | 'under50' | 'out' | 'lace' | 'cozy' | 'denim';

/** The words, in the order they're offered. */
export const EXPLORE_WORDS: readonly { value: ExploreWord; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'top', label: 'Tops' },
  { value: 'dress', label: 'Dresses' },
  { value: 'bottoms', label: 'Bottoms' },
  { value: 'under50', label: 'Under $50' },
  { value: 'out', label: 'Going out' },
  { value: 'lace', label: 'Lace and satin' },
  { value: 'cozy', label: 'Cozy' },
  { value: 'denim', label: 'Denim' },
];

/** A word with fewer pieces than this isn't offered. */
export const WORD_MIN = 6;

// Checked on the names in the real catalogue.
const ACTIVE = /\b(bras?|bralettes?|bikinis?|leggings?|tennis|airlift|airbrush|active|bikes?|bikers?)\b/i;
const DAYWEAR = /\b(trench|jacket|coat|blazer|short|shorts|pants?|sweat\w*|swim|lounge|pajama|tank|long sleeve|button[- ]down)\b/i;
const OUT = /\b(sequins?|corset|bustier|satin|embellished|backless|strapless|sheer|bodycon|rhinestones?|metallic)\b/i;
/** Not "lace up": those are laces. */
const LACE = /\b(lace|lacey|satin|silk|silky)\b(?![- ]ups?\b)/i;
const COZY = /\b(sweaters?|hoodies?|sweatpants?|sweatshirts?|sweatsuits?|sweat[- ]?shorts?|cardigans?|joggers?|lounge|fleece|cashmere)\b/i;
const DENIM = /\b(jeans?|jorts?|denim)\b/i;

export function hasWord(product: BrandProduct, word: ExploreWord): boolean {
  const { title, price, kind, chartKey } = product;
  switch (word) {
    case 'all':
      return true;
    case 'top':
    case 'dress':
    case 'bottoms':
      return kind === word;
    case 'under50':
      return price !== null && price.currency === 'USD' && price.amount < 50;
    case 'out':
      // Alo is an activewear shop: nothing of theirs is for going out.
      return chartKey !== 'alo' && OUT.test(title) && !ACTIVE.test(title) && !DAYWEAR.test(title);
    case 'lace':
      return LACE.test(title) && !ACTIVE.test(title);
    case 'cozy':
      return COZY.test(title);
    case 'denim':
      return DENIM.test(title) && !ACTIVE.test(title);
  }
}

/**
 * Every shop taking turns, newest first: pieces she can buy in her size and hasn't saved, then kinds we can't size yet.
 * In each, ones she passed or unsaved come last.
 */
export function wallPieces(products: readonly BrandProduct[], { swipes, body }: { swipes: readonly Swipe[]; body: ShopBody }): BrandProduct[] {
  return herFeed(products, { shops: [], swipes, seen: [], body });
}

/** 'all' always, then the words with at least WORD_MIN of these pieces. */
export function wordsFor(pieces: readonly BrandProduct[]): { value: ExploreWord; label: string }[] {
  return EXPLORE_WORDS.filter(({ value }) => value === 'all' || pieces.filter((p) => hasWord(p, value)).length >= WORD_MIN);
}
