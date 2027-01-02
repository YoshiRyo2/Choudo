import { isStill, pulled, REST, swing, TORN, type Swing } from './pull';

// dx, dy: the finger from where the string is fixed. grip: how far below the string's end she took hold.
const at = (dx: number, dy: number, grip = 40) => pulled(dx, dy, grip);

test('the tag follows her finger, and pulls back a little past its length', () => {
  expect(at(0, 114).length).toBeCloseTo(74);
  expect(at(0, 214).length).toBeCloseTo(154); // 100 further: 80 of it
  expect(at(0, 214).snaps).toBe(false);
  expect(at(0, 220).snaps).toBe(true);
  expect(at(0, 10).length).toBe(8); // never inside out
});

test('it leans towards her finger, up to 75°', () => {
  expect(at(-100, 100).lean).toBeCloseTo(45);
  expect(at(100, 0).lean).toBe(-75);
});

test('let go, it swings and comes to rest within 8 s, at 60 or 120 frames a second', () => {
  for (const fps of [60, 120]) {
    let s: Swing = { lean: 30, speed: 0, length: 140, pull: 0 };
    for (let i = 0; i < 8 * fps; i++) s = swing(s, REST, 1 / fps);
    expect(isStill(s, REST)).toBe(true);
  }
});

test('let go to one side, it swings through to the other', () => {
  let s: Swing = { lean: 30, speed: 0, length: REST, pull: 0 };
  for (let i = 0; i < 30; i++) s = swing(s, REST, 1 / 60);
  expect(s.lean).toBeLessThan(-10);
});

test('a long gap between frames is no leap', () => {
  const s: Swing = { lean: 30, speed: 0, length: 158, pull: 0 };
  expect(swing(s, TORN, 5)).toEqual(swing(s, TORN, 0.032));
});

test('it isn’t still while it stretches, or passes straight down', () => {
  expect(isStill({ lean: 0, speed: 0, length: 80, pull: 0 }, REST)).toBe(false);
  expect(isStill({ lean: 0, speed: 90, length: REST, pull: 0 }, REST)).toBe(false);
});
