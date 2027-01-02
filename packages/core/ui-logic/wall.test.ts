import { expect, test } from 'vitest';
import { blockHeight, wallBlocks, type WallBlock } from './wall';

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
const height = (side: { ratio: number }[]) => side.reduce((sum, p) => sum + p.ratio, 0);
const inOrder = (blocks: WallBlock<number>[]) =>
  blocks.flatMap((b) => [b.big, ...b.left.flatMap((l, i) => [l.item, b.right[i]!.item]), ...(b.last === null ? [] : [b.last])]);

test.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 14, 20, 661])('%i pieces: each once, in order', (n) => expect(inOrder(wallBlocks(upTo(n)))).toEqual(upTo(n)));
test('both columns always end level', () => {
  for (const n of upTo(30)) for (const b of wallBlocks(upTo(n))) {
    expect(b.left).toHaveLength(b.right.length);
    expect(height(b.left)).toBeCloseTo(height(b.right));
  }
});
test('two blocks in a row don’t look the same', () => {
  const [a, b] = wallBlocks(upTo(14));
  expect(a!.left.map((p) => p.ratio)).not.toEqual(b!.left.map((p) => p.ratio));
});
test('a block’s height, at 390', () => {
  const [full] = wallBlocks(upTo(7));
  expect(blockHeight(full!, 390)).toBe(1226); // 437 + 4, then 290 + 232 + 251 and three gaps
  expect(blockHeight(wallBlocks([0])[0]!, 390)).toBe(441);
});
