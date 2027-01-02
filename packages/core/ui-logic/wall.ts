/** How photos fill a wall: blocks of up to seven, in different sizes, with both columns ending level. Pure. */

export const WALL_GAP = 4;
/** A full-width photo's height, as a share of its width. */
export const BIG = 1.12;

export interface Placed<T> {
  item: T;
  /** Height / width. */
  ratio: number;
}

/** Up to seven pieces: one across, two columns that end level, and one across again when a last block leaves one over. */
export interface WallBlock<T> {
  big: T;
  left: Placed<T>[];
  right: Placed<T>[];
  last: T | null;
}

const PER_BLOCK = 7;
/** A full block's small photos, taken in turn so two blocks in a row don't look the same. Both columns add up alike. */
const FULL = [
  { left: [1.5, 1.2, 1.3], right: [1.2, 1.5, 1.3] },
  { left: [1.25, 1.55, 1.2], right: [1.45, 1.15, 1.4] },
] as const;
/** Every small photo in a shorter block. */
const SHORT = 1.35;

export function wallBlocks<T>(items: readonly T[]): WallBlock<T>[] {
  return Array.from({ length: Math.ceil(items.length / PER_BLOCK) }, (_, n) => {
    const [big, ...small] = items.slice(n * PER_BLOCK, (n + 1) * PER_BLOCK) as [T, ...T[]];
    const ratios = small.length === PER_BLOCK - 1 ? FULL[n % FULL.length] : undefined;
    // The small ones go left, right, left, right.
    const column = (side: 'left' | 'right') =>
      Array.from({ length: Math.floor(small.length / 2) }, (_, row) => ({
        item: small[row * 2 + (side === 'left' ? 0 : 1)]!,
        ratio: ratios?.[side][row] ?? SHORT,
      }));
    return { big, left: column('left'), right: column('right'), last: small.length % 2 ? small.at(-1)! : null };
  });
}

/** How wide a photo in one of the two columns is, on a wall this wide (pt). */
export function columnWidth(width: number): number {
  return (width - WALL_GAP) / 2;
}

/** How tall a photo this wide is drawn (pt): whole points, so a block's height is the sum of its photos. */
export function photoHeight(ratio: number, width: number): number {
  return Math.round(width * ratio);
}

/** With the gap under it, at this width (pt). */
export function blockHeight({ left, right, last }: WallBlock<unknown>, width: number): number {
  const across = photoHeight(BIG, width) + WALL_GAP;
  const column = (side: readonly Placed<unknown>[]) =>
    side.reduce((sum, p) => sum + photoHeight(p.ratio, columnWidth(width)) + WALL_GAP, 0);
  // Rounding can leave one column a point longer, so the block is as tall as the longer one.
  return across + Math.max(column(left), column(right)) + (last === null ? 0 : across);
}
